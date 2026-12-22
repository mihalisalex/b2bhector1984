import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { BoxTypeId } from "@/lib/types";

export interface StoredCartLine {
  styleId: string;
  colorwayId: string;
  boxTypeId: BoxTypeId;
  qty: number;
}

interface CartLineRow {
  style_id: string;
  colorway_id: string;
  box_type_id: string;
  qty: number;
}

export async function getCart(accountId: string): Promise<StoredCartLine[]> {
  const { data, error } = await supabaseAdmin
    .from("cart_lines")
    .select("style_id, colorway_id, box_type_id, qty")
    .eq("account_id", accountId);
  if (error) throw new Error(`cart_lines: ${error.message}`);
  return ((data ?? []) as CartLineRow[]).map((row) => ({
    styleId: row.style_id,
    colorwayId: row.colorway_id,
    boxTypeId: row.box_type_id as BoxTypeId,
    qty: row.qty,
  }));
}

/**
 * Replaces the account's stored cart with exactly `lines`.
 *
 * New lines are written first and the ones no longer in the cart removed after, so another
 * device reading in between sees too much for a moment, never an empty cart.
 */
export async function saveCart(accountId: string, lines: StoredCartLine[]): Promise<void> {
  const updatedAt = new Date().toISOString();
  const rows = lines.map((line) => ({
    account_id: accountId,
    style_id: line.styleId,
    colorway_id: line.colorwayId,
    box_type_id: line.boxTypeId,
    qty: line.qty,
    updated_at: updatedAt,
  }));
  if (rows.length > 0) {
    const { error } = await supabaseAdmin
      .from("cart_lines")
      .upsert(rows, { onConflict: "account_id,style_id,colorway_id,box_type_id" });
    if (error) throw new Error(`cart_lines: ${error.message}`);
  }
  const { error } = await supabaseAdmin.from("cart_lines").delete().eq("account_id", accountId).neq("updated_at", updatedAt);
  if (error) throw new Error(`cart_lines: ${error.message}`);
}
