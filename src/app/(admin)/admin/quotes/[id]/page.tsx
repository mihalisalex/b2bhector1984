import Link from "next/link";
import { notFound } from "next/navigation";
import { getQuote } from "@/lib/data/quotes";
import { getAllAccounts } from "@/lib/data/accounts";
import { getStylesByIds } from "@/lib/data/styles";
import { getBoxType } from "@/lib/data/boxTypes";
import { formatEUR, summarizeOrder } from "@/lib/pricing";
import { formatDate } from "@/lib/format";
import { TERMS_EL } from "@/lib/orderLabels";
import { buyerWhatsAppLink } from "@/lib/buyerWhatsApp";
import { BUTTON_LIGHT, Panel, QuoteBadge, ShoeThumb, WhatsAppLink } from "@/components/admin/crm";
import { DeclineQuoteButton, QuoteToOrderForm } from "@/components/admin/QuoteActions";

export const metadata = { title: "Προτιμολόγιο", robots: { index: false, follow: false } };

const eur = (n: number) => formatEUR(n, "el");

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const quote = await getQuote((await params).id);
  if (!quote) notFound();
  const [accounts, styles] = await Promise.all([
    getAllAccounts(),
    getStylesByIds([...new Set(quote.lines.map((l) => l.styleId))]),
  ]);
  const styleById = new Map(styles.map((s) => [s.id, s]));
  // A quote typed by hand may still be for someone with an account: same email, same shop.
  const account =
    accounts.find((a) => a.id === quote.accountId) ??
    accounts.find((a) => quote.email && a.email.toLowerCase() === quote.email.toLowerCase());
  const totals = summarizeOrder(quote);

  return (
    <div className="max-w-5xl">
      <nav className="mb-6 text-xs text-ink-soft">
        <Link href="/admin/quotes" className="hover:text-ink">Προτιμολόγια</Link> / {quote.id}
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-300 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-semibold text-ink">{quote.businessName}</h1>
            <QuoteBadge status={quote.status} />
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            {formatDate(quote.createdAt, "el")} · {TERMS_EL[quote.terms]}
            {quote.emailedAt ? ` · στάλθηκε στο ${quote.email} στις ${formatDate(quote.emailedAt, "el")}` : " · δεν στάλθηκε με email"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a href={`/api/admin/quotes/${quote.id}/pdf`} className={BUTTON_LIGHT}>Λήψη PDF</a>
          <Link href={`/admin/proforma?from=${quote.id}`} className={BUTTON_LIGHT}>Άνοιγμα για αλλαγές</Link>
        </div>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Panel title="Παπούτσια">
          {quote.lines.map((line, i) => {
            const style = styleById.get(line.styleId);
            const pairs = line.qty * getBoxType(line.boxTypeId).totalPairs;
            return (
              <div key={i} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-stone-200 py-3 first:border-t-0 first:pt-0">
                <div className="flex items-center gap-4">
                  <ShoeThumb src={style?.primaryImageUrl} />
                  <div className="text-sm">
                    <p className="font-semibold text-ink">{style?.name ?? line.styleId}</p>
                    <p className="text-ink-soft">
                      {style?.colorways.find((c) => c.id === line.colorwayId)?.name} · {line.qty === 1 ? "1 κιβώτιο" : `${line.qty} κιβώτια`} · {pairs} ζευγάρια × {eur(line.unitPrice)}
                    </p>
                  </div>
                </div>
                <p className="text-sm tabular-nums text-ink">{eur(pairs * line.unitPrice)}</p>
              </div>
            );
          })}
          <dl className="mt-2 grid grid-cols-2 gap-y-1 border-t border-stone-300 pt-4 text-sm">
            <dt className="text-ink-soft">{totals.totalPairs} ζευγάρια, χωρίς ΦΠΑ</dt>
            <dd className="text-right tabular-nums text-ink">{eur(totals.total)}</dd>
            <dt className="text-ink-soft">ΦΠΑ</dt>
            <dd className="text-right tabular-nums text-ink">{eur(totals.vatTotal)}</dd>
            <dt className="font-semibold text-ink">Σύνολο</dt>
            <dd className="text-right font-semibold tabular-nums text-ink">{eur(totals.grandTotal)}</dd>
          </dl>
        </Panel>

        <div className="grid gap-6">
          {quote.status === "ordered" ? (
            <Panel title="Έγινε παραγγελία">
              {quote.orderId && <Link href={`/admin/orders/${quote.orderId}`} className={BUTTON_LIGHT}>Άνοιγμα παραγγελίας</Link>}
            </Panel>
          ) : (
            <>
              {quote.status === "open" && (
                <Panel title="Ο πελάτης συμφώνησε;" hint="Γίνεται παραγγελία με τις ίδιες τιμές. Ο πελάτης δεν παίρνει email μέχρι να την επιβεβαιώσεις.">
                  <QuoteToOrderForm
                    quoteId={quote.id}
                    accountId={account?.id}
                    accounts={accounts.map((a) => ({ id: a.id, name: a.businessName }))}
                  />
                </Panel>
              )}
              <div className="flex flex-wrap items-center gap-4">
                {account && quote.status === "open" && <WhatsAppLink href={buyerWhatsAppLink(account, "quote", quote.id)}>Ρώτησε με WhatsApp</WhatsAppLink>}
                <DeclineQuoteButton quoteId={quote.id} declined={quote.status === "declined"} />
              </div>
            </>
          )}
          {account && <Link href={`/admin/accounts/${account.id}`} className="text-sm text-ink underline underline-offset-4">Σελίδα πελάτη</Link>}
        </div>
      </div>
    </div>
  );
}
