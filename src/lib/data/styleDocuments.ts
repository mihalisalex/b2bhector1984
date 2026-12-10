import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { DocumentKind, StyleDocument } from "@/lib/types";

const BUCKET = "style-documents";

interface StyleDocumentRow {
  id: string;
  style_id: string;
  kind: DocumentKind;
  storage_path: string;
  label: string;
  sort_order: number;
  created_at: string;
}

function mapDocument(row: StyleDocumentRow): StyleDocument {
  return {
    id: row.id,
    kind: row.kind,
    storagePath: row.storage_path,
    publicUrl: supabaseAdmin.storage.from(BUCKET).getPublicUrl(row.storage_path).data.publicUrl,
    label: row.label,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

export async function listDocumentsForStyle(styleId: string): Promise<StyleDocument[]> {
  const { data, error } = await supabaseAdmin.from("style_documents").select("*").eq("style_id", styleId).order("sort_order");
  if (error) {
    console.warn(`style_documents query failed (has migration 0013 been run?): ${error.message}`);
    return [];
  }
  return (data ?? []).map(mapDocument);
}
