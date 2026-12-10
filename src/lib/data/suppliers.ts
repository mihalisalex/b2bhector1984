import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Supplier } from "@/lib/types";

interface SupplierRow {
  id: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  lead_time_days: number | null;
}

function mapSupplier(row: SupplierRow): Supplier {
  return {
    id: row.id,
    name: row.name,
    contactName: row.contact_name ?? undefined,
    email: row.email ?? undefined,
    phone: row.phone ?? undefined,
    leadTimeDays: row.lead_time_days ?? undefined,
  };
}

export async function getAllSuppliers(): Promise<Supplier[]> {
  const { data, error } = await supabaseAdmin.from("suppliers").select("*").order("name");
  if (error) {
    console.warn(`suppliers query failed (has migration 0013 been run?): ${error.message}`);
    return [];
  }
  return (data ?? []).map(mapSupplier);
}
