import "server-only";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { AdminRole, ProductPermissionKey } from "@/lib/types";

export const ADMIN_ROLES: AdminRole[] = [
  "super_admin",
  "admin",
  "inventory_manager",
  "sales_manager",
  "marketing",
  "content_editor",
];

export const ADMIN_ROLE_LABEL: Record<AdminRole, string> = {
  super_admin: "Πλήρης διαχειριστής",
  admin: "Διαχειριστής",
  inventory_manager: "Αποθήκη",
  sales_manager: "Πωλήσεις",
  marketing: "Marketing",
  content_editor: "Κείμενα",
};

export const PRODUCT_PERMISSION_KEYS: ProductPermissionKey[] = [
  "products.view",
  "products.create",
  "products.edit",
  "products.delete",
  "products.pricing",
  "products.inventory",
  "products.seo",
  "products.bulk",
  "products.import_export",
  "products.permissions",
  "orders.manage",
  "accounts.manage",
  "content.manage",
];

export const PRODUCT_PERMISSION_LABEL: Record<ProductPermissionKey, string> = {
  "products.view": "Βλέπει προϊόντα",
  "products.create": "Φτιάχνει προϊόντα",
  "products.edit": "Αλλάζει προϊόντα",
  "products.delete": "Διαγράφει προϊόντα",
  "products.pricing": "Αλλάζει τιμές",
  "products.inventory": "Αλλάζει απόθεμα",
  "products.seo": "Αλλάζει SEO",
  "products.bulk": "Μαζικές αλλαγές",
  "products.import_export": "Εισαγωγή και εξαγωγή",
  "products.permissions": "Αλλάζει δικαιώματα",
  "orders.manage": "Παραγγελίες και προτιμολόγια",
  "accounts.manage": "Πελάτες, αιτήσεις, εκπρόσωποι",
  "content.manage": "Αρχική, σεζόν, άρθρα",
};

/** role -> permission_key -> allowed. Fails open to "super_admin can do everything,
 * nobody else can do anything" if migration 0015 hasn't run yet.
 *
 * Memoised per request: `hasPermission` reads the whole table, and the product editor
 * alone asks about every permission key in one render. */
export const getPermissionMatrix = cache(async (): Promise<Record<string, Partial<Record<ProductPermissionKey, boolean>>>> => {
  const { data, error } = await supabaseAdmin.from("role_permissions").select("*");
  if (error) {
    console.warn(`role_permissions query failed (has migration 0015 been run?): ${error.message}`);
    const fallback: Record<string, Partial<Record<ProductPermissionKey, boolean>>> = { super_admin: {} };
    for (const key of PRODUCT_PERMISSION_KEYS) fallback.super_admin[key] = true;
    return fallback;
  }
  const matrix: Record<string, Partial<Record<ProductPermissionKey, boolean>>> = {};
  for (const row of data ?? []) {
    matrix[row.role] = matrix[row.role] || {};
    matrix[row.role][row.permission_key as ProductPermissionKey] = row.allowed;
  }
  return matrix;
});

export async function setPermission(role: AdminRole, permissionKey: ProductPermissionKey, allowed: boolean): Promise<void> {
  const { error } = await supabaseAdmin
    .from("role_permissions")
    .upsert({ role, permission_key: permissionKey, allowed }, { onConflict: "role,permission_key" });
  if (error) throw new Error(`role_permissions: ${error.message}`);
}

/**
 * `super_admin` (and any account with no adminRole set — e.g. before migration
 * 0015 backfills it) is always allowed, so an existing admin can never be
 * accidentally locked out of their own dashboard.
 */
export async function hasPermission(adminRole: AdminRole | undefined, key: ProductPermissionKey): Promise<boolean> {
  if (!adminRole || adminRole === "super_admin") return true;
  const matrix = await getPermissionMatrix();
  return matrix[adminRole]?.[key] ?? false;
}
