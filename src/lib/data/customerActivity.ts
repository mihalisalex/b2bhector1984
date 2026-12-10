import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getUnitPrice } from "@/lib/pricing";
import { BOX_TYPES } from "@/lib/data/boxTypes";
import type { Account, Style } from "@/lib/types";

export interface AdminCartLine {
  accountId: string;
  styleId: string;
  colorwayId: string;
  boxTypeId: string;
  qty: number;
  updatedAt: string;
}

/** Saved carts: one account's, or everyone's. */
export async function listCartLines(accountId?: string): Promise<AdminCartLine[]> {
  let query = supabaseAdmin.from("cart_lines").select("*").order("updated_at", { ascending: false });
  if (accountId) query = query.eq("account_id", accountId);
  const { data, error } = await query;
  if (error) throw new Error(`cart_lines: ${error.message}`);
  return (data ?? []).map((r) => ({
    accountId: r.account_id,
    styleId: r.style_id,
    colorwayId: r.colorway_id,
    boxTypeId: r.box_type_id,
    qty: r.qty,
    updatedAt: r.updated_at,
  }));
}

export interface CartSummaryLine extends AdminCartLine {
  style: Style;
  pairs: number;
  total: number;
}

/** A cart priced the way this customer would be at checkout. Lines whose shoe is gone are dropped. */
export function priceCart(lines: AdminCartLine[], account: Account, styleById: Map<string, Style>): CartSummaryLine[] {
  return lines.flatMap((line) => {
    const style = styleById.get(line.styleId);
    const box = BOX_TYPES.find((b) => b.id === line.boxTypeId);
    if (!style || !box) return [];
    const pairs = line.qty * box.totalPairs;
    return [{ ...line, style, pairs, total: pairs * getUnitPrice(style, account.creditTerms, account.priceMultiplier) }];
  });
}

/** accountId -> when they last opened a shoe's page. */
export async function getLastViews(): Promise<Map<string, string>> {
  const { data, error } = await supabaseAdmin.rpc("admin_last_views");
  if (error) throw new Error(`admin_last_views: ${error.message}`);
  return new Map(((data ?? []) as { account_id: string; last_viewed: string }[]).map((r) => [r.account_id, r.last_viewed]));
}

export interface StyleViewCount {
  styleId: string;
  shopViews: number;
  visitorViews: number;
}

export async function getStyleViewCounts(days: number): Promise<StyleViewCount[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error } = await supabaseAdmin.rpc("admin_style_view_counts", { p_since: since });
  if (error) throw new Error(`admin_style_view_counts: ${error.message}`);
  return ((data ?? []) as { style_id: string; shop_views: number; visitor_views: number }[]).map((r) => ({
    styleId: r.style_id,
    shopViews: Number(r.shop_views),
    visitorViews: Number(r.visitor_views),
  }));
}

/** What one customer looked at, most recent first. */
export async function getViewsForAccount(accountId: string): Promise<{ styleId: string; times: number; lastViewed: string }[]> {
  const { data, error } = await supabaseAdmin
    .from("style_views")
    .select("style_id, viewed_at")
    .eq("account_id", accountId)
    .order("viewed_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(`style_views: ${error.message}`);
  const byStyle = new Map<string, { styleId: string; times: number; lastViewed: string }>();
  for (const row of data ?? []) {
    const seen = byStyle.get(row.style_id);
    if (seen) seen.times += 1;
    else byStyle.set(row.style_id, { styleId: row.style_id, times: 1, lastViewed: row.viewed_at });
  }
  return [...byStyle.values()];
}

/**
 * The owner's private notes. Read and written here on their own, never through `Account`,
 * so they can't travel with the account object into a page the customer sees.
 */
export async function getAdminNotes(accountId: string): Promise<string> {
  const { data, error } = await supabaseAdmin.from("accounts").select("admin_notes").eq("id", accountId).limit(1);
  if (error) throw new Error(`accounts: ${error.message}`);
  return data?.[0]?.admin_notes ?? "";
}

export async function setAdminNotes(accountId: string, notes: string): Promise<void> {
  const { error } = await supabaseAdmin.from("accounts").update({ admin_notes: notes || null }).eq("id", accountId);
  if (error) throw new Error(`accounts: ${error.message}`);
}
