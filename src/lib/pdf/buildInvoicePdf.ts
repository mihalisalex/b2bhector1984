import "server-only";
import { renderToBuffer } from "@react-pdf/renderer";
import sharp from "sharp";
import { boxLabel, getBoxType } from "@/lib/data/boxTypes";
import { getStyleImageUrl } from "@/lib/data/styleLabels";
import { SITE_URL } from "@/lib/siteUrl";
import { summarizeOrder } from "@/lib/pricing";
import { InvoiceDocument, type InvoiceLineView } from "@/lib/pdf/InvoiceDocument";
import { getDictionary } from "@/i18n/getDictionary";
import { getSeoSettingsForLocale } from "@/lib/data/seoSettings";
import { resolveTaxIdentity } from "@/lib/tax";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/config";
import type { OrderLine, Style } from "@/lib/types";

export interface BuildInvoicePdfInput {
  order: {
    id: string;
    placedAt: string;
    status: string;
    terms: string;
    trackingNumber?: string;
    carrier?: string;
  };
  businessName: string;
  contactName: string;
  shipTo?: { label: string; line1: string; line2?: string; city: string; state: string; zip: string };
  lines: OrderLine[];
  /** The buyer's language (accounts.locale). Threaded in rather than read from the request:
   * the order-confirmation caller renders inside `after()`, where no request remains. */
  locale?: Locale;
  /** styleId -> Style, for every style referenced in `lines`. A line whose style can't be
   * resolved (deleted/archived since the order was placed) still renders — just with its
   * raw id as the name and no photo, same fallback the on-demand invoice route always used. */
  styleById: Map<string, Style | undefined>;
  /** True when the buyer is based outside Greece and was invoiced without Greek VAT —
   * prints an explicit "VAT 0%" line so the zero reads as deliberate, not forgotten. */
  vatExemptAbroad?: boolean;
}

/**
 * `getStyleImageUrl` returns either an absolute Supabase Storage URL (a real uploaded
 * photo) or a site-relative path to the local category placeholder
 * (`/images/products/loafers.jpg`) — meaningful in a browser, not to a plain `fetch()`,
 * which needs an absolute URL regardless of which case it is.
 */
/**
 * The thumbnail is drawn at 34x34 points. Inlining the full-resolution product photograph
 * for it (300-400 KB each) made a 12-line document 4.2 MB and a 31-line one 11.5 MB, so
 * each photo is downloaded once and shrunk to 200px here with sharp.
 *
 * It used to ask Supabase's transformer for the small version, but that returns 403
 * FeatureNotEnabled on the free plan (2026-11-27), which silently left every invoice with
 * the monogram fallback. Resizing locally depends on no plan.
 *
 * Anything that is not an absolute URL (the local category placeholders in /public) is
 * resolved against SITE_URL, since `fetch` needs an absolute URL.
 */
const THUMB_WIDTH = 200;

function absoluteImageUrl(style: Style): string {
  const url = getStyleImageUrl(style);
  return url.startsWith("http") ? url : `${SITE_URL}${url}`;
}

/**
 * Downloads one product photo and inlines it as a `data:` URI, so react-pdf's `<Image>`
 * never does its own network fetch mid-render.
 *
 * This isn't an optimization: letting `<Image src="https://...">` fetch remotely during
 * `renderToBuffer` caused a real production bug (rows rendered twice, the summary over the
 * footer, 24 mostly-blank pages for a 9-line order), because react-pdf 4.5.1's
 * measure-then-paint cycle doesn't reliably converge once the page wraps. Pre-fetching keeps
 * every image byte available before layout starts.
 *
 * Converting to JPEG also covers webp/gif uploads, which react-pdf can't decode and which
 * would otherwise fail the entire render. Returns `undefined` on any failure so the caller
 * falls back to the monogram square built into InvoiceDocument.
 */
async function fetchImageDataUri(url: string): Promise<string | undefined> {
  try {
    const res = await fetch(url);
    if (!res.ok) return undefined;
    const jpeg = await sharp(Buffer.from(await res.arrayBuffer()))
      .rotate()
      .resize({ width: THUMB_WIDTH, height: THUMB_WIDTH, fit: "contain", background: "#ffffff", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 75, mozjpeg: true })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch (err) {
    console.error(`[invoice] Failed to fetch product photo ${url}:`, err);
    return undefined;
  }
}

/**
 * Shared by the on-demand `/api/orders/[id]/invoice` download and the PDF attached to the
 * order-confirmation email — same document, two trigger points. Renders real product
 * photography per line, embedded as inline data (see fetchImageDataUri above) rather than
 * left as a live URL for react-pdf to fetch itself.
 */
export async function buildInvoicePdf(input: BuildInvoicePdfInput): Promise<Buffer> {
  const dict = await getDictionary(input.locale ?? DEFAULT_LOCALE);

  // One fetch per unique style, not per line — an order commonly has several lines
  // (colorways/box sizes) against the same style, and they all show the same photo.
  const uniqueStyles = new Map<string, Style>();
  for (const line of input.lines) {
    const style = input.styleById.get(line.styleId);
    if (style && !uniqueStyles.has(style.id)) uniqueStyles.set(style.id, style);
  }
  const resolvedEntries = await Promise.all(
    Array.from(uniqueStyles.values()).map(
      async (style) => [style.id, await fetchImageDataUri(absoluteImageUrl(style))] as const,
    ),
  );
  const imageDataByStyleId = new Map(resolvedEntries);

  const lineViews: InvoiceLineView[] = input.lines.map((line) => {
    const style = input.styleById.get(line.styleId);
    const colorway = style?.colorways.find((c) => c.id === line.colorwayId);
    const box = getBoxType(line.boxTypeId);
    return {
      styleName: style?.name ?? line.styleId,
      colorwayName: colorway?.name ?? line.colorwayId,
      boxLabel: boxLabel(dict, box),
      qty: line.qty,
      unitPrice: line.unitPrice,
      lineTotal: line.qty * box.totalPairs * line.unitPrice,
      fulfillment: line.fulfillment,
      productionEta: line.productionEta,
      imageUrl: style ? imageDataByStyleId.get(style.id) : undefined,
    };
  });

  const { total, vatTotal, grandTotal, totalBoxes, totalPairs } = summarizeOrder({ lines: input.lines });

  // ΑΦΜ/ΔΟΥ from seo_settings. Omitted entirely when unset rather than printed as a
  // placeholder — an invoice showing «TODO» where the tax number belongs is worse than one
  // that simply does not carry it yet.
  // Locale-aware: the address block on a Greek proforma should be the Heraklion address
  // written in Greek (`seo_settings_locale`), not the English one. The buyer's locale is
  // already threaded in for the dictionary and number formatting just below.
  const settings = await getSeoSettingsForLocale(input.locale ?? DEFAULT_LOCALE);
  const taxIdentity = resolveTaxIdentity({ afm: settings.taxAfm, doy: settings.taxDoy, euVatId: settings.taxEuVatId });

  return renderToBuffer(
    InvoiceDocument({
      order: input.order,
      businessName: input.businessName,
      contactName: input.contactName,
      shipTo: input.shipTo,
      lines: lineViews,
      totalBoxes,
      totalPairs,
      total,
      vatTotal,
      grandTotal,
      vatExemptAbroad: input.vatExemptAbroad && vatTotal === 0,
      // The buyer's language. `locale` is threaded in by the caller rather than read from
      // the request here, because one of the two call sites (the order-confirmation email)
      // renders inside `after()`, where no request remains.
      dict: dict.pdf,
      locale: input.locale ?? DEFAULT_LOCALE,
      tax: taxIdentity.incomplete ? undefined : { afm: taxIdentity.afm, doy: taxIdentity.doy },
    }),
  );
}
