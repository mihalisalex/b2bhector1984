import { getAllStylesForAdmin } from "@/lib/data/styles";
import { getAllAccounts } from "@/lib/data/accounts";
import { getAvailableBoxTypes } from "@/lib/data/boxTypes";
import { CATEGORY_LABEL } from "@/lib/data/styleLabels";
import { getUnitPrice } from "@/lib/pricing";
import { resolveLocale } from "@/lib/localeHeuristic";
import { chargesGreekVat } from "@/lib/tax";
import { getQuote } from "@/lib/data/quotes";
import { ProformaBuilder, type ProformaAccount, type ProformaInitial, type ProformaStyle } from "@/components/admin/proforma/ProformaBuilder";

export const metadata = { title: "Νέο προτιμολόγιο", robots: { index: false, follow: false } };

/**
 * Build a proforma for anyone, from the real catalogue, without them having an account.
 *
 * The page shape is deliberate: everything the builder needs is computed here, on the
 * server, and handed down as plain data. In particular the per-terms unit prices are
 * precomputed with the same `getUnitPrice` the checkout uses, so the running total the
 * admin reads on screen and the figure the PDF prints come from one source. A second
 * pricing implementation in the browser is how a quote ends up disagreeing with its own
 * invoice.
 */
export default async function AdminProformaPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string; from?: string }>;
}) {
  const { account: forAccount, from } = await searchParams;
  // Closed seasons included: the owner can still quote one by hand. Drafts and archived stay out.
  const [allStyles, accounts] = await Promise.all([getAllStylesForAdmin(), getAllAccounts()]);
  const styles = allStyles.filter((s) => (s.status ?? "active") === "active" && s.colorways.length > 0);

  const styleData: ProformaStyle[] = styles
    .map((style) => ({
      id: style.id,
      name: style.name,
      styleNumber: style.styleNumber,
      category: CATEGORY_LABEL[style.category] ?? style.category,
      vatRate: style.vatRate,
      colorways: style.colorways.map((c) => ({ id: c.id, name: c.name })),
      // Every style in this catalogue currently has exactly one box format; the builder
      // still renders a picker because the column allows more and one day may hold them.
      boxTypes: getAvailableBoxTypes(style).map((b) => ({ id: b.id, label: b.label, totalPairs: b.totalPairs })),
      unitPriceByTerms: {
        prepay: getUnitPrice(style, "prepay"),
        net30: getUnitPrice(style, "net30"),
        net60: getUnitPrice(style, "net60"),
      },
    }))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  const accountData: ProformaAccount[] = accounts.map((a) => ({
    id: a.id,
    businessName: a.businessName,
    contactName: a.contactName,
    email: a.email,
    priceMultiplier: a.priceMultiplier,
    creditTerms: a.creditTerms,
    // Same resolution the order invoice uses: the stored locale, else a guess from the
    // store location. An account with no language on file still gets a sensible default
    // rather than the admin's own.
    locale: resolveLocale(a.locale, a.storeLocation),
    chargesVat: chargesGreekVat(a.country),
    shipTo: a.shipTo.map((s) => ({
      label: s.label,
      line1: s.line1,
      line2: s.line2,
      city: s.city,
      state: s.state,
      zip: s.zip,
      isDefault: s.isDefault,
    })),
  }));

  let initial: ProformaInitial | undefined;
  let dropped = 0;
  const quote = from ? await getQuote(from) : undefined;
  const picked = accountData.find((a) => a.id === forAccount);
  if (quote) {
    const lines = quote.draft.lines.filter((l) => {
      const style = styleData.find((s) => s.id === l.styleId);
      return style?.colorways.some((c) => c.id === l.colorwayId) && style.boxTypes.some((b) => b.id === l.boxTypeId);
    });
    dropped = quote.draft.lines.length - lines.length;
    initial = { ...quote.draft, lines, accountId: quote.accountId };
  } else if (picked) {
    const ship = picked.shipTo.find((s) => s.isDefault) ?? picked.shipTo[0];
    initial = {
      accountId: picked.id,
      recipient: {
        businessName: picked.businessName,
        contactName: picked.contactName,
        email: picked.email,
        addressLine1: ship?.line1,
        addressLine2: ship?.line2,
        city: ship?.city,
        region: ship?.state,
        postalCode: ship?.zip,
      },
      terms: picked.creditTerms,
      locale: picked.locale,
      chargeVat: picked.chargesVat,
      lines: [],
    };
  }

  return (
    <div>
      <h1 className="font-display border-b border-stone-300 pb-6 text-2xl font-bold uppercase tracking-tight text-ink">
        Νέο προτιμολόγιο
      </h1>
      <p className="mt-4 max-w-[70ch] text-sm leading-relaxed text-ink-soft">
        Φτιάξε προτιμολόγιο για οποιονδήποτε: υπάρχοντα πελάτη ή κατάστημα χωρίς λογαριασμό. Βγαίνει PDF για εκτύπωση ή email και μένει αποθηκευμένο στα Προτιμολόγια. Αν ο πελάτης συμφωνήσει, το κάνεις παραγγελία από εκεί.
      </p>

      {dropped > 0 && (
        <p className="mt-4 text-sm text-ember">Κάποια παπούτσια του προτιμολογίου δεν πωλούνται πια και αφαιρέθηκαν.</p>
      )}

      {styleData.length === 0 ? (
        <div className="mt-8 border border-dashed border-stone-300 bg-stone-100 px-6 py-16 text-center text-sm text-ink-soft">
          Δεν υπάρχουν ενεργά προϊόντα.
        </div>
      ) : (
        <ProformaBuilder styles={styleData} accounts={accountData} initial={initial} />
      )}
    </div>
  );
}
