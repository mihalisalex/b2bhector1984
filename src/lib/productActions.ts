"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/adminGuard";
import { redirect } from "next/navigation";
import { invalidateCatalog } from "@/lib/cacheInvalidation";
import { logAudit } from "@/lib/data/auditLog";
import { sanitizeProductDescription } from "@/lib/sanitizeHtml";
import { updateAvailableBoxTypes } from "@/lib/data/styles";
import { getStyleDetailForAdmin } from "@/lib/data/productAdmin";
import { hasPermission } from "@/lib/data/permissions";
import { updateStyleGeneral, updateStylePricing, updateStyleSeo, updateStyleQuickFields, updateStyleCopy, setStyleColour, createStyle, createColourOfStyle, freeSlug, deleteStyle, listProductsForAdmin, updateStyleSlug, type GeneralInput, type SeoInput } from "@/lib/data/productAdmin";
import { recordSlugChange } from "@/lib/data/seoRedirects";
import { revalidateSeoSurfaces } from "@/lib/seoRevalidate";
import { slugifyForSeo } from "@/lib/seoAutogen";
import { createStyleImageUploadTarget, finalizeStyleImageUpload, setPrimaryImage, deleteStyleImage } from "@/lib/data/styleImages";
import { setPermission, ADMIN_ROLES } from "@/lib/data/permissions";
import { getAccountById, updateAdminRole, countSuperAdmins } from "@/lib/data/accounts";
import { importProductRows, validateImportRows, type ImportRow, type ImportRowPreview, type ImportRowResult } from "@/lib/data/productImport";
import type { FormState } from "@/lib/actions";
import { athensDay, endOfAthensDay, PRODUCT_BOXES, suggestedRetail } from "@/lib/productLabels";
import { announceProduct } from "@/lib/indexNow";
import type { AdminRole, ProductPermissionKey, ProductStatus, Style } from "@/lib/types";

const BOX_IDS = PRODUCT_BOXES.map((b) => b.value);
const STATUSES: ProductStatus[] = ["active", "draft", "archived", "private"];
const isStatus = (value: string): value is ProductStatus => (STATUSES as string[]).includes(value);

/**
 * The single choke point for "a product changed" — called by all 26 mutations in this file,
 * which is why the cross-request catalog cache is dropped here rather than at each call site.
 * Any new mutation added to this file gets correct invalidation for free by calling this,
 * the same way it already gets correct path revalidation.
 */
function revalidateProduct(styleId: string) {
  revalidateProductList();
  revalidatePath(`/admin/products/${styleId}`);
}

/** Several products at once, or one that no longer exists. The public site drops its copy too. */
function revalidateProductList() {
  invalidateCatalog();
  revalidatePath("/admin/products");
  revalidatePath("/catalogue");
  revalidatePath("/quick-order");
  revalidatePath("/product/[slug]", "page");
}

/**
 * Every mutation in this file writes to columns/tables added by migrations
 * 0013-0017. Until an admin runs them in the Supabase SQL Editor, Postgres/
 * PostgREST reports a missing-column/table error — turned into one clear,
 * consistent message here instead of an uncaught 500, matching this app's
 * existing pattern of degrading gracefully pre-migration (see auditLog.ts,
 * styles.ts's fetchStyles fallbacks).
 */
function isMissingSchemaError(message: string): boolean {
  return message.includes("schema cache") || message.includes("does not exist") || message.includes("Could not find");
}

function friendlyDbError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (isMissingSchemaError(message)) {
    return "Δεν αποθηκεύτηκε: λείπει ενημέρωση της βάσης (migrations 0013-0017).";
  }
  if (message.includes("duplicate key value") && message.includes("style_number")) {
    return "Ο κωδικός χρησιμοποιείται ήδη σε άλλο προϊόν.";
  }
  if (message.includes("duplicate key value") && message.includes("slug")) {
    return "Η διεύθυνση χρησιμοποιείται ήδη σε άλλο προϊόν.";
  }
  return message;
}

/** For FormState-returning actions: runs `fn`, converting any thrown error into a friendly FormState error. */
async function runOrError(fn: () => Promise<void>): Promise<FormState | undefined> {
  try {
    await fn();
    return undefined;
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
}

/** For void actions (no useActionState wiring) — best-effort, logs and swallows so a bad click can't crash the page. */
async function runBestEffort(label: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    console.error(`${label} failed: ${friendlyDbError(err)}`);
  }
}

// ---------------------------------------------------------------------------
// The main editor: one page, one Save
// ---------------------------------------------------------------------------

const lines = (raw: FormDataEntryValue | null) => String(raw ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
const commas = (raw: FormDataEntryValue | null) => String(raw ?? "").split(",").map((l) => l.trim()).filter(Boolean);

/**
 * Saves the main editor in one go. It reads the current product first and writes its advanced
 * fields (brand, cost, VAT, tags…) back unchanged, because the shared update functions replace
 * every column they own. Prices need the pricing permission, the rest the edit permission.
 */
export async function saveProductEssentialsAction(styleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requirePermission("products.edit");
  const style = await getStyleDetailForAdmin(styleId);
  if (!style) return { error: "Το προϊόν δεν βρέθηκε." };

  const name = String(formData.get("name") ?? "").trim();
  const styleNumber = String(formData.get("styleNumber") ?? "").trim();
  const colourName = String(formData.get("colourName") ?? "").trim();
  if (!name) return { error: "Συμπλήρωσε το όνομα του προϊόντος." };
  if (!styleNumber) return { error: "Συμπλήρωσε τον κωδικό." };
  if (!colourName) return { error: "Συμπλήρωσε το χρώμα." };

  const canPrice = await hasPermission(admin.adminRole, "products.pricing");
  const basePrice = Number(formData.get("basePrice"));
  // Blank keeps the current figure: Number("") is 0, which would erase the recommended retail.
  const msrpRaw = String(formData.get("msrp") ?? "").trim();
  const msrp = msrpRaw ? Number(msrpRaw) : style.msrp;
  const saleRaw = String(formData.get("salePrice") ?? "").trim();
  const salePrice = saleRaw ? Number(saleRaw) : undefined;
  const saleEndDay = String(formData.get("saleEndDay") ?? "");
  // An untouched date keeps its exact time; a new one runs to the end of that day in Greece.
  const saleEndAt = saleEndDay === athensDay(style.saleEndAt) ? style.saleEndAt : endOfAthensDay(saleEndDay);
  if (canPrice) {
    if (!Number.isFinite(basePrice) || basePrice <= 0) return { error: "Η χονδρική πρέπει να είναι πάνω από μηδέν." };
    if (salePrice !== undefined && !(salePrice > 0 && salePrice < basePrice)) {
      return { error: "Η τιμή έκπτωσης πρέπει να είναι πάνω από μηδέν και κάτω από τη χονδρική. Άφησέ την κενή αν δεν έχει έκπτωση." };
    }
    if (salePrice !== undefined && saleEndAt && style.saleStartAt && new Date(saleEndAt) <= new Date(style.saleStartAt)) {
      return { error: "Η λήξη της έκπτωσης πρέπει να είναι μετά την έναρξή της." };
    }
  }

  const box = BOX_IDS.find((id) => id === formData.get("box"));
  if (!box) return { error: "Διάλεξε κιβώτιο." };
  const chosen = String(formData.get("status") ?? style.status);
  const status: ProductStatus = formData.get("publish") ? "active" : isStatus(chosen) ? chosen : style.status;
  const weight = Math.round(Number(formData.get("weightG")));
  const createdDay = String(formData.get("createdDay") ?? "");
  const createdAt = /^\d{4}-\d{2}-\d{2}$/.test(createdDay) && createdDay !== style.createdAt.slice(0, 10) ? `${createdDay}T12:00:00Z` : undefined;

  const failure = await runOrError(async () => {
    await updateStyleGeneral(styleId, {
      name,
      styleNumber,
      tagline: String(formData.get("tagline") ?? "").trim(),
      description: sanitizeProductDescription(String(formData.get("description") ?? "")),
      productType: style.productType,
      brandId: style.brandId,
      supplierId: style.supplierId,
      category: String(formData.get("category") ?? style.category) as GeneralInput["category"],
      season: String(formData.get("season") ?? style.season) as GeneralInput["season"],
      gender: String(formData.get("gender") ?? style.gender) as GeneralInput["gender"],
      createdAt,
      materials: commas(formData.get("materials")),
      tags: style.tags,
      collectionIds: style.collectionIds,
    });
    await updateStyleCopy(styleId, {
      taglineEl: String(formData.get("taglineEl") ?? "").trim(),
      descriptionEl: sanitizeProductDescription(String(formData.get("descriptionEl") ?? "")),
      materialsEl: commas(formData.get("materialsEl")),
      featuresEl: lines(formData.get("featuresEl")),
      features: lines(formData.get("features")),
    });
    await setStyleColour(styleId, style.colorways[0]?.id, colourName, String(formData.get("colourSwatch") ?? "#121212"));
    await updateAvailableBoxTypes(styleId, [box]);
    await updateStyleQuickFields(styleId, {
      status,
      newArrival: formData.get("newArrival") === "on",
      weightG: weight > 0 && weight < 10000 ? weight : null,
    });
    if (canPrice) {
      await updateStylePricing(styleId, {
        costPrice: style.costPrice,
        basePrice,
        msrp: Number.isFinite(msrp) ? msrp : style.msrp,
        distributorPrice: style.distributorPrice,
        salePrice,
        saleStartAt: salePrice === undefined ? undefined : style.saleStartAt,
        saleEndAt: salePrice === undefined ? undefined : saleEndAt,
        currency: style.currency,
        taxClass: style.taxClass,
        vatRate: style.vatRate,
      });
    }
  });
  if (failure) return failure;
  await logAudit(admin.id, "product.updated", "style", styleId, "main editor");
  revalidateProduct(styleId);
  await announceProduct(styleId);
  return { success: "Αποθηκεύτηκε." };
}

/** One tap in the product list: status, season or the "New style" tick. */
export async function setProductQuickFieldAction(
  styleId: string,
  fields: { status?: ProductStatus; season?: Style["season"]; newArrival?: boolean },
): Promise<FormState> {
  const admin = await requirePermission("products.edit");
  if (fields.status && !isStatus(fields.status)) return { error: "Μη έγκυρη κατάσταση." };
  const failure = await runOrError(() => updateStyleQuickFields(styleId, fields));
  if (failure) return failure;
  await logAudit(admin.id, "product.updated", "style", styleId, `quick ${JSON.stringify(fields)}`);
  revalidateProduct(styleId);
  if (fields.status) await announceProduct(styleId);
  return { success: "Αποθηκεύτηκε." };
}

// ---------------------------------------------------------------------------
// SEO
// ---------------------------------------------------------------------------

export async function updateSeoAction(styleId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requirePermission("products.seo");
  const csv = (key: string) =>
    String(formData.get(key) ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

  const input: SeoInput = {
    seoTitle: String(formData.get("seoTitle") ?? "").trim() || undefined,
    metaDescription: String(formData.get("metaDescription") ?? "").trim() || undefined,
    seoKeywords: csv("seoKeywords"),
    focusKeyword: String(formData.get("focusKeyword") ?? "").trim() || undefined,
    secondaryKeywords: csv("secondaryKeywords"),
    canonicalUrl: String(formData.get("canonicalUrl") ?? "").trim() || undefined,
    robots: String(formData.get("robots") ?? "index,follow"),
    ogTitle: String(formData.get("ogTitle") ?? "").trim() || undefined,
    ogDescription: String(formData.get("ogDescription") ?? "").trim() || undefined,
    ogImageUrl: String(formData.get("ogImageUrl") ?? "").trim() || undefined,
    twitterTitle: String(formData.get("twitterTitle") ?? "").trim() || undefined,
    twitterDescription: String(formData.get("twitterDescription") ?? "").trim() || undefined,
    twitterImageUrl: String(formData.get("twitterImageUrl") ?? "").trim() || undefined,
    twitterCard: String(formData.get("twitterCard") ?? "summary_large_image"),
  };

  const failure = await runOrError(() => updateStyleSeo(styleId, input));
  if (failure) return failure;

  // The slug is saved on the same form but through a separate path, because a
  // rename has side effects (history + an automatic 301) that the plain field
  // write does not. Done after the SEO write so a slug collision can't discard
  // the rest of the admin's edits.
  const requestedSlug = slugifyForSeo(String(formData.get("slug") ?? ""));
  let slugNote = "";
  if (requestedSlug) {
    try {
      const previous = await updateStyleSlug(styleId, requestedSlug);
      if (previous !== requestedSlug) {
        await recordSlugChange(styleId, previous, requestedSlug);
        await logAudit(admin.id, "product.slug_changed", "style", styleId, `${previous} → ${requestedSlug}`);
        slugNote = ` Νέα διεύθυνση: /product/${requestedSlug}. Τα παλιά link συνεχίζουν να δουλεύουν.`;
        revalidateSeoSurfaces();
      }
    } catch (err) {
      return { error: friendlyDbError(err) };
    }
  }

  await logAudit(admin.id, "product.seo_changed", "style", styleId);
  revalidateProduct(styleId);
  await announceProduct(styleId);
  return { success: `Το SEO αποθηκεύτηκε.${slugNote}` };
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

export type UploadTarget = { bucket: string; path: string; token: string } | { error: string };
export interface UploadState { error?: string }

export async function createProductImageUploadUrlAction(styleId: string, fileName: string): Promise<UploadTarget> {
  await requirePermission("products.edit");
  try {
    return await createStyleImageUploadTarget(styleId, fileName);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Η φωτογραφία δεν ανέβηκε. Δοκίμασε ξανά." };
  }
}

export async function finalizeProductImageUploadAction(styleId: string, path: string): Promise<UploadState> {
  const admin = await requirePermission("products.edit");
  try {
    await finalizeStyleImageUpload(styleId, path);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Η φωτογραφία δεν ανέβηκε. Δοκίμασε ξανά." };
  }
  await logAudit(admin.id, "product.images_added", "style", styleId);
  revalidateProduct(styleId);
  await announceProduct(styleId);
  return {};
}

export async function setPrimaryProductImageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePermission("products.edit");
  const styleId = String(formData.get("styleId") ?? "");
  const imageId = String(formData.get("imageId") ?? "");
  if (!styleId || !imageId) return { error: "Η φωτογραφία δεν βρέθηκε." };
  const failure = await runOrError(() => setPrimaryImage(styleId, imageId));
  if (failure) return failure;
  revalidateProduct(styleId);
  return { success: "Η κύρια φωτογραφία άλλαξε." };
}

export async function deleteProductImageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requirePermission("products.edit");
  const styleId = String(formData.get("styleId") ?? "");
  const imageId = String(formData.get("imageId") ?? "");
  if (!imageId) return { error: "Η φωτογραφία δεν βρέθηκε." };
  const failure = await runOrError(() => deleteStyleImage(imageId));
  if (failure) return failure;
  await logAudit(admin.id, "product.updated", "style", styleId, "removed image");
  revalidateProduct(styleId);
  return { success: "Η φωτογραφία αφαιρέθηκε." };
}

// ---------------------------------------------------------------------------
// Create / archive / delete
// ---------------------------------------------------------------------------

/** A new shoe, or with `from`, an existing shoe in a new colour. Either way it starts as a draft. */
export async function createProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requirePermission("products.create");
  const text = (key: string) => String(formData.get(key) ?? "").trim();
  const name = text("name");
  const styleNumber = text("styleNumber");
  const colour = text("colourName");
  const swatch = text("colourSwatch") || "#121212";
  const from = text("from");
  if (!name || !styleNumber || !colour) return { error: "Συμπλήρωσε όνομα, κωδικό και χρώμα." };

  const id = `st-${crypto.randomUUID().slice(0, 8)}`;
  try {
    const slug = await freeSlug(slugifyForSeo(name) || slugifyForSeo(styleNumber) || id);
    if (from) {
      await createColourOfStyle(from, { id, slug, styleNumber, name, colour, swatch });
    } else {
      const basePrice = Number(formData.get("basePrice"));
      if (!Number.isFinite(basePrice) || basePrice <= 0) return { error: "Η χονδρική πρέπει να είναι πάνω από μηδέν." };
      const box = BOX_IDS.find((b) => b === text("box"));
      if (!box) return { error: "Διάλεξε κιβώτιο." };
      await createStyle({
        id,
        slug,
        styleNumber,
        name,
        category: (text("category") || "loafers") as Style["category"],
        season: (text("season") || "summer") as Style["season"],
        gender: "mens",
        availability: "available",
        basePrice,
        msrp: Number(formData.get("msrp")) || suggestedRetail(basePrice),
        box,
      });
      // A product with no colour never reaches the catalogue, so it gets one from the start.
      await setStyleColour(id, undefined, colour, swatch);
    }
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  await logAudit(admin.id, "product.created", "style", id, from ? `new colour of ${from}` : name);
  revalidatePath("/admin/products");
  redirect(`/admin/products/${id}?new=${from ? "colour" : "style"}`);
}

export async function deleteProductAction(styleId: string): Promise<FormState> {
  const admin = await requirePermission("products.delete");
  let result: { error?: string };
  try {
    result = await deleteStyle(styleId);
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  if (result.error) return { error: result.error };
  await logAudit(admin.id, "product.deleted", "style", styleId);
  revalidateProductList();
  return { success: "Το προϊόν διαγράφηκε." };
}

// ---------------------------------------------------------------------------
// Bulk actions
// ---------------------------------------------------------------------------

export async function bulkUpdateStatusAction(styleIds: string[], status: ProductStatus): Promise<FormState> {
  const admin = await requirePermission("products.bulk");
  try {
    for (const styleId of styleIds) {
      // Status only: going through updateStyleVisibility here cleared "New arrival" and
      // "Featured" on every selected product.
      await updateStyleQuickFields(styleId, { status });
      await logAudit(admin.id, "product.updated", "style", styleId, `bulk status -> ${status}`);
    }
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  revalidateProductList();
  return { success: `Ενημερώθηκαν ${styleIds.length} προϊόντα.` };
}

/**
 * `deleteStyle` returns a per-item `{ error }` (e.g. "has order history") rather than
 * throwing, so a bulk delete has to keep going and report a partial result instead of
 * aborting the whole batch on the first failure.
 */
export async function bulkDeleteAction(styleIds: string[]): Promise<FormState> {
  const admin = await requirePermission("products.bulk");
  let deleted = 0;
  let firstError: string | undefined;
  for (const styleId of styleIds) {
    try {
      const result = await deleteStyle(styleId);
      if (result.error) {
        firstError ??= result.error;
        continue;
      }
      await logAudit(admin.id, "product.deleted", "style", styleId);
      deleted++;
    } catch (err) {
      firstError ??= friendlyDbError(err);
    }
  }
  revalidateProductList();
  if (deleted === 0) return { error: firstError ?? "Δεν διαγράφηκε τίποτα." };
  if (firstError) return { error: `Διαγράφηκαν ${deleted} από ${styleIds.length}: ${firstError}` };
  return { success: `Διαγράφηκαν ${deleted} προϊόντα.` };
}

export async function bulkAdjustPriceAction(styleIds: string[], mode: "set" | "increase_pct" | "decrease_pct", value: number): Promise<FormState> {
  const admin = await requirePermission("products.bulk");
  if (!Number.isFinite(value) || value <= 0 || (mode === "decrease_pct" && value >= 100)) return { error: "Γράψε έναν αριθμό πάνω από μηδέν." };
  const rows = (await listProductsForAdmin({ pageSize: 100000 })).items.filter((r) => styleIds.includes(r.id));
  // This tool moves `basePrice` but carries each product's existing `salePrice` through
  // untouched, so a big enough decrease can leave a sale price at or above the new list
  // price. `getEffectiveBasePrice` makes that harmless — the sale simply stops applying,
  // and buyers pay the lower base — but it also means the discount disappears from the
  // storefront without anyone being told, so count them and say so.
  const deactivatedSales: string[] = [];
  try {
    for (const row of rows) {
      const nextPrice = mode === "set" ? value : mode === "increase_pct" ? row.basePrice * (1 + value / 100) : row.basePrice * (1 - value / 100);
      const basePrice = Math.max(0.01, Math.round(nextPrice * 100) / 100);
      if (row.salePrice != null && row.salePrice >= basePrice) deactivatedSales.push(row.styleNumber);
      await updateStylePricing(row.id, {
        costPrice: row.costPrice,
        basePrice,
        msrp: row.msrp,
        distributorPrice: row.distributorPrice,
        salePrice: row.salePrice,
        saleStartAt: row.saleStartAt,
        saleEndAt: row.saleEndAt,
        currency: row.currency,
        taxClass: row.taxClass,
        vatRate: row.vatRate,
      });
      await logAudit(admin.id, "product.price_changed", "style", row.id, `bulk ${mode} ${value}`);
    }
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  revalidateProductList();
  const note =
    deactivatedSales.length > 0
      ? ` Η έκπτωση δεν ισχύει πια στα ${deactivatedSales.join(", ")}: η τιμή έκπτωσης είναι πάνω από τη νέα χονδρική.`
      : "";
  return { success: `Άλλαξαν οι τιμές σε ${rows.length} προϊόντα.${note}` };
}

// ---------------------------------------------------------------------------
// Import / export
// ---------------------------------------------------------------------------

export async function validateImportRowsAction(rows: ImportRow[]): Promise<ImportRowPreview[]> {
  await requirePermission("products.import_export");
  return validateImportRows(rows);
}

export async function importProductRowsAction(rows: ImportRow[]): Promise<ImportRowResult[]> {
  const admin = await requirePermission("products.import_export");
  const results = await importProductRows(rows);
  const created = results.filter((r) => r.action === "created").length;
  const updated = results.filter((r) => r.action === "updated").length;
  await logAudit(admin.id, "product.created", "style", "bulk-import", `imported ${created} created, ${updated} updated, ${rows.length - created - updated} failed`);
  // Bulk import is the one product mutation that doesn't go through `revalidateProduct`
  // (there's no single styleId to key it on), so it has to drop the catalog cache itself.
  revalidateProductList();
  return results;
}

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

/**
 * Assigns a role to a staff account — the write that made the whole permission matrix real.
 *
 * `accounts.admin_role` had no writer anywhere in the app, so every admin fell through
 * `mapAccount`'s "an admin with no role is a super_admin" default and silently held every
 * permission. The matrix at /admin/permissions was decorative, and its own copy pointed at
 * an account screen that did not exist.
 *
 * Two guards, both about not being able to lock the business out of its own admin:
 *
 *  - **You cannot change your own role.** Demoting yourself out of `products.permissions`
 *    would take away the screen you would need to undo it, on the very next request. Same
 *    reasoning as the self-revoke guard in `setPermissionAction` below.
 *  - **The last super_admin cannot be demoted.** With one left, there would be nobody able
 *    to grant the role back, and `super_admin` is the one role whose permissions cannot be
 *    revoked in the matrix.
 *
 * Both return silently rather than throwing: the control is a select that submits on change,
 * and the page re-renders showing the unchanged value, which is the honest result.
 */
export async function setAdminRoleAction(accountId: string, formData: FormData) {
  const admin = await requirePermission("products.permissions");
  const role = String(formData.get("adminRole") ?? "") as AdminRole;
  if (!ADMIN_ROLES.includes(role)) return;

  if (accountId === admin.id) return;

  const target = await getAccountById(accountId);
  if (!target || target.role !== "admin") return;

  // Only a super_admin may hand out or take away super_admin. `products.permissions` can be
  // granted to other roles, and without this an `admin` holding it could promote a second
  // account they control to the one role whose permissions can't be revoked in the matrix.
  // A missing adminRole counts as super_admin, matching `hasPermission`.
  const actorIsSuperAdmin = !admin.adminRole || admin.adminRole === "super_admin";
  const touchesSuperAdmin = role === "super_admin" || (target.adminRole ?? "super_admin") === "super_admin";
  if (touchesSuperAdmin && !actorIsSuperAdmin) return;

  if (target.adminRole === "super_admin" && role !== "super_admin" && (await countSuperAdmins()) <= 1) return;

  await runBestEffort("setAdminRoleAction", () => updateAdminRole(accountId, role));
  await logAudit(admin.id, "permissions.role_assigned", "account", accountId, `${target.adminRole ?? "super_admin"} -> ${role}`);
  revalidatePath("/admin/permissions");
}

export async function setPermissionAction(role: AdminRole, permissionKey: ProductPermissionKey, formData: FormData) {
  const admin = await requirePermission("products.permissions");
  const allowed = formData.get("allowed") === "true";
  // Refuse to let a non-super_admin revoke products.permissions from their
  // own role — that would lock out every account in that role, including
  // themselves, on their very next admin action.
  if (!allowed && permissionKey === "products.permissions" && role === admin.adminRole) return;
  await runBestEffort("setPermissionAction", () => setPermission(role, permissionKey, allowed));
  await logAudit(admin.id, "permissions.updated", "role", role, `${permissionKey} -> ${allowed}`);
  revalidatePath("/admin/permissions");
}
