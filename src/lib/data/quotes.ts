import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { ProformaDraft, ResolvedProforma } from "@/lib/proformaDraft";
import type { Locale } from "@/i18n/config";
import type { CreditTerms, OrderLine } from "@/lib/types";

export type QuoteStatus = "open" | "ordered" | "declined";

export interface Quote {
  id: string;
  accountId?: string;
  businessName: string;
  contactName: string;
  email?: string;
  locale: Locale;
  terms: CreditTerms;
  draft: ProformaDraft;
  /** Priced as quoted. An order made from the quote keeps these prices. */
  lines: OrderLine[];
  emailedAt?: string;
  status: QuoteStatus;
  orderId?: string;
  createdAt: string;
}

interface QuoteRow {
  id: string;
  account_id: string | null;
  business_name: string;
  contact_name: string | null;
  email: string | null;
  locale: string;
  terms: CreditTerms;
  draft: ProformaDraft;
  lines: OrderLine[];
  emailed_at: string | null;
  status: QuoteStatus;
  order_id: string | null;
  created_at: string;
}

function mapQuote(row: QuoteRow): Quote {
  return {
    id: row.id,
    accountId: row.account_id ?? undefined,
    businessName: row.business_name,
    contactName: row.contact_name ?? "",
    email: row.email ?? undefined,
    locale: row.locale as Locale,
    terms: row.terms,
    draft: row.draft,
    lines: row.lines,
    emailedAt: row.emailed_at ?? undefined,
    status: row.status,
    orderId: row.order_id ?? undefined,
    createdAt: row.created_at,
  };
}

/** Identifies "the same proforma again": download then email of one quote must be one row. */
function draftKey(draft: ProformaDraft, accountId: string | undefined, resolved: ResolvedProforma): string {
  const { recipient, terms, locale, chargeVat, lines } = draft;
  // The recipient's email is left out: filling it in to send what was just downloaded is still the same quote.
  const who = { ...recipient, email: undefined };
  const prices = resolved.lines.map((l) => l.unitPrice);
  return createHash("sha256")
    .update(JSON.stringify({ accountId, who, terms, locale, chargeVat, lines, prices }))
    .digest("hex");
}

const SAME_QUOTE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Saves the quote and returns the reference to print on it. The same quote within a day keeps
 * its first reference, so the customer never holds two numbers for one offer.
 */
export async function saveQuote(input: {
  draft: ProformaDraft;
  resolved: ResolvedProforma;
  accountId?: string;
}): Promise<string> {
  const { draft, resolved, accountId } = input;
  const key = draftKey(draft, accountId, resolved);
  const { data: existing, error: findError } = await supabaseAdmin
    .from("quotes")
    .select("id")
    .eq("draft_key", key)
    .eq("status", "open")
    .gte("created_at", new Date(Date.now() - SAME_QUOTE_WINDOW_MS).toISOString())
    .limit(1);
  if (findError) throw new Error(`quotes: ${findError.message}`);

  const reference = existing?.[0]?.id as string | undefined;
  if (reference) {
    const { error } = await supabaseAdmin
      .from("quotes")
      .update({ draft, email: draft.recipient.email ?? null })
      .eq("id", reference);
    if (error) throw new Error(`quotes: ${error.message}`);
    return reference;
  }

  const { error } = await supabaseAdmin.from("quotes").insert({
    id: resolved.reference,
    account_id: accountId ?? null,
    business_name: draft.recipient.businessName,
    contact_name: draft.recipient.contactName || null,
    email: draft.recipient.email ?? null,
    locale: draft.locale,
    terms: draft.terms,
    draft,
    lines: resolved.lines,
    draft_key: key,
  });
  if (error) throw new Error(`quotes: ${error.message}`);
  return resolved.reference;
}

export async function markQuoteEmailed(id: string): Promise<void> {
  const { error } = await supabaseAdmin.from("quotes").update({ emailed_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(`quotes: ${error.message}`);
}

export async function listQuotes(filter: { accountId?: string; status?: QuoteStatus } = {}): Promise<Quote[]> {
  let query = supabaseAdmin.from("quotes").select("*").order("created_at", { ascending: false });
  if (filter.accountId) query = query.eq("account_id", filter.accountId);
  if (filter.status) query = query.eq("status", filter.status);
  const { data, error } = await query;
  if (error) throw new Error(`quotes: ${error.message}`);
  return ((data ?? []) as QuoteRow[]).map(mapQuote);
}

export async function getQuote(id: string): Promise<Quote | undefined> {
  const { data, error } = await supabaseAdmin.from("quotes").select("*").eq("id", id).limit(1);
  if (error) throw new Error(`quotes: ${error.message}`);
  return data?.[0] ? mapQuote(data[0] as QuoteRow) : undefined;
}

/** Moves a quote between statuses only if it is still in `from`. False = someone else got there first. */
export async function changeQuoteStatus(id: string, from: QuoteStatus, to: QuoteStatus): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("quotes")
    .update({ status: to })
    .eq("id", id)
    .eq("status", from)
    .select("id");
  if (error) throw new Error(`quotes: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function linkQuoteToOrder(id: string, accountId: string, orderId: string): Promise<void> {
  const { error } = await supabaseAdmin.from("quotes").update({ account_id: accountId, order_id: orderId }).eq("id", id);
  if (error) throw new Error(`quotes: ${error.message}`);
}
