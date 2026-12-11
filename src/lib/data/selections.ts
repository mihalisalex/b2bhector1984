import "server-only";
import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/server";
import { urlForLocale } from "@/i18n/domains";
import { resolveLocale } from "@/lib/localeHeuristic";
import type { Account } from "@/lib/types";

/** A page of shoes the owner picked for one customer, at /selection/<id>. */
export interface Selection {
  /** Also the secret in the link, so it is random and unguessable. */
  id: string;
  accountId: string;
  note: string;
  styleIds: string[];
  lastOpenedAt?: string;
  createdAt: string;
}

interface SelectionRow {
  id: string;
  account_id: string;
  note: string;
  style_ids: string[];
  last_opened_at: string | null;
  created_at: string;
}

function mapSelection(row: SelectionRow): Selection {
  return {
    id: row.id,
    accountId: row.account_id,
    note: row.note,
    styleIds: row.style_ids,
    lastOpenedAt: row.last_opened_at ?? undefined,
    createdAt: row.created_at,
  };
}

/** The link to send, on the site in the customer's own language. */
export function selectionUrl(id: string, account: Pick<Account, "locale" | "storeLocation">): string {
  return urlForLocale(resolveLocale(account.locale, account.storeLocation), `/selection/${id}`);
}

export async function getSelection(id: string): Promise<Selection | undefined> {
  const { data, error } = await supabaseAdmin.from("selections").select("*").eq("id", id).limit(1);
  if (error) throw new Error(`selections: ${error.message}`);
  return data?.[0] ? mapSelection(data[0] as SelectionRow) : undefined;
}

export async function listSelections(accountId: string): Promise<Selection[]> {
  const { data, error } = await supabaseAdmin
    .from("selections")
    .select("*")
    .eq("account_id", accountId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`selections: ${error.message}`);
  return ((data ?? []) as SelectionRow[]).map(mapSelection);
}

export async function createSelection(accountId: string, note: string, styleIds: string[]): Promise<string> {
  const id = randomBytes(16).toString("base64url");
  const { error } = await supabaseAdmin.from("selections").insert({ id, account_id: accountId, note, style_ids: styleIds });
  if (error) throw new Error(`selections: ${error.message}`);
  return id;
}

/** Keeps the link already sent. False if it isn't this customer's, or is gone. */
export async function updateSelection(id: string, accountId: string, note: string, styleIds: string[]): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("selections")
    .update({ note, style_ids: styleIds })
    .eq("id", id)
    .eq("account_id", accountId)
    .select("id");
  if (error) throw new Error(`selections: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function deleteSelection(id: string, accountId: string): Promise<void> {
  const { error } = await supabaseAdmin.from("selections").delete().eq("id", id).eq("account_id", accountId);
  if (error) throw new Error(`selections: ${error.message}`);
}

export async function markSelectionOpened(id: string): Promise<void> {
  const { error } = await supabaseAdmin.from("selections").update({ last_opened_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(`selections: ${error.message}`);
}
