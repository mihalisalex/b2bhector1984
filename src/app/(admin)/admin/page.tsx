import Link from "next/link";
import { listAllOrders } from "@/lib/runtimeOrders";
import { getAllAccounts } from "@/lib/data/accounts";
import { listApplications } from "@/lib/data/applications";
import { listQuotes } from "@/lib/data/quotes";
import { getLastViews, getStyleViewCounts, listCartLines, priceCart } from "@/lib/data/customerActivity";
import { getAllStylesForAdmin } from "@/lib/data/styles";
import { formatEUR, MIN_ORDER_PAIRS, summarizeOrder } from "@/lib/pricing";
import { buyerWhatsAppLink } from "@/lib/buyerWhatsApp";
import { Empty, Panel, ShoeThumb, timeAgo, WhatsAppLink } from "@/components/admin/crm";

export const metadata = { title: "Σήμερα", robots: { index: false, follow: false } };

const QUIET_DAYS = 30;
const eur = (n: number) => formatEUR(n, "el");
const ROW = "flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-stone-200 py-3 first:border-t-0 first:pt-0 last:pb-0";
const NAME = "font-semibold text-ink underline decoration-stone-300 underline-offset-4 hover:decoration-ink";

function daysSince(iso: string): number {
  return Math.floor((new Date().getTime() - new Date(iso).getTime()) / 86_400_000);
}

export default async function TodayPage() {
  const [orders, accounts, applications, openQuotes, cartLines, lastViews, viewCounts, styles] = await Promise.all([
    listAllOrders(),
    getAllAccounts(),
    listApplications(),
    listQuotes({ status: "open" }),
    listCartLines(),
    getLastViews(),
    getStyleViewCounts(QUIET_DAYS),
    getAllStylesForAdmin(),
  ]);
  const styleById = new Map(styles.map((s) => [s.id, s]));

  const waitingOrders = orders.filter((o) => o.status === "submitted");
  const inProduction = orders.filter((o) => o.status === "confirmed" || o.status === "in_production");
  const pending = applications.filter((a) => a.status === "pending");
  const notActivated = applications.filter((a) => a.status === "approved");

  const carts = accounts.flatMap((account) => {
    const lines = priceCart(cartLines.filter((l) => l.accountId === account.id), account, styleById);
    if (lines.length === 0) return [];
    const pairs = lines.reduce((sum, l) => sum + l.pairs, 0);
    return [{
      account,
      pairs,
      total: lines.reduce((sum, l) => sum + l.total, 0),
      missing: Math.max(0, (account.minOrderPairs ?? MIN_ORDER_PAIRS) - pairs),
      updatedAt: lines.map((l) => l.updatedAt).sort().at(-1)!,
    }];
  });

  // Last sign of life: a shoe opened, a cart changed or an order placed.
  // A shop with a waiting cart is already in the list above.
  const quiet = accounts
    .filter((account) => !carts.some((c) => c.account.id === account.id))
    .map((account) => {
      const seen = [
        lastViews.get(account.id),
        ...cartLines.filter((l) => l.accountId === account.id).map((l) => l.updatedAt),
        ...orders.filter((o) => o.accountId === account.id).map((o) => o.placedAt),
      ].filter((d): d is string => Boolean(d));
      return { account, lastSeen: seen.sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) };
    })
    .filter(({ account, lastSeen }) => daysSince(lastSeen ?? account.approvedAt ?? account.appliedAt) >= QUIET_DAYS)
    .sort((a, b) => Date.parse(b.lastSeen ?? "1970-01-01") - Date.parse(a.lastSeen ?? "1970-01-01"));

  const popular = viewCounts
    .flatMap((v) => {
      const style = styleById.get(v.styleId);
      return style ? [{ ...v, style }] : [];
    })
    .sort((a, b) => b.shopViews - a.shopViews || b.visitorViews - a.visitorViews)
    .slice(0, 8);

  const nothingWaiting = waitingOrders.length + pending.length + openQuotes.length === 0;

  return (
    <div className="max-w-5xl">
      <h1 className="font-display border-b border-stone-300 pb-6 text-3xl font-semibold text-ink">Σήμερα</h1>

      <div className="mt-6 grid gap-6">
        <Panel title="Περιμένουν εσένα">
          {nothingWaiting && <Empty>Τίποτα δεν περιμένει. Όλα είναι απαντημένα.</Empty>}
          {waitingOrders.map((o) => (
            <div key={o.id} className={ROW}>
              <p className="text-sm text-ink-soft">
                Παραγγελία <Link href={`/admin/orders/${o.id}`} className={NAME}>{o.businessName}</Link> · {summarizeOrder(o).totalPairs} ζευγάρια · {eur(summarizeOrder(o).total)}
              </p>
              <span className="text-sm text-ink-soft">{timeAgo(o.placedAt)}</span>
            </div>
          ))}
          {pending.map((a) => (
            <div key={a.id} className={ROW}>
              <p className="text-sm text-ink-soft">
                Αίτηση <Link href="/admin/applications" className={NAME}>{a.businessName}</Link> · {a.storeLocation}
              </p>
              <span className="text-sm text-ink-soft">{timeAgo(a.submittedAt)}</span>
            </div>
          ))}
          {openQuotes.map((q) => {
            const account = accounts.find((a) => a.id === q.accountId);
            return (
              <div key={q.id} className={ROW}>
                <p className="text-sm text-ink-soft">
                  Προτιμολόγιο <Link href={`/admin/quotes/${q.id}`} className={NAME}>{q.businessName}</Link> · {eur(summarizeOrder(q).total)} · {timeAgo(q.createdAt)}
                </p>
                {account && <WhatsAppLink href={buyerWhatsAppLink(account, "quote", q.id)}>Ρώτησε με WhatsApp</WhatsAppLink>}
              </div>
            );
          })}
          {inProduction.length > 0 && (
            <p className="mt-4 text-sm text-ink-soft">
              Σε εξέλιξη: <Link href="/admin/orders" className={NAME}>{inProduction.length === 1 ? "1 παραγγελία" : `${inProduction.length} παραγγελίες`}</Link>
            </p>
          )}
          {notActivated.length > 0 && (
            <p className="mt-4 text-sm text-ink-soft">
              Εγκρίθηκαν αλλά δεν έβαλαν ακόμα κωδικό:{" "}
              <Link href="/admin/invite" className={NAME}>{notActivated.map((a) => a.businessName).join(", ")}</Link>
            </p>
          )}
        </Panel>

        <Panel title="Καλάθια που έμειναν στη μέση">
          {carts.length === 0 ? <Empty>Κανένα αυτή τη στιγμή.</Empty> : carts.map((c) => (
            <div key={c.account.id} className={ROW}>
              <p className="text-sm text-ink-soft">
                <Link href={`/admin/accounts/${c.account.id}`} className={NAME}>{c.account.businessName}</Link> · {c.pairs} ζευγάρια · {eur(c.total)}
                {c.missing > 0 && ` · λείπουν ${c.missing} για το ελάχιστο`} · {timeAgo(c.updatedAt)}
              </p>
              <WhatsAppLink href={buyerWhatsAppLink(c.account, "cart")}>Γράψε με WhatsApp</WhatsAppLink>
            </div>
          ))}
        </Panel>

        <Panel title="Μαγαζιά που ησύχασαν" hint={`Δεν άνοιξαν κανένα παπούτσι και δεν παρήγγειλαν τις τελευταίες ${QUIET_DAYS} μέρες.`}>
          {quiet.length === 0 ? <Empty>Κανένα.</Empty> : quiet.map(({ account, lastSeen }) => (
            <div key={account.id} className={ROW}>
              <p className="text-sm text-ink-soft">
                <Link href={`/admin/accounts/${account.id}`} className={NAME}>{account.businessName}</Link> · {lastSeen ? `τελευταία φορά ${timeAgo(lastSeen)}` : "δεν έχει μπει ποτέ"}
              </p>
              <WhatsAppLink href={buyerWhatsAppLink(account, "hello")}>Γράψε με WhatsApp</WhatsAppLink>
            </div>
          ))}
        </Panel>

        <Panel title="Τι κοιτάνε" hint="Πόσες φορές άνοιξαν κάθε παπούτσι τον τελευταίο μήνα. Πρώτα όσα κοίταξαν οι πελάτες σου.">
          {popular.length === 0 ? <Empty>Καμία επίσκεψη τον τελευταίο μήνα.</Empty> : popular.map((p) => (
            <div key={p.styleId} className={ROW}>
              <div className="flex min-w-0 items-center gap-4">
                <ShoeThumb src={p.style.primaryImageUrl} />
                <Link href={`/admin/products/${p.styleId}`} className={NAME}>{p.style.name}</Link>
              </div>
              <p className="text-sm tabular-nums text-ink-soft">πελάτες {p.shopViews} · επισκέπτες {p.visitorViews}</p>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}
