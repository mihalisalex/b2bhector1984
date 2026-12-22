import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { BoxTypeId, SavedAssortment, SavedAssortmentLine } from "@/lib/types";

export async function getAssortmentsForAccount(accountId: string): Promise<SavedAssortment[]> {
  const { data: assortmentRows, error } = await supabaseAdmin
    .from("saved_assortments")
    .select("*")
    .eq("account_id", accountId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`saved_assortments: ${error.message}`);
  if (!assortmentRows || assortmentRows.length === 0) return [];

  const assortmentIds = assortmentRows.map((a) => a.id);
  const { data: lineRows, error: lineError } = await supabaseAdmin
    .from("saved_assortment_styles")
    .select("assortment_id, style_id, colorway_id, box_type_id, qty")
    .in("assortment_id", assortmentIds);
  if (lineError) throw new Error(`saved_assortment_styles: ${lineError.message}`);

  const linesByAssortment = new Map<string, SavedAssortmentLine[]>();
  for (const row of lineRows ?? []) {
    if (!linesByAssortment.has(row.assortment_id)) linesByAssortment.set(row.assortment_id, []);
    linesByAssortment.get(row.assortment_id)!.push({
      styleId: row.style_id,
      colorwayId: row.colorway_id ?? undefined,
      boxTypeId: (row.box_type_id as BoxTypeId | null) ?? undefined,
      qty: row.qty ?? 1,
    });
  }

  return assortmentRows.map((a) => {
    const lines = linesByAssortment.get(a.id) ?? [];
    return {
      id: a.id,
      name: a.name,
      createdAt: a.created_at,
      lines,
      styleIds: Array.from(new Set(lines.map((l) => l.styleId))),
    };
  });
}

export async function createSavedAssortment(accountId: string, name: string, lines: SavedAssortmentLine[]): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("saved_assortments")
    .insert({ account_id: accountId, name })
    .select("id")
    .limit(1);
  if (error) throw new Error(`saved_assortments: ${error.message}`);
  const assortmentId = data?.[0]?.id;
  if (!assortmentId || lines.length === 0) return;

  const { error: linkError } = await supabaseAdmin
    .from("saved_assortment_styles")
    .insert(lines.map((l) => ({ assortment_id: assortmentId, style_id: l.styleId, colorway_id: l.colorwayId ?? null, box_type_id: l.boxTypeId ?? null, qty: l.qty })));
  if (linkError) throw new Error(`saved_assortment_styles: ${linkError.message}`);
}

/** `saved_assortment_styles` rows cascade-delete with the parent (see 0001_init.sql). */
export async function deleteSavedAssortment(accountId: string, assortmentId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from("saved_assortments")
    .delete()
    .eq("id", assortmentId)
    .eq("account_id", accountId);
  if (error) throw new Error(`saved_assortments: ${error.message}`);
}
