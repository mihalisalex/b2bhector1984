import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccountById } from "@/lib/data/accounts";
import { getOrdersForAccount } from "@/lib/runtimeOrders";
import { listQuotes } from "@/lib/data/quotes";
import { getAdminNotes, getViewsForAccount, listCartLines, priceCart } from "@/lib/data/customerActivity";
import { listSelections, selectionUrl } from "@/lib/data/selections";
import { getAllStylesForAdmin } from "@/lib/data/styles";
import { formatEUR, MIN_ORDER_PAIRS, summarizeOrder } from "@/lib/pricing";
import { formatDate } from "@/lib/format";
import { ORDER_STATUS_EL, TERMS_EL } from "@/lib/orderLabels";
import { buyerWhatsAppLink } from "@/lib/buyerWhatsApp";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CustomerNotes } from "@/components/admin/CustomerNotes";
import { CopyLinkButton, DeleteSelectionButton } from "@/components/admin/SelectionForms";
import { BUTTON, BUTTON_LIGHT, Empty, Panel, QuoteBadge, ShoeThumb, timeAgo, WhatsAppLink } from "@/components/admin/crm";

export const metadata = { title: "Πελάτης", robots: { index: false, follow: false } };

const eur = (n: number) => formatEUR(n, "el");
const ROW = "flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-stone-200 py-3 text-sm text-ink-soft first:border-t-0 first:pt-0 last:pb-0";
const NAME = "font-semibold text-ink underline decoration-stone-300 underline-offset-4 hover:decoration-ink";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const account = await getAccountById(id);
  if (!account || account.role !== "buyer") notFound();

  const [orders, quotes, selections, notes, views, cartLines, styles] = await Promise.all([
    getOrdersForAccount(id),
    listQuotes({ accountId: id }),
    listSelections(id),
    getAdminNotes(id),
    getViewsForAccount(id),
    listCartLines(id),
    getAllStylesForAdmin(),
  ]);
  const styleById = new Map(styles.map((s) => [s.id, s]));
  const cart = priceCart(cartLines, account, styleById);
  const cartPairs = cart.reduce((sum, l) => sum + l.pairs, 0);
  const missing = Math.max(0, (account.minOrderPairs ?? MIN_ORDER_PAIRS) - cartPairs);
  const live = orders.filter((o) => o.status !== "cancelled").map((o) => summarizeOrder(o));

  return (
    <div className="max-w-5xl">
      <nav className="mb-6 text-xs text-ink-soft">
        <Link href="/admin/accounts" className="hover:text-ink">Πελάτες</Link> / {account.businessName}
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-300 pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">{account.businessName}</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            {account.contactName} · <a href={`mailto:${account.email}`} className="underline underline-offset-4 hover:text-ink">{account.email}</a>
            {account.phone && ` · ${account.phone}`}
            <br />
            {account.storeLocation} · {TERMS_EL[account.creditTerms]}
            {account.priceMultiplier !== 1 && ` · δικές του τιμές (×${account.priceMultiplier})`}
          </p>
          <p className="mt-2 text-sm text-ink">
            {live.length === 0
              ? "Καμία παραγγελία ακόμα"
              : `${live.length === 1 ? "1 παραγγελία" : `${live.length} παραγγελίες`} · ${live.reduce((s, o) => s + o.totalPairs, 0)} ζευγάρια · ${eur(live.reduce((s, o) => s + o.total, 0))} χωρίς ΦΠΑ`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <WhatsAppLink href={buyerWhatsAppLink(account, cart.length > 0 ? "cart" : "hello")}>Γράψε με WhatsApp</WhatsAppLink>
          <Link href={`/admin/proforma?account=${id}`} className={BUTTON}>Νέο προτιμολόγιο</Link>
        </div>
      </div>

      <div className="mt-6 grid gap-6">
        <Panel title="Σημειώσεις" hint="Τις βλέπεις μόνο εσύ.">
          <CustomerNotes accountId={id} notes={notes} />
        </Panel>

        <Panel title="Επιλογή παπουτσιών" hint="Διάλεξε παπούτσια για τον πελάτη και στείλε του τον σύνδεσμο. Χωρίς σύνδεση βλέπει τα παπούτσια και το μήνυμά σου. Οι τιμές του φαίνονται μόνο όταν συνδεθεί.">
          {selections.map((s) => {
            const url = selectionUrl(s.id, account);
            return (
              <div key={s.id} className={ROW}>
                <p>
                  <a href={url} target="_blank" rel="noopener noreferrer" className={NAME}>{s.styleIds.length === 1 ? "1 παπούτσι" : `${s.styleIds.length} παπούτσια`}</a> · {formatDate(s.createdAt, "el")} ·{" "}
                  {s.lastOpenedAt ? `το άνοιξε ${timeAgo(s.lastOpenedAt)}` : "δεν το άνοιξε ακόμα"}
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <WhatsAppLink href={buyerWhatsAppLink(account, "selection", url)}>Στείλε με WhatsApp</WhatsAppLink>
                  <CopyLinkButton url={url} />
                  <Link href={`/admin/accounts/${id}/selection?edit=${s.id}`} className="underline underline-offset-4 hover:text-ink">Αλλαγή</Link>
                  <DeleteSelectionButton accountId={id} selectionId={s.id} />
                </div>
              </div>
            );
          })}
          <Link href={`/admin/accounts/${id}/selection`} className={`${BUTTON_LIGHT} ${selections.length > 0 ? "mt-4" : ""}`}>Νέα επιλογή</Link>
        </Panel>

        <Panel title="Στο καλάθι του τώρα">
          {cart.length === 0 ? <Empty>Άδειο.</Empty> : (
            <>
              {cart.map((l) => (
                <div key={`${l.styleId}-${l.colorwayId}-${l.boxTypeId}`} className={ROW}>
                  <div className="flex items-center gap-4">
                    <ShoeThumb src={l.style.primaryImageUrl} />
                    <p><span className="font-semibold text-ink">{l.style.name}</span><br />{l.pairs} ζευγάρια</p>
                  </div>
                  <span className="tabular-nums text-ink">{eur(l.total)}</span>
                </div>
              ))}
              <p className="mt-3 border-t border-stone-300 pt-3 text-sm text-ink">
                {cartPairs} ζευγάρια · {eur(cart.reduce((s, l) => s + l.total, 0))} χωρίς ΦΠΑ
                {missing > 0 && ` · λείπουν ${missing} για το ελάχιστο`}
              </p>
            </>
          )}
        </Panel>

        <Panel title="Παραγγελίες">
          {orders.length === 0 ? <Empty>Καμία ακόμα.</Empty> : orders.map((o) => {
            const s = summarizeOrder(o);
            return (
              <div key={o.id} className={ROW}>
                <p><Link href={`/admin/orders/${o.id}`} className={NAME}>{o.id}</Link> · {formatDate(o.placedAt, "el")} · {s.totalPairs} ζευγάρια · {eur(s.grandTotal)}</p>
                <StatusBadge status={o.status} label={ORDER_STATUS_EL[o.status]} />
              </div>
            );
          })}
        </Panel>

        <Panel title="Προτιμολόγια">
          {quotes.length === 0 ? <Empty>Κανένα ακόμα.</Empty> : quotes.map((q) => (
            <div key={q.id} className={ROW}>
              <p><Link href={`/admin/quotes/${q.id}`} className={NAME}>{q.id}</Link> · {formatDate(q.createdAt, "el")} · {eur(summarizeOrder(q).grandTotal)}</p>
              <QuoteBadge status={q.status} />
            </div>
          ))}
        </Panel>

        <Panel title="Τι κοίταξε" hint="Τα παπούτσια που άνοιξε όσο ήταν συνδεδεμένος, τα πιο πρόσφατα πρώτα.">
          {views.length === 0 ? <Empty>Δεν έχει ανοίξει κανένα ακόμα.</Empty> : views.slice(0, 12).map((v) => {
            const style = styleById.get(v.styleId);
            if (!style) return null;
            return (
              <div key={v.styleId} className={ROW}>
                <div className="flex items-center gap-4">
                  <ShoeThumb src={style.primaryImageUrl} />
                  <Link href={`/admin/products/${style.id}`} className={NAME}>{style.name}</Link>
                </div>
                <span>{v.times === 1 ? "1 φορά" : `${v.times} φορές`} · {timeAgo(v.lastViewed)}</span>
              </div>
            );
          })}
        </Panel>
      </div>
    </div>
  );
}
