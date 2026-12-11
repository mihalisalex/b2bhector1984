import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary } from "@/i18n/getDictionary";
import { t } from "@/i18n/format";
import { withLocale } from "@/i18n/paths";
import type { Locale } from "@/i18n/config";
import { getCurrentAccount } from "@/lib/session";
import { getAccountById } from "@/lib/data/accounts";
import { getSelection } from "@/lib/data/selections";
import { getStorefrontStyles } from "@/lib/data/styles";
import { getInventoryForStyles, totalOnHandForStyle } from "@/lib/data/inventory";
import { listImagesForStyles } from "@/lib/data/styleImages";
import { getFavoriteStyleIds } from "@/lib/data/favorites";
import { ProductCard } from "@/components/product/ProductCard";
import { withoutPrices } from "@/lib/withoutPrices";
import { LinkButton } from "@/components/ui/Button";
import { AddSelectionButton } from "@/components/selection/AddSelectionButton";
import { TrackSelectionOpened } from "@/components/selection/TrackSelectionOpened";

type Params = Promise<{ lang: string; id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  const dict = await getDictionary(lang as Locale);
  return { title: dict.selection.title, robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/**
 * A page of shoes picked for one customer, sent to them as a link.
 *
 * The link works without signing in (it arrives in WhatsApp, on a phone), so it shows only
 * what is safe to be forwarded: the shoes and the owner's note. Prices and ordering appear
 * for the account it was made for, and for an admin checking what that customer sees.
 */
export default async function SelectionPage({ params }: { params: Params }) {
  const { lang, id } = await params;
  const locale = lang as Locale;
  const selection = await getSelection(id);
  if (!selection) notFound();
  const [dict, viewer, shop, all] = await Promise.all([
    getDictionary(locale),
    getCurrentAccount(),
    getAccountById(selection.accountId),
    getStorefrontStyles(),
  ]);
  if (!shop) notFound();

  const d = dict.selection;
  const isShop = viewer?.id === shop.id;
  const showPricing = isShop || viewer?.role === "admin";
  // The storefront list already leaves out closed seasons and retired shoes.
  const styles = all.filter((s) => selection.styleIds.includes(s.id)).map((s) => (showPricing ? s : withoutPrices(s)));
  const styleIds = styles.map((s) => s.id);
  const [inventory, images, favorites] = await Promise.all([
    getInventoryForStyles(styleIds),
    listImagesForStyles(styleIds),
    isShop ? getFavoriteStyleIds(shop.id) : Promise.resolve(new Set<string>()),
  ]);

  return (
    <div className="mx-auto max-w-[1800px] pb-24">
      <TrackSelectionOpened id={id} />
      <header className="px-6 pb-10 pt-8 lg:px-10 lg:pb-12 lg:pt-12">
        <p className="text-sm text-ink-soft">{t(d.eyebrow, { business: shop.businessName })}</p>
        <h1 className="font-display mt-2 text-4xl leading-[1.05] text-ink lg:text-5xl">{d.titleFor}</h1>
        {selection.note && <p className="mt-5 max-w-[60ch] whitespace-pre-line text-[15px] leading-relaxed text-ink">{selection.note}</p>}
        <div className="mt-7">
          {styles.length === 0 ? (
            <>
              <p className="text-[15px] text-ink-soft">{d.empty}</p>
              <LinkButton href={withLocale(locale, "/catalogue")} size="lg" className="mt-5">{d.catalogue}</LinkButton>
            </>
          ) : isShop ? (
            <AddSelectionButton styles={styles} priceMultiplier={shop.priceMultiplier} />
          ) : !viewer ? (
            <>
              <LinkButton href={withLocale(locale, `/login?next=${encodeURIComponent(withLocale(locale, `/selection/${id}`))}`)} size="lg">
                {d.signIn}
              </LinkButton>
              <p className="mt-3 text-sm text-ink-soft">{t(d.pricesNote, { business: shop.businessName })}</p>
            </>
          ) : viewer.role === "admin" ? (
            <p className="text-sm text-ink-soft">Έτσι τη βλέπει ο πελάτης όταν είναι συνδεδεμένος, μαζί με ένα κουμπί που τα βάζει όλα στο καλάθι του.</p>
          ) : (
            <p className="text-sm text-ink-soft">{t(d.pricesNote, { business: shop.businessName })}</p>
          )}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-x-0.5 gap-y-12 lg:grid-cols-3">
        {styles.map((style, i) => (
          <div key={style.id} className={i === 0 && styles.length % 2 === 1 ? "col-span-2 lg:col-span-1" : undefined}>
            <ProductCard
              style={style}
              totalOnHand={totalOnHandForStyle(style.id, inventory)}
              priceMultiplier={showPricing ? shop.priceMultiplier : 1}
              showPricing={showPricing}
              favorited={isShop ? favorites.has(style.id) : undefined}
              inventory={isShop ? inventory[style.id] : undefined}
              images={images[style.id] ?? []}
              inset
              priority={i < 2}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
