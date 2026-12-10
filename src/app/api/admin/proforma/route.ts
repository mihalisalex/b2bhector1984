import { getCurrentAccount } from "@/lib/session";
import { hasPermission } from "@/lib/data/permissions";
import { getStyleById } from "@/lib/data/styles";
import { getInventoryForStyles } from "@/lib/data/inventory";
import { buildInvoicePdf } from "@/lib/pdf/buildInvoicePdf";
import { parseProformaDraft, resolveProforma, ProformaError } from "@/lib/proformaDraft";
import { getAccountById } from "@/lib/data/accounts";
import { markQuoteEmailed, saveQuote } from "@/lib/data/quotes";
import { sendEmail } from "@/lib/email";
import { buildProformaEmailBody, proformaEmailSubject, textToHtml } from "@/lib/emailTemplates";
import { getDictionary } from "@/i18n/getDictionary";
import type { Style } from "@/lib/types";

/**
 * Renders a custom proforma for the admin's on-the-spot quote builder.
 *
 * Saves the quote (so it can be found again and turned into an order) and returns a PDF. It is
 * still not an order: no stock moves — see the note at the top of `proformaDraft.ts`.
 *
 * Guarded by a session, the admin role, and the `orders.manage` permission. This
 * endpoint prices the whole catalogue at every terms level, so it must never be reachable
 * by a buyer — wholesale prices are withheld from logged-out visitors on the storefront,
 * and an open quote endpoint would hand them over in a document instead.
 */
export async function POST(request: Request) {
  const account = await getCurrentAccount();
  if (!account) return new Response("Unauthorized", { status: 401 });
  if (account.role !== "admin") return new Response("Forbidden", { status: 403 });
  // Quotes carry trade prices and go out under the business's name, so they belong to the
  // same staff who can manage orders — not to every admin sub-role.
  if (!(await hasPermission(account.adminRole, "orders.manage"))) return new Response("Forbidden", { status: 403 });

  let draft;
  let accountId: string | undefined;
  try {
    const body = await request.json();
    draft = parseProformaDraft(body);
    if (typeof body.accountId === "string" && body.accountId) accountId = (await getAccountById(body.accountId))?.id;
  } catch (err) {
    if (err instanceof ProformaError) return new Response(err.message, { status: 400 });
    return new Response("Malformed request body.", { status: 400 });
  }

  const uniqueStyleIds = Array.from(new Set(draft.lines.map((l) => l.styleId)));
  const [styleEntries, inventoryByStyle] = await Promise.all([
    Promise.all(uniqueStyleIds.map(async (id) => [id, await getStyleById(id)] as const)),
    getInventoryForStyles(uniqueStyleIds),
  ]);
  const styleById = new Map<string, Style | undefined>(styleEntries);

  let resolved;
  try {
    resolved = resolveProforma(draft, styleById, inventoryByStyle);
  } catch (err) {
    if (err instanceof ProformaError) return new Response(err.message, { status: 400 });
    throw err;
  }

  // Saved before the PDF is drawn, because the saved quote decides the reference printed on it.
  // A failed save must not cost the owner the document, with the customer perhaps in front of
  // them, but they are told (the header below).
  let saved = true;
  try {
    resolved.reference = await saveQuote({ draft, resolved, accountId });
  } catch (err) {
    saved = false;
    console.error("[proforma] quote not saved:", err);
  }

  let buffer: Buffer;
  try {
    buffer = await buildInvoicePdf({
      order: {
        id: resolved.reference,
        placedAt: new Date().toISOString(),
        // Renders as "PROFORMA INVOICE" on the document — the same header a real
        // pre-confirmation order gets, which is exactly what this is.
        status: "submitted",
        terms: draft.terms,
      },
      businessName: draft.recipient.businessName,
      contactName: draft.recipient.contactName,
      shipTo: resolved.shipTo,
      lines: resolved.lines,
      styleById,
      locale: draft.locale,
      vatExemptAbroad: !draft.chargeVat,
    });
  } catch (err) {
    // Same failure mode the order invoice guards: one product photo that 404s or is in a
    // format react-pdf can't decode fails the whole render.
    console.error("[proforma] Failed to render custom proforma:", err);
    return new Response("Could not generate this proforma right now — please try again shortly.", { status: 500 });
  }

  if (draft.delivery === "email") {
    const to = draft.recipient.email;
    // `parseProformaDraft` already refuses email delivery without an address; this is the
    // type-level echo of that, not a second policy.
    if (!to) return new Response("No recipient email address.", { status: 400 });

    const dict = (await getDictionary(draft.locale)).email;
    const subject = proformaEmailSubject(dict, resolved.reference);

    // sendEmail never throws — it logs and returns, so a provider outage cannot 500 this
    // route. That also means it cannot report failure, so the reply below says the message
    // was sent for delivery rather than claiming it arrived.
    await sendEmail({
      to,
      subject,
      html: textToHtml(
        buildProformaEmailBody(dict, resolved.reference, draft.recipient.contactName),
        subject,
        dict,
        draft.locale,
      ),
      attachments: [
        {
          filename: `${resolved.reference}.pdf`,
          contentBase64: buffer.toString("base64"),
          contentType: "application/pdf",
        },
      ],
    });

    if (saved) await markQuoteEmailed(resolved.reference).catch((err) => console.error("[proforma]", err));

    return Response.json({ sentTo: to, reference: resolved.reference, saved });
  }

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${resolved.reference}.pdf"`,
      "Cache-Control": "no-store",
      "X-Quote-Saved": saved ? "1" : "0",
    },
  });
}
