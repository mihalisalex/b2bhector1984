import { getCurrentAccount } from "@/lib/session";
import { hasPermission } from "@/lib/data/permissions";
import { getQuote } from "@/lib/data/quotes";
import { getStylesByIds } from "@/lib/data/styles";
import { buildInvoicePdf } from "@/lib/pdf/buildInvoicePdf";
import { quoteShipTo } from "@/lib/proformaDraft";

/** The same proforma again, with the reference, date and prices it was first given. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const account = await getCurrentAccount();
  if (!account) return new Response("Unauthorized", { status: 401 });
  if (account.role !== "admin") return new Response("Forbidden", { status: 403 });
  if (!(await hasPermission(account.adminRole, "orders.manage"))) return new Response("Forbidden", { status: 403 });

  const quote = await getQuote((await params).id);
  if (!quote) return new Response("Not found", { status: 404 });

  const styles = await getStylesByIds([...new Set(quote.lines.map((l) => l.styleId))]);
  const buffer = await buildInvoicePdf({
    order: { id: quote.id, placedAt: quote.createdAt, status: "submitted", terms: quote.terms },
    businessName: quote.businessName,
    contactName: quote.contactName,
    shipTo: quoteShipTo(quote.draft.recipient),
    lines: quote.lines,
    styleById: new Map(styles.map((s) => [s.id, s])),
    locale: quote.locale,
    vatExemptAbroad: !quote.draft.chargeVat,
  });
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${quote.id}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
