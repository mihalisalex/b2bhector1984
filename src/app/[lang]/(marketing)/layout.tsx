import { getAccountForAudience } from "@/lib/session";
import { getStorefrontStyles } from "@/lib/data/styles";
import { getHomepageHero } from "@/lib/data/siteContent";
import { hasOrdered } from "@/lib/runtimeOrders";
import { CatalogProvider } from "@/lib/catalog-context";
import { CartProvider } from "@/lib/cart-context";
import { chargesGreekVat } from "@/lib/tax";
import { HomeAnnouncementBar } from "@/components/layout/HomeAnnouncementBar";
import { MarketingHeader } from "@/components/layout/MarketingHeader";
import { Footer } from "@/components/layout/Footer";
import { getDictionary } from "@/i18n/getDictionary";
import type { Locale } from "@/i18n/config";

export default async function MarketingLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  // string, not Locale — see the comment on src/app/[lang]/layout.tsx's params type.
  params: Promise<{ lang: string; audience?: string }>;
}) {
  const { lang: rawLang, audience } = await params;
  const lang = rawLang as Locale;
  const [account, hero, dict] = await Promise.all([getAccountForAudience(audience), getHomepageHero(), getDictionary(lang)]);

  const ordered = account && hero.announcementEnabled ? await hasOrdered(account.id) : false;

  const content = (
    <>
      <HomeAnnouncementBar
        enabled={hero.announcementEnabled}
        text={hero.announcementText}
        textEl={hero.announcementTextEl}
        href={hero.announcementHref}
        color={hero.announcementColor}
        hasOrdered={ordered}
      />
      <MarketingHeader account={account} locale={lang} dict={dict} />
      <main className="flex-1">{children}</main>
      <Footer locale={lang} dict={dict} />
    </>
  );

  // A logged-in buyer's cart persists even while browsing marketing pages
  // (brand story, FAQ, etc.) — only wrap in the cart's providers when there's
  // an account to scope it to; anonymous visitors have no cart to show.
  if (!account) return content;

  const styles = await getStorefrontStyles();
  // Empty, not fetched: nothing under the marketing tree reads live stock through this
  // context (product-bearing marketing pages pass their own `inventory` prop directly,
  // same as the catalogue) — checkout (the one consumer of context inventory) only ever
  // renders under the shop tree, which fetches the real thing in its own layout.
  return (
    <CatalogProvider styles={styles} productionLeadTimeDays={hero.productionLeadTimeDays} inventory={{}}>
      <CartProvider accountId={account.id} priceMultiplier={account.priceMultiplier} minOrderPairs={account.minOrderPairs} chargesVat={chargesGreekVat(account.country)} defaultTerms={account.creditTerms}>
        {content}
      </CartProvider>
    </CatalogProvider>
  );
}
