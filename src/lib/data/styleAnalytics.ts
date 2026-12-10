import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Best-effort — never blocks page rendering if the insert fails or migration 0015 hasn't run. */
export async function recordStyleView(styleId: string, accountId: string | null): Promise<void> {
  const { error } = await supabaseAdmin.from("style_views").insert({ style_id: styleId, account_id: accountId });
  if (error) console.warn(`style_views insert failed: ${error.message}`);
}
