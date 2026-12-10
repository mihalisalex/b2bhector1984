import "server-only";
import { localizeStyle } from "@/lib/localizeStyle";
import type { Locale } from "@/i18n/config";
import { originForLocale, urlForLocale } from "@/i18n/domains";
import { absoluteUrl } from "@/lib/seo";
import { getSeoLocaleOverrides, getSeoSettingsForLocale, type SeoSettings } from "@/lib/data/seoSettings";
import { getDictionary } from "@/i18n/getDictionary";
import { generateProductDescription, type ProductSeoSource } from "@/lib/seoAutogen";
import type { JournalPost, Style } from "@/lib/types";

/**
 * JSON-LD builders.
 *
 * Every builder returns a plain object or `null`; `null` means "this schema is
 * switched off in the SEO settings, or there isn't enough real data to emit it
 * validly". Emitting a half-populated schema is worse than emitting none —
 * Search Console flags incomplete required fields as errors against the whole
 * page, so the rule here is: only claim what the database actually knows.
 *
 * Notably absent: AggregateRating and Review. This app has no reviews feature
 * and no ratings data anywhere, and fabricating them would be both a Google
 * structured-data policy violation (rating markup must reflect genuine
 * user-supplied ratings) and a lie to buyers. `buildProductSchema` therefore
 * omits those properties entirely rather than inventing numbers — see the
 * `reviews` note in the admin SEO dashboard.
 */

export type JsonLd = Record<string, unknown>;

/** Drops undefined/null/empty-array/empty-string keys so no schema ships a hollow property. */
function compact(input: JsonLd): JsonLd {
  const out: JsonLd = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    if (typeof value === "string" && value.trim() === "") continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return out;
}

/**
 * Schema @ids are per-DOMAIN. The .gr Organization and the .com Organization are the same
 * company but two distinct web entities, and giving both the same @id while serving them
 * different URLs and addresses is a contradiction a validator will flag. Deriving the id
 * from the locale keeps each domain internally consistent.
 */
const organizationId = (locale: Locale) => `${originForLocale(locale)}/#organization`;
const websiteId = (locale: Locale) => `${originForLocale(locale)}/#website`;

/**
 * Organization, with a stable `@id` that every other schema on the site
 * references instead of repeating the publisher block. This is what lets
 * Google merge the graph across pages into one entity.
 */
export function buildOrganizationSchema(settings: SeoSettings, locale: Locale = "en"): JsonLd | null {
  if (!settings.schemaOrganization) return null;

  const hasAddress = Boolean(settings.organizationStreet || settings.organizationCity);
  const address = hasAddress
    ? compact({
        "@type": "PostalAddress",
        streetAddress: settings.organizationStreet,
        addressLocality: settings.organizationCity,
        addressRegion: settings.organizationRegion,
        postalCode: settings.organizationPostalCode,
        addressCountry: settings.organizationCountry,
      })
    : undefined;

  const contactPoint =
    settings.organizationEmail || settings.organizationPhone
      ? compact({
          "@type": "ContactPoint",
          contactType: "sales",
          email: settings.organizationEmail,
          telephone: settings.organizationPhone,
          areaServed: settings.organizationCountry,
        })
      : undefined;

  return compact({
    "@context": "https://schema.org",
    "@type": settings.localBusinessEnabled ? "LocalBusiness" : "Organization",
    "@id": organizationId(locale),
    name: settings.siteName,
    legalName: settings.organizationLegalName,
    url: originForLocale(locale),
    logo: settings.organizationLogoUrl ? absoluteUrl(settings.organizationLogoUrl, locale) : `${originForLocale(locale)}/icon`,
    description: settings.defaultDescription,
    foundingDate: settings.organizationFoundingYear,
    email: settings.organizationEmail,
    telephone: settings.organizationPhone,
    address,
    contactPoint,
    openingHours: settings.localBusinessEnabled ? settings.openingHours : undefined,
    sameAs: settings.socialProfiles,
  });
}

/**
 * WebSite + SearchAction.
 *
 * The site search this points at (`/catalogue?q=`) is behind the login, so the
 * SearchAction is only emitted when the catalogue is actually public. Pointing
 * Google's sitelinks searchbox at a URL that 307s to /login would be a broken
 * promise, and Search Console reports it as such.
 */
export function buildWebsiteSchema(settings: SeoSettings, locale: Locale = "en"): JsonLd | null {
  if (!settings.schemaWebsite) return null;

  const potentialAction = settings.commerceIndexable
    ? {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${originForLocale(locale)}/catalogue?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      }
    : undefined;

  return compact({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": websiteId(locale),
    url: originForLocale(locale),
    name: settings.siteName,
    description: settings.defaultDescription,
    publisher: { "@id": organizationId(locale) },
    inLanguage: locale,
    potentialAction,
  });
}

export interface Breadcrumb {
  name: string;
  path: string;
}

/**
 * `locale` decides the ORIGIN, not the path prefix — callers pass paths that already carry
 * whatever prefix their route uses. Without it every breadcrumb fell back to `SITE_URL`,
 * so hectorfootwear.com published breadcrumbs pointing at hectorfootwear.gr, and the German
 * articles published `hectorfootwear.gr/de/journal/…` — a host that serves no /de at all,
 * i.e. structured data citing URLs that do not exist.
 */
export function buildBreadcrumbSchema(
  trail: Breadcrumb[],
  settings: SeoSettings,
  locale: Locale = "en",
): JsonLd | null {
  if (!settings.schemaBreadcrumbs || trail.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path, locale),
    })),
  };
}

/**
 * Product + Offer + Brand.
 *
 * `availability` is derived from real inventory rather than hardcoded to
 * InStock, and the offer's price is the list (net-60) price — the same
 * pre-checkout reference figure the catalogue shows. Terms discounts are
 * negotiated per account and have no business in public markup.
 *
 * Returns null when the product schema switch is off, so an admin can disable
 * it wholesale if Search Console ever objects to marking up a gated page.
 */
export function buildProductSchema(
  style: Style,
  settings: SeoSettings,
  options: { imageUrls?: string[]; inStock?: boolean; showPricing?: boolean; locale?: Locale } = {},
): JsonLd | null {
  if (!settings.schemaProduct) return null;

  const copy = localizeStyle(style, options.locale ?? "en");
  const pageUrl = urlForLocale(options.locale ?? "en", `/product/${style.slug}`);
  const source: ProductSeoSource = {
    name: style.name,
    styleNumber: style.styleNumber,
    category: style.category,
    season: style.season,
    tagline: copy.tagline,
    description: copy.description,
    brandName: style.brandName,
    materials: copy.materials,
    tags: style.tags,
  };

  // `.map((u) => ...)`, not `.map(absoluteUrl)`: Array.map passes (value, index), and once
  // absoluteUrl gained a second parameter the index was being handed in as the locale.
  const images = (options.imageUrls ?? []).filter(Boolean).map((u) => absoluteUrl(u, options.locale));
  // No stock on hand is not "out of stock" when the style can still be ordered: every style
  // with `allowBackorder` goes to production instead, as a pre-order or made to order. This
  // used to say OutOfStock for all 31 styles — the stock table is empty because the whole
  // range is sold ahead of production — which is what Google showed in results.
  const availability =
    options.inStock === undefined
      ? undefined
      : options.inStock
        ? "https://schema.org/InStock"
        : style.allowBackorder === false
          ? "https://schema.org/OutOfStock"
          : style.backorderMode === "pre_order"
            ? "https://schema.org/PreOrder"
            : "https://schema.org/MadeToOrder";

  const offer = compact({
    "@type": "Offer",
    url: pageUrl,
    priceCurrency: style.currency || "EUR",
    // Only when the viewer is entitled to see prices at all. This markup is rendered
    // into a page that is now public, so emitting the wholesale figure here would
    // publish it to every crawler no matter what the visible page withholds — the
    // structured data being the leak while the page looked correct is exactly the
    // kind of thing nobody would notice.
    price: options.showPricing && style.basePrice > 0 ? style.basePrice.toFixed(2) : undefined,
    availability,
    // Wholesale: the buyer is a business, and the offer is only valid for
    // approved trade accounts. Saying so in the markup is more accurate than
    // implying a consumer-facing price.
    eligibleCustomerType: "https://schema.org/BusinessCustomer",
    seller: { "@id": organizationId(options.locale ?? "en") },
  });

  const additionalProperty = [
    style.season
      ? { "@type": "PropertyValue", name: "Season", value: style.season === "both" ? "Summer, Winter" : style.season }
      : null,
    copy.materials.length
      ? { "@type": "PropertyValue", name: "Materials", value: copy.materials.join(", ") }
      : null,
    style.lastNote ? { "@type": "PropertyValue", name: "Last", value: style.lastNote } : null,
  ].filter(Boolean);

  return compact({
    "@context": "https://schema.org",
    "@type": "Product",
    name: style.name,
    description: style.metaDescription?.trim() || generateProductDescription(source),
    sku: style.styleNumber,
    mpn: style.mpn,
    gtin: style.gtin,
    gtin13: style.barcode,
    category: style.category,
    material: copy.materials.join(", "),
    image: images,
    url: pageUrl,
    brand: { "@type": "Brand", name: style.brandName || settings.siteName },
    manufacturer: { "@id": organizationId(options.locale ?? "en") },
    weight: style.weightG ? { "@type": "QuantitativeValue", value: style.weightG, unitCode: "GRM" } : undefined,
    offers: offer,
    additionalProperty: additionalProperty.length ? additionalProperty : undefined,
    // Deliberately no aggregateRating / review — this app collects neither, and
    // Google's policy requires rating markup to reflect real user ratings.
  });
}

export interface CollectionItem {
  name: string;
  path: string;
  imageUrl?: string;
}

/**
 * CollectionPage wrapping an ItemList — the correct pairing for a category or
 * collection listing. A bare ItemList loses the "this page is a listing"
 * signal; a bare CollectionPage loses the members.
 */
export function buildCollectionSchema({
  name,
  description,
  path,
  items,
  locale = "en",
}: {
  name: string;
  description: string;
  path: string;
  items: CollectionItem[];
  locale?: Locale;
}): JsonLd {
  return compact({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url: absoluteUrl(path, locale),
    isPartOf: { "@id": websiteId(locale) },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: absoluteUrl(item.path, locale),
        ...(item.imageUrl ? { image: absoluteUrl(item.imageUrl, locale) } : {}),
      })),
    },
  });
}

/**
 * BlogPosting for a journal article. Not gated behind a settings switch (the
 * journal has no dedicated on/off flag the way Product/FAQ schema do) — same
 * treatment as `buildCollectionSchema`, which is always
 * emitted because there's nothing to fabricate here, only real post data.
 */
export function buildArticleSchema(post: JournalPost, settings: SeoSettings, locale: Locale = "en"): JsonLd {
  return compact({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.metaDescription?.trim() || post.excerpt,
    image: post.featuredImageUrl ? [absoluteUrl(post.featuredImageUrl, locale)] : undefined,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    author: { "@type": "Organization", name: post.authorName || settings.siteName },
    publisher: { "@id": organizationId(locale) },
    url: absoluteUrl(`/journal/${post.slug}`, locale),
    mainEntityOfPage: { "@type": "WebPage", "@id": absoluteUrl(`/journal/${post.slug}`, locale) },
    articleSection: post.category,
    keywords: post.tags.length ? post.tags.join(", ") : undefined,
  });
}

export function buildFaqSchema(items: { q: string; a: string }[], settings: SeoSettings): JsonLd | null {
  if (!settings.schemaFaq || items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

/**
 * The site-wide graph (Organization + WebSite), emitted once from the root
 * layout. Page-specific schemas are emitted by the pages themselves and
 * reference these by `@id`.
 */
export async function buildSiteSchemas(locale: Locale = "en"): Promise<JsonLd[]> {
  // Locale-aware: the Organization/LocalBusiness schema carries the postal address, and
  // the Greek site should publish the Heraklion address written in Greek — see
  // `seo_settings_locale`. Everything else in the graph is domain-level and shared.
  const [merged, overrides] = await Promise.all([getSeoSettingsForLocale(locale), getSeoLocaleOverrides()]);
  // The description falls back to the base (English) setting when a locale has no override
  // of its own — so hectorfootwear.gr described the business to Google in English. Without an
  // override, a non-English site uses its own homepage description instead.
  const settings =
    locale !== "en" && !overrides[locale]?.defaultDescription
      ? { ...merged, defaultDescription: (await getDictionary(locale)).seo.homeDescription }
      : merged;
  return [buildOrganizationSchema(settings, locale), buildWebsiteSchema(settings, locale)].filter(
    (schema): schema is JsonLd => schema !== null,
  );
}
