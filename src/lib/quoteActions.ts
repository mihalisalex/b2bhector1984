"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/adminGuard";
import { getAccountById, insertShipToAddress, updateShipToAddress } from "@/lib/data/accounts";
import { logAudit } from "@/lib/data/auditLog";
import { changeQuoteStatus, getQuote, linkQuoteToOrder } from "@/lib/data/quotes";
import { setAdminNotes } from "@/lib/data/customerActivity";
import { getStylesByIds } from "@/lib/data/styles";
import { getHomepageHero } from "@/lib/data/siteContent";
import { decrementInventoryForOrder, restoreInventoryForLines, type StockLine } from "@/lib/data/inventory";
import { addOrder, DuplicateOrderIdError } from "@/lib/runtimeOrders";
import { generateOrderId, ORDER_ID_MAX_ATTEMPTS } from "@/lib/orderId";
import type { FormState } from "@/lib/actions";
import type { Account, Order, OrderLine } from "@/lib/types";
import type { ProformaRecipient } from "@/lib/proformaDraft";

/** The address the quote was addressed to, saved on the account if it has none yet. */
async function resolveShipTo(account: Account, recipient: ProformaRecipient): Promise<string> {
  const real = account.shipTo.filter((s) => s.line1.trim());
  if (real.length > 0) {
    const same = real.find((s) => s.line1 === recipient.addressLine1 && s.zip === (recipient.postalCode ?? ""));
    return (same ?? real.find((s) => s.isDefault) ?? real[0]).id;
  }
  if (!recipient.addressLine1 || !recipient.city) return "";
  const address = {
    label: account.businessName,
    line1: recipient.addressLine1,
    line2: recipient.addressLine2,
    city: recipient.city,
    state: recipient.region ?? "",
    zip: recipient.postalCode ?? "",
  };
  if (account.shipTo[0]) await updateShipToAddress(account.id, account.shipTo[0].id, address);
  else await insertShipToAddress(account.id, { ...address, isDefault: true });
  const updated = await getAccountById(account.id);
  return updated?.shipTo.find((s) => s.line1 === address.line1)?.id ?? "";
}

/**
 * Turns a saved quote into an order at the quoted prices. Nothing is emailed: the order lands
 * as "submitted", and confirming it there is what writes to the customer, as for any order.
 */
export async function orderFromQuoteAction(quoteId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requirePermission("orders.manage");
  const quote = await getQuote(quoteId);
  if (!quote) return { error: "Το προτιμολόγιο δεν βρέθηκε." };
  const account = await getAccountById(String(formData.get("accountId") ?? ""));
  if (!account || account.role !== "buyer") return { error: "Διάλεξε πελάτη." };

  const styles = await getStylesByIds([...new Set(quote.lines.map((l) => l.styleId))]);
  const styleById = new Map(styles.map((s) => [s.id, s]));
  for (const line of quote.lines) {
    const style = styleById.get(line.styleId);
    if (!style || (style.status ?? "active") !== "active" || !style.colorways.some((c) => c.id === line.colorwayId)) {
      return { error: `Το ${style?.name ?? "ένα από τα προϊόντα"} δεν πωλείται πια. Φτιάξε νέο προτιμολόγιο.` };
    }
  }

  // Claim the quote before writing anything: two presses must not make two orders.
  if (!(await changeQuoteStatus(quoteId, "open", "ordered"))) {
    return { error: "Το προτιμολόγιο αυτό δεν είναι πια ανοιχτό. Ανανέωσε τη σελίδα." };
  }

  let orderId: string;
  try {
    orderId = await createOrder(account, quote.lines, quote.id, quote.terms, await resolveShipTo(account, quote.draft.recipient));
  } catch (err) {
    console.error(`[quotes] order from ${quoteId} failed:`, err);
    await changeQuoteStatus(quoteId, "ordered", "open");
    return { error: "Η παραγγελία δεν αποθηκεύτηκε. Δοκίμασε ξανά." };
  }

  await linkQuoteToOrder(quoteId, account.id, orderId);
  await logAudit(admin.id, "quote.ordered", "order", orderId, quoteId);
  for (const path of ["/admin", "/admin/orders", "/admin/quotes"]) revalidatePath(path);
  redirect(`/admin/orders/${orderId}`);
}

async function createOrder(
  account: Account,
  quoted: OrderLine[],
  quoteId: string,
  terms: Order["terms"],
  shipToId: string,
): Promise<string> {
  const { productionLeadTimeDays } = await getHomepageHero();
  // The owner has agreed to this one, so a shortfall always goes to production.
  const stockLines: StockLine[] = quoted.map(({ styleId, colorwayId, boxTypeId, qty }) => ({
    styleId,
    colorwayId,
    boxTypeId,
    qty,
    allowBackorder: true,
  }));
  const stock = await decrementInventoryForOrder(stockLines);
  if (!stock.ok) throw new Error("stock");

  const placedAt = new Date();
  const eta = new Date(placedAt.getTime() + productionLeadTimeDays * 86_400_000).toISOString().slice(0, 10);
  const order: Order = {
    id: generateOrderId(placedAt),
    placedAt: placedAt.toISOString(),
    status: "submitted",
    terms,
    shipToId,
    notes: `Proforma ${quoteId}`,
    lines: quoted.map((line, i) => ({
      ...line,
      fulfillment: stock.fulfillments[i],
      productionEta: stock.fulfillments[i] === "production" ? eta : undefined,
    })),
  };

  for (let attempt = 1; ; attempt += 1) {
    try {
      await addOrder(account.id, order);
      return order.id;
    } catch (err) {
      if (err instanceof DuplicateOrderIdError && attempt < ORDER_ID_MAX_ATTEMPTS) {
        order.id = generateOrderId(placedAt);
        continue;
      }
      await restoreInventoryForLines(stockLines.filter((_, i) => stock.fulfillments[i] === "stock"));
      throw err;
    }
  }
}

export async function setQuoteDeclinedAction(quoteId: string, declined: boolean): Promise<void> {
  const admin = await requirePermission("orders.manage");
  const changed = await changeQuoteStatus(quoteId, declined ? "open" : "declined", declined ? "declined" : "open");
  if (changed) await logAudit(admin.id, declined ? "quote.declined" : "quote.reopened", "quote", quoteId);
  for (const path of ["/admin", "/admin/quotes", `/admin/quotes/${quoteId}`]) revalidatePath(path);
}

/** Bound to `.bind(null, accountId)`. */
export async function saveCustomerNotesAction(accountId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requirePermission("accounts.manage");
  await setAdminNotes(accountId, String(formData.get("notes") ?? "").trim().slice(0, 5000));
  await logAudit(admin.id, "account.notes_updated", "account", accountId);
  revalidatePath(`/admin/accounts/${accountId}`);
  return { success: "Αποθηκεύτηκε." };
}
