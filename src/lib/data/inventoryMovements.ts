import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function logInventoryMovement(
  styleId: string,
  colorwayDbId: string,
  boxTypeId: string,
  warehouseId: string,
  qtyDelta: number,
  reason: string,
  actorAccountId: string | null,
): Promise<void> {
  const { error } = await supabaseAdmin.from("inventory_movements").insert({
    style_id: styleId,
    colorway_id: colorwayDbId,
    box_type_id: boxTypeId,
    warehouse_id: warehouseId,
    qty_delta: qtyDelta,
    reason,
    actor_account_id: actorAccountId,
  });
  if (error) console.error(`inventory_movements insert failed: ${error.message}`);
}
