import type { Metadata } from "next";
import Link from "next/link";
import { getDictionary } from "@/i18n/getDictionary";
import { t } from "@/i18n/format";
import { withLocale } from "@/i18n/paths";
import type { Locale } from "@/i18n/config";
import { getCurrentAccount } from "@/lib/session";
import { getHomepageHero } from "@/lib/data/siteContent";
import { getStorefrontStyles } from "@/lib/data/styles";
import { getAvailableBoxTypes } from "@/lib/data/boxTypes";
import { getInventoryForStyles, totalOnHandForStyle } from "@/lib/data/inventory";
import { listImagesForStyles } from "@/lib/data/styleImages";
import { getFavoriteStyleIds } from "@/lib/data/favorites";
import { ProductCard } from "@/components/product/ProductCard";
import { withoutPrices } from "@/lib/withoutPrices";
import { pageMetadata } from "@/lib/seo";
import { LinkButton } from "@/components/ui/Button";
import { AddSelectionButton } from "@/components/selection/AddSelectionButton";
import type { Style } from "@/lib/types";

type Params = Promise<{ lang: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const locale = (await params).lang as Locale;
  const { firstOrder } = await getDictionary(locale);
  return pageMetadata({ title: firstOrder.title, description: firstOrder.meta, path: "/first-order", locale });
}

/**
 * What the owner gives a new shop to start with, one box of each. The shoes are picked at
 * /admin/content. Anyone can see them; prices and the button that fills the cart are for
 * signed-in shops, as everywhere else.
 */
export default async function FirstOrderPage({ params }: { params: Params }) {
  const locale = (await params).lang as Locale;
  const [dict, account, hero, all] = await Promise.all([getDictionary(locale), getCurrentAccount(), getHomepageHero(), getStorefrontStyles()]);
  const d = dict.firstOrder;
  // The storefront list already leaves out closed seasons and retired shoes.
  const byId = new Map(all.map((s) => [s.id, s]));
  const pick = (ids: string[]) =>
    ids
      .map((id) => byId.get(id))
      .filter((s): s is Style => Boolean(s))
      .map((s) => (account ? s : withoutPrices(s)));
  const styles = pick(hero.firstOrderStyleIds);
  const optional = pick(hero.firstOrderOptionalIds.filter((id) => !hero.firstOrderStyleIds.includes(id)));
  const styleIds = [...styles, ...optional].map((s) => s.id);
  const [inventory, images, favorites] = await Promise.all([
    getInventoryForStyles(styleIds),
    listImagesForStyles(styleIds),
    account ? getFavoriteStyleIds(account.id) : Promise.resolve(new Set<string>()),
  ]);
  const pairs = styles.reduce((sum, s) => sum + getAvailableBoxTypes(s)[0].totalPairs, 0);

  const grid = (shoes: Style[]) => (
    <div className="grid grid-cols-2 gap-x-0.5 gap-y-12 lg:grid-cols-4">
      {shoes.map((style) => (
        <ProductCard
          key={style.id}
          style={style}
          totalOnHand={totalOnHandForStyle(style.id, inventory)}
          priceMultiplier={account?.priceMultiplier ?? 1}
          showPricing={Boolean(account)}
          favorited={account ? favorites.has(style.id) : undefined}
          inventory={account ? inventory[style.id] : undefined}
          images={images[style.id] ?? []}
          inset
          priority={styleIds.indexOf(style.id) < 2}
        />
      ))}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1800px] pb-24">
      <header className="px-6 pb-10 pt-8 lg:px-10 lg:pb-12 lg:pt-12">
        <p className="text-[11px] uppercase tracking-[0.24em] text-ink-soft">{d.eyebrow}</p>
        <h1 className="font-display mt-3 text-4xl leading-[1.05] text-ink lg:text-5xl">{d.title}</h1>
        <p className="mt-5 max-w-[60ch] text-[15px] leading-relaxed text-ink">{styles.length > 0 ? d.body : dict.selection.empty}</p>
        <div className="mt-7">
          {styles.length === 0 ? (
            <LinkButton href={withLocale(locale, "/catalogue")} size="lg">{dict.selection.catalogue}</LinkButton>
          ) : account ? (
            <AddSelectionButton styles={styles} priceMultiplier={account.priceMultiplier} showPrepaid />
          ) : (
            <>
              <LinkButton href={withLocale(locale, "/apply")} size="lg">{dict.nav.applyForAccess}</LinkButton>
              <p className="mt-3 text-sm tabular-nums text-ink">{t(d.count, { boxes: styles.length, pairs })}</p>
              <p className="mt-1 text-sm text-ink-soft">
                {d.visitor}{" "}
                <Link
                  href={withLocale(locale, `/login?next=${encodeURIComponent(withLocale(locale, "/first-order"))}`)}
                  className="underline underline-offset-4 hover:text-ink"
                >
                  {d.login}
                </Link>
              </p>
            </>
          )}
        </div>
      </header>

      {grid(styles)}

      {optional.length > 0 && (
        <section className="mt-20">
          <div className="px-6 pb-8 lg:px-10">
            <h2 className="font-display text-3xl text-ink lg:text-4xl">{d.optional}</h2>
            <p className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-ink-soft">{d.optionalNote}</p>
          </div>
          {grid(optional)}
        </section>
      )}
    </div>
  );
}
