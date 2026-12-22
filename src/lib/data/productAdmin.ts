import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getAllStylesForAdmin, getStyleById, searchStyleIds } from "@/lib/data/styles";
import { getAllBrands } from "@/lib/data/brands";
import { getAllSuppliers } from "@/lib/data/suppliers";
import { getCollectionIdsForStyles, setStyleCollections } from "@/lib/data/collections";
import { getInventoryTotalsForStyles } from "@/lib/data/inventory";
import { listDocumentsForStyle } from "@/lib/data/styleDocuments";
import { getBoxType } from "@/lib/data/boxTypes";
import { toDbId } from "@/lib/data/dbIds";
import type { BoxTypeId, ProductStatus, Style } from "@/lib/types";

/**
 * Full detail load for the admin product editor — resolves every join the
 * lightweight public `Style` mapper leaves empty (brand name, collections,
 * customer-group prices, relations, documents, attributes). Not used by any
 * public-facing page, so the extra round-trips here don't cost the storefront
 * anything.
 */
export async function getStyleDetailForAdmin(styleId: string): Promise<Style | undefined> {
  const style = await getStyleById(styleId);
  if (!style) return undefined;

  const [brands, collectionIds, customerGroupPrices, relations, documents, attributes] = await Promise.all([
    getAllBrands(),
    getCollectionIdsForStyles([styleId]),
    getCustomerGroupPrices(styleId),
    getStyleRelations(styleId),
    listDocumentsForStyle(styleId),
    getStyleAttributes(styleId),
  ]);

  return {
    ...style,
    brandName: brands.find((b) => b.id === style.brandId)?.name ?? style.brandId,
    collectionIds: collectionIds[styleId] ?? [],
    customerGroupPrices,
    relations: relations.map((r) => ({ id: r.id, relatedStyleId: r.relatedStyleId, relationType: r.relationType as Style["relations"][number]["relationType"], sortOrder: r.sortOrder })),
    documents,
    attributes,
  };
}

export interface ProductRow extends Style {
  brandName: string;
  supplierName?: string;
  onHand: number;
  reserved: number;
  pairsSold: number;
  derivedStatus: ProductStatus | "out_of_stock";
  marginPct: number;
}

export interface ProductListParams {
  q?: string;
  status?: ProductStatus | "out_of_stock" | "all";
  category?: string;
  season?: "winter" | "summer" | "both";
  /** Products still needing work: no photo, or no Greek copy. */
  missing?: "photo" | "greek";
  brandId?: string;
  supplierId?: string;
  inventory?: "in_stock" | "low_stock" | "out_of_stock" | "all";
  sort?: "newest" | "oldest" | "best_selling" | "price_asc" | "price_desc" | "stock_asc" | "stock_desc" | "alphabetical";
  page?: number;
  pageSize?: number;
}

export interface ProductListResult {
  items: ProductRow[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Enriches every style with brand/supplier names, on-hand/reserved totals, and
 * lifetime pairs sold, then filters/sorts/paginates in application code. The
 * catalog is ~16 styles today, so this is correct and fast; the {params in,
 * {items,total} out} shape is what would carry over to real SQL-side
 * filtering/pagination if the catalog ever grows past what fits in memory.
 */
export async function listProductsForAdmin(params: ProductListParams): Promise<ProductListResult> {
  const [styles, brands, suppliers, { data: orderLines }] = await Promise.all([
    getAllStylesForAdmin(),
    getAllBrands(),
    getAllSuppliers(),
    supabaseAdmin
      .from("order_lines")
      // Cancelled orders never sold anything; keep them out of sales counts.
      .select("style_id, box_type_id, qty, orders!inner(status)")
      .neq("orders.status", "cancelled"),
  ]);

  const styleIds = styles.map((s) => s.id);
  const [inventoryTotals, realCollectionIds] = await Promise.all([
    getInventoryTotalsForStyles(styleIds),
    getCollectionIdsForStyles(styleIds),
  ]);

  const brandNameById = new Map(brands.map((b) => [b.id, b.name]));
  const supplierNameById = new Map(suppliers.map((s) => [s.id, s.name]));

  const pairsSoldByStyle = new Map<string, number>();
  for (const row of orderLines ?? []) {
    const pairs = row.qty * getBoxType(row.box_type_id).totalPairs;
    pairsSoldByStyle.set(row.style_id, (pairsSoldByStyle.get(row.style_id) ?? 0) + pairs);
  }

  let matchedIds: Set<string> | undefined;
  if (params.q?.trim()) {
    matchedIds = await searchStyleIds(params.q.trim());
    const lowerQ = params.q.trim().toLowerCase();
    for (const s of styles) {
      if (s.name.toLowerCase().includes(lowerQ) || s.styleNumber.toLowerCase().includes(lowerQ)) matchedIds.add(s.id);
    }
  }

  let rows: ProductRow[] = styles.map((s) => {
    const inv = inventoryTotals[s.id] ?? { onHand: 0, reserved: 0 };
    // Only when it truly can't be ordered: at zero stock a made-to-order style is still on sale.
    const derivedStatus: ProductStatus | "out_of_stock" = s.trackInventory && !s.allowBackorder && inv.onHand <= 0 ? "out_of_stock" : s.status;
    const effectivePrice = s.basePrice;
    const marginPct = effectivePrice > 0 ? Math.round(((effectivePrice - s.costPrice) / effectivePrice) * 1000) / 10 : 0;
    return {
      ...s,
      brandName: brandNameById.get(s.brandId) ?? s.brandId,
      supplierName: s.supplierId ? supplierNameById.get(s.supplierId) : undefined,
      collectionIds: realCollectionIds[s.id] ?? [],
      onHand: inv.onHand,
      reserved: inv.reserved,
      pairsSold: pairsSoldByStyle.get(s.id) ?? 0,
      derivedStatus,
      marginPct,
    };
  });

  if (matchedIds) rows = rows.filter((r) => matchedIds!.has(r.id));
  if (params.status && params.status !== "all") rows = rows.filter((r) => r.derivedStatus === params.status);
  if (params.category) rows = rows.filter((r) => r.category === params.category);
  if (params.season) rows = rows.filter((r) => r.season === params.season);
  if (params.missing === "photo") rows = rows.filter((r) => !r.primaryImageUrl);
  if (params.missing === "greek") rows = rows.filter((r) => !r.taglineEl?.trim() || !r.descriptionEl?.trim());
  if (params.brandId) rows = rows.filter((r) => r.brandId === params.brandId);
  if (params.supplierId) rows = rows.filter((r) => r.supplierId === params.supplierId);
  if (params.inventory && params.inventory !== "all") {
    rows = rows.filter((r) => {
      if (params.inventory === "out_of_stock") return r.onHand <= 0;
      if (params.inventory === "low_stock") return r.onHand > 0 && r.onHand <= r.lowStockThreshold;
      return r.onHand > r.lowStockThreshold;
    });
  }

  const sort = params.sort ?? "newest";
  rows.sort((a, b) => {
    switch (sort) {
      case "oldest":
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      case "best_selling":
        return b.pairsSold - a.pairsSold;
      case "price_asc":
        return a.basePrice - b.basePrice;
      case "price_desc":
        return b.basePrice - a.basePrice;
      case "stock_asc":
        return a.onHand - b.onHand;
      case "stock_desc":
        return b.onHand - a.onHand;
      case "alphabetical":
        return a.name.localeCompare(b.name, "el", { numeric: true });
      case "newest":
      default:
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
  });

  const total = rows.length;
  const pageSize = params.pageSize ?? 25;
  const page = Math.max(1, params.page ?? 1);
  const start = (page - 1) * pageSize;
  const items = rows.slice(start, start + pageSize);

  return { items, total, page, pageSize };
}

// ---------------------------------------------------------------------------
// General tab
// ---------------------------------------------------------------------------

export interface GeneralInput {
  name: string;
  styleNumber: string;
  tagline: string;
  description: string;
  productType: string;
  brandId: string;
  supplierId?: string;
  category: Style["category"];
  season: Style["season"];
  gender: Style["gender"];
  materials: string[];
  tags: string[];
  collectionIds: string[];
  /**
   * ISO timestamp. Drives the catalogue's default "Newest" order, so editing it is how an
   * admin decides which products lead the grid — a later date sorts earlier. Only ever
   * feeds sorting and the admin "Created" column; nothing financial, referential or
   * audit-related reads it. Omitted leaves the stored value untouched.
   */
  createdAt?: string;
}

export async function updateStyleGeneral(styleId: string, input: GeneralInput): Promise<void> {
  const { error } = await supabaseAdmin
    .from("styles")
    .update({
      name: input.name,
      style_number: input.styleNumber,
      tagline: input.tagline,
      description: input.description,
      product_type: input.productType,
      brand_id: input.brandId,
      supplier_id: input.supplierId ?? null,
      category: input.category,
      season: input.season,
      gender: input.gender,
      materials: input.materials,
      tags: input.tags,
      // Spread so an absent value doesn't overwrite the stored timestamp with null.
      ...(input.createdAt ? { created_at: input.createdAt } : {}),
    })
    .eq("id", styleId);
  if (error) throw new Error(`styles: ${error.message}`);
  await setStyleCollections(styleId, input.collectionIds);
}

// ---------------------------------------------------------------------------
// Pricing tab
// ---------------------------------------------------------------------------

export interface PricingInput {
  costPrice: number;
  basePrice: number;
  msrp: number;
  distributorPrice?: number;
  salePrice?: number;
  saleStartAt?: string;
  saleEndAt?: string;
  currency: string;
  taxClass: string;
  vatRate: number;
}

export async function updateStylePricing(styleId: string, input: PricingInput): Promise<void> {
  const { error } = await supabaseAdmin
    .from("styles")
    .update({
      cost_price: input.costPrice,
      base_price: input.basePrice,
      msrp: input.msrp,
      distributor_price: input.distributorPrice ?? null,
      sale_price: input.salePrice ?? null,
      sale_start_at: input.saleStartAt ?? null,
      sale_end_at: input.saleEndAt ?? null,
      currency: input.currency,
      tax_class: input.taxClass,
      vat_rate: input.vatRate,
    })
    .eq("id", styleId);
  if (error) throw new Error(`styles: ${error.message}`);
}

export async function getCustomerGroupPrices(styleId: string): Promise<{ id: string; groupName: string; price: number }[]> {
  const { data, error } = await supabaseAdmin.from("customer_group_prices").select("*").eq("style_id", styleId);
  if (error) {
    console.warn(`customer_group_prices query failed (has migration 0015 been run?): ${error.message}`);
    return [];
  }
  return (data ?? []).map((r) => ({ id: r.id, groupName: r.group_name, price: r.price }));
}

// ---------------------------------------------------------------------------
// SEO tab
// ---------------------------------------------------------------------------

export interface SeoInput {
  seoTitle?: string;
  metaDescription?: string;
  seoKeywords: string[];
  focusKeyword?: string;
  secondaryKeywords: string[];
  canonicalUrl?: string;
  robots: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImageUrl?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImageUrl?: string;
  twitterCard: string;
}

export async function updateStyleSeo(styleId: string, input: SeoInput): Promise<void> {
  const { error } = await supabaseAdmin
    .from("styles")
    .update({
      seo_title: input.seoTitle ?? null,
      meta_description: input.metaDescription ?? null,
      seo_keywords: input.seoKeywords,
      focus_keyword: input.focusKeyword ?? null,
      secondary_keywords: input.secondaryKeywords,
      canonical_url: input.canonicalUrl ?? null,
      robots: input.robots,
      og_title: input.ogTitle ?? null,
      og_description: input.ogDescription ?? null,
      og_image_url: input.ogImageUrl ?? null,
      twitter_title: input.twitterTitle ?? null,
      twitter_description: input.twitterDescription ?? null,
      twitter_image_url: input.twitterImageUrl ?? null,
      twitter_card: input.twitterCard,
    })
    .eq("id", styleId);
  if (error) throw new Error(`styles: ${error.message}`);
}

/**
 * Renames a product's URL slug.
 *
 * Returns the previous slug so the caller can record the change and install a
 * redirect. Fails loudly on a collision rather than silently suffixing, which
 * is how this codebase ended up with `hector-boat-loafer-copy-copy` in the
 * first place.
 */
export async function updateStyleSlug(styleId: string, slug: string): Promise<string> {
  const { data: current, error: readError } = await supabaseAdmin
    .from("styles")
    .select("slug")
    .eq("id", styleId)
    .single();
  if (readError) throw new Error(`styles: ${readError.message}`);

  const previous = (current as { slug: string }).slug;
  if (previous === slug) return previous;

  const { error } = await supabaseAdmin.from("styles").update({ slug }).eq("id", styleId);
  if (error) {
    // 23505 = unique_violation on styles.slug.
    if (error.code === "23505") throw new Error(`Η διεύθυνση «${slug}» χρησιμοποιείται ήδη σε άλλο προϊόν.`);
    throw new Error(`styles: ${error.message}`);
  }
  return previous;
}

// ---------------------------------------------------------------------------
// Visibility tab
// ---------------------------------------------------------------------------

/** One or two fields from the product list or the main editor, leaving everything else alone. */
export async function updateStyleQuickFields(
  styleId: string,
  fields: { status?: ProductStatus; season?: Style["season"]; newArrival?: boolean; weightG?: number | null },
): Promise<void> {
  const update: Record<string, unknown> = {};
  if (fields.status) update.status = fields.status;
  if (fields.season) update.season = fields.season;
  if (fields.weightG !== undefined) update.weight_g = fields.weightG;
  if (fields.newArrival !== undefined) update.new_arrival = fields.newArrival;
  const { error } = await supabaseAdmin.from("styles").update(update).eq("id", styleId);
  if (error) throw new Error(`styles: ${error.message}`);
}

/** The translated copy, written side by side with the English in the main editor. Blank Greek is stored as null so the English fallback applies. */
export async function updateStyleCopy(
  styleId: string,
  copy: { taglineEl: string; descriptionEl: string; materialsEl: string[]; featuresEl: string[]; features: string[]; lastNoteEl: string; lastNote: string },
): Promise<void> {
  const { error } = await supabaseAdmin
    .from("styles")
    .update({
      tagline_el: copy.taglineEl || null,
      description_el: copy.descriptionEl || null,
      materials_el: copy.materialsEl.length ? copy.materialsEl : null,
      features_el: copy.featuresEl.length ? copy.featuresEl : null,
      features: copy.features,
      last_note_el: copy.lastNoteEl || null,
      last_note: copy.lastNote,
    })
    .eq("id", styleId);
  if (error) throw new Error(`styles: ${error.message}`);
}

/** A product's own colour: every style is one colour, shown on its card and sibling links. */
export async function setStyleColour(styleId: string, localId: string | undefined, name: string, swatch: string): Promise<void> {
  // Stored in capitals like every other colour, so the catalogue's filter doesn't list one twice.
  const colour = name.trim().toUpperCase();
  if (localId) {
    const { error } = await supabaseAdmin.from("colorways").update({ name: colour, swatch_1: swatch }).eq("id", toDbId(styleId, localId));
    if (error) throw new Error(`colorways: ${error.message}`);
    return;
  }
  await addColorway(styleId, "c1", { name: colour, skuSuffix: "", swatch1: swatch });
}

// ---------------------------------------------------------------------------
// Attributes tab
// ---------------------------------------------------------------------------

export async function getStyleAttributes(styleId: string): Promise<{ id: string; key: string; value: string; sortOrder: number }[]> {
  const { data, error } = await supabaseAdmin.from("style_attributes").select("*").eq("style_id", styleId).order("sort_order");
  if (error) {
    console.warn(`style_attributes query failed (has migration 0013 been run?): ${error.message}`);
    return [];
  }
  return (data ?? []).map((r) => ({ id: r.id, key: r.key, value: r.value, sortOrder: r.sort_order }));
}

// ---------------------------------------------------------------------------
// Related products tab
// ---------------------------------------------------------------------------

export async function getStyleRelations(styleId: string): Promise<{ id: string; relatedStyleId: string; relationType: string; sortOrder: number }[]> {
  const { data, error } = await supabaseAdmin.from("style_relations").select("*").eq("style_id", styleId).order("sort_order");
  if (error) {
    console.warn(`style_relations query failed (has migration 0013 been run?): ${error.message}`);
    return [];
  }
  return (data ?? []).map((r) => ({ id: r.id, relatedStyleId: r.related_style_id, relationType: r.relation_type, sortOrder: r.sort_order }));
}

// ---------------------------------------------------------------------------
// Variants (colorway) CRUD
// ---------------------------------------------------------------------------

export interface ColorwayInput {
  name: string;
  skuSuffix: string;
  swatch1: string;
  swatch2?: string;
  sku?: string;
  barcode?: string;
  priceOverride?: number;
  costOverride?: number;
  salePriceOverride?: number;
  weightOz?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  status?: "active" | "draft" | "archived";
}

function colorwayFields(input: ColorwayInput) {
  return {
    name: input.name,
    sku_suffix: input.skuSuffix,
    swatch_1: input.swatch1,
    swatch_2: input.swatch2 ?? null,
    sku: input.sku ?? null,
    barcode: input.barcode ?? null,
    price_override: input.priceOverride ?? null,
    cost_override: input.costOverride ?? null,
    sale_price_override: input.salePriceOverride ?? null,
    weight_oz: input.weightOz ?? null,
    length_cm: input.lengthCm ?? null,
    width_cm: input.widthCm ?? null,
    height_cm: input.heightCm ?? null,
    status: input.status ?? "active",
  };
}

export async function addColorway(styleId: string, localId: string, input: ColorwayInput): Promise<void> {
  const { count } = await supabaseAdmin.from("colorways").select("id", { count: "exact", head: true }).eq("style_id", styleId);
  const { error } = await supabaseAdmin.from("colorways").insert({
    id: toDbId(styleId, localId),
    style_id: styleId,
    sort_order: count ?? 0,
    ...colorwayFields(input),
  });
  if (error) throw new Error(`colorways: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Create / archive / delete product
// ---------------------------------------------------------------------------

export interface CreateStyleInput {
  id: string;
  slug: string;
  styleNumber: string;
  name: string;
  category: Style["category"];
  season: Style["season"];
  gender: Style["gender"];
  availability: Style["availability"];
  basePrice: number;
  msrp: number;
  box: BoxTypeId;
}

export async function createStyle(input: CreateStyleInput): Promise<void> {
  const { error } = await supabaseAdmin.from("styles").insert({
    id: input.id,
    slug: input.slug,
    style_number: input.styleNumber,
    name: input.name,
    category: input.category,
    season: input.season,
    gender: input.gender,
    availability: input.availability,
    tagline: "",
    description: "",
    materials: [],
    base_price: input.basePrice,
    msrp: input.msrp,
    // The column's own default is all three boxes, which put three boxes on sale for every new shoe.
    available_box_types: [input.box],
    status: "draft",
  });
  if (error) throw new Error(`styles: ${error.message}`);
}

/** `slug`, or `slug-2`, `slug-3`… if another product already has it. */
export async function freeSlug(slug: string): Promise<string> {
  const { data, error } = await supabaseAdmin.from("styles").select("slug").like("slug", `${slug}%`);
  if (error) throw new Error(`styles: ${error.message}`);
  const taken = new Set((data ?? []).map((r) => r.slug as string));
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? slug : `${slug}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/**
 * An existing shoe in a new colour: a draft with the same prices, box, materials and weight.
 * Photos, address and every text are left behind: the texts name the old colour, and copying
 * them is how a black shoe once went live described as brown.
 */
export async function createColourOfStyle(
  sourceId: string,
  input: { id: string; slug: string; styleNumber: string; name: string; colour: string; swatch: string },
): Promise<void> {
  const { data: original, error: fetchError } = await supabaseAdmin.from("styles").select("*").eq("id", sourceId).single();
  if (fetchError || !original) throw new Error("Το αρχικό προϊόν δεν βρέθηκε.");

  const copy: Record<string, unknown> = { ...original };
  // Set by the database itself.
  for (const key of ["created_at", "search_vector"]) delete copy[key];
  for (const key of [
    "seo_title", "meta_description", "focus_keyword", "canonical_url", "og_title", "og_description", "og_image_url",
    "twitter_title", "twitter_description", "twitter_image_url", "structured_data", "barcode", "gtin", "upc", "mpn", "publish_at",
    "tagline_el", "description_el", "features_el", "last_note_el",
  ]) {
    copy[key] = null;
  }

  const { error } = await supabaseAdmin.from("styles").insert({
    ...copy,
    id: input.id,
    slug: input.slug,
    style_number: input.styleNumber,
    name: input.name,
    tagline: "",
    description: "",
    features: [],
    last_note: "",
    seo_keywords: [],
    secondary_keywords: [],
    robots: "index,follow",
    status: "draft",
    featured: false,
    new_arrival: false,
  });
  if (error) throw new Error(`styles: ${error.message}`);
  await setStyleColour(input.id, undefined, input.colour, input.swatch);
}

/** Real hard delete — the DB itself blocks this (FK restrict) if the style has order history. */
export async function deleteStyle(styleId: string): Promise<{ error?: string }> {
  const { error } = await supabaseAdmin.from("styles").delete().eq("id", styleId);
  if (error) {
    if (error.message.includes("violates foreign key constraint")) {
      return { error: "Υπάρχει σε παραγγελίες, οπότε δεν διαγράφεται. Βάλε το σε «Αποσύρθηκε»." };
    }
    return { error: error.message };
  }
  return {};
}
