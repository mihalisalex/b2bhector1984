import Link from "next/link";
import { listQuotes } from "@/lib/data/quotes";
import { formatEUR, summarizeOrder } from "@/lib/pricing";
import { formatDate } from "@/lib/format";
import { BUTTON, QuoteBadge } from "@/components/admin/crm";

export const metadata = { title: "Προτιμολόγια", robots: { index: false, follow: false } };

export default async function QuotesPage() {
  const quotes = await listQuotes();
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-300 pb-6">
        <h1 className="font-display text-3xl font-semibold text-ink">Προτιμολόγια</h1>
        <Link href="/admin/proforma" className={BUTTON}>Νέο προτιμολόγιο</Link>
      </div>
      {quotes.length === 0 ? (
        <p className="mt-6 text-sm text-ink-soft">Κανένα ακόμα. Κάθε προτιμολόγιο που στέλνεις ή κατεβάζεις θα μένει εδώ.</p>
      ) : (
        <div className="mt-6 overflow-x-auto border border-stone-300 bg-white">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-stone-300 bg-stone-100 text-left text-ink-soft">
                <th className="px-4 py-2.5 font-semibold">Κατάστημα</th>
                <th className="px-4 py-2.5 font-semibold">Ημερομηνία</th>
                <th className="px-4 py-2.5 text-right font-semibold">Ζευγάρια</th>
                <th className="px-4 py-2.5 text-right font-semibold">Σύνολο</th>
                <th className="px-4 py-2.5 font-semibold">Κατάσταση</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((q) => {
                const { totalPairs, grandTotal } = summarizeOrder(q);
                return (
                  <tr key={q.id} className="border-b border-stone-200 last:border-b-0">
                    <td className="px-4 py-3">
                      <Link href={`/admin/quotes/${q.id}`} className="font-semibold text-ink underline decoration-stone-300 underline-offset-4 hover:decoration-ink">{q.businessName}</Link>
                      <p className="text-xs text-ink-soft">{q.id}{q.emailedAt ? " · στάλθηκε με email" : ""}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-soft">{formatDate(q.createdAt, "el")}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">{totalPairs}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">{formatEUR(grandTotal, "el")}</td>
                    <td className="px-4 py-3"><QuoteBadge status={q.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
