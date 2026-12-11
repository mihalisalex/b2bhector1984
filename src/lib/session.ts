import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getAccountById } from "@/lib/data/accounts";
import { getApplicationById } from "@/lib/data/applications";
import { AUDIENCES } from "@/lib/audience";
import type { Account, Application } from "@/lib/types";

export const SESSION_COOKIE = "hector_session";
export const APPLICATION_COOKIE = "hector_application";
const DAY = 60 * 60 * 24;

/**
 * How long a sign-in lasts, in seconds. A shop orders a few times a year, so after two weeks
 * every link sent to one met a password screen. The admin sees every customer, so it stays short.
 */
function sessionMaxAge(role: Account["role"]): number {
  return role === "buyer" ? 90 * DAY : 14 * DAY;
}

/**
 * Sessions are a random opaque token in a DB-backed `sessions` table, not the
 * account id itself — the old cookie was just `account.id` with no signature,
 * so setting a guessed/known id as the cookie value granted that account's
 * session outright. `createSession`/`destroySession` are called from Server
 * Actions (login/logout/activateAccount); `getSessionAccountId` is read on
 * every subsequent request and re-validates the token's expiry against the DB
 * each time (Server Components/Actions run in separate module "layers" in
 * Next.js, so nothing about session state can be cached in memory).
 */

/**
 * Shared cookie options for both session and application cookies. `secure` is on
 * everywhere except local dev, where there's no HTTPS to carry the cookie — without it a
 * network attacker can strip TLS and read the session token off a plain-HTTP request.
 */
function authCookieOptions(maxAge: number) {
  return {
    maxAge,
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
}

/** Single place that writes the signed-in cookie — used by login and by activateAccount. */
export async function setSessionCookie(token: string, role: Account["role"]): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, authCookieOptions(sessionMaxAge(role)));
}

export async function setApplicationCookie(applicationId: string, maxAge: number): Promise<void> {
  const store = await cookies();
  store.set(APPLICATION_COOKIE, applicationId, authCookieOptions(maxAge));
}

export async function createSession(accountId: string, role: Account["role"]): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + sessionMaxAge(role) * 1000).toISOString();
  const { error } = await supabaseAdmin.from("sessions").insert({ token, account_id: accountId, expires_at: expiresAt });
  if (error) throw new Error(`sessions: ${error.message}`);
  return token;
}

export async function destroySession(token: string): Promise<void> {
  const { error } = await supabaseAdmin.from("sessions").delete().eq("token", token);
  if (error) throw new Error(`sessions: ${error.message}`);
}

/**
 * Revokes every session for an account. Called on password change/reset: a password is
 * usually rotated *because* it may be compromised, so leaving already-issued sessions
 * alive would let an attacker keep their foothold for the rest of the cookie lifetime.
 */
export async function destroyAllSessionsForAccount(accountId: string): Promise<void> {
  const { error } = await supabaseAdmin.from("sessions").delete().eq("account_id", accountId);
  if (error) throw new Error(`sessions: ${error.message}`);
}

export async function getSessionAccountId(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const { data, error } = await supabaseAdmin
    .from("sessions")
    .select("account_id, expires_at")
    .eq("token", token)
    .limit(1);
  if (error) throw new Error(`sessions: ${error.message}`);
  const row = data?.[0];
  if (!row || new Date(row.expires_at) < new Date()) return null;
  return row.account_id;
}

/**
 * Memoised per request with React `cache()`. The layout, the page, headers and metadata all
 * ask "who is signed in?", and each call was a `sessions` lookup plus an accounts/sales_reps
 * join — several identical round trips per page view. The memo never outlives the request,
 * so a login or logout is still seen by the very next one.
 */
export const getCurrentAccount = cache(async (): Promise<Account | null> => {
  const id = await getSessionAccountId();
  if (!id) return null;
  return (await getAccountById(id)) ?? null;
});

/**
 * The signed-in account for a page that can render for logged-out visitors.
 *
 * On the cached public tree (`src/app/[lang]/public`, which passes `audience: "public"`) it is
 * always null WITHOUT reading cookies — that is what lets those pages be cached, and why a
 * cached page can never carry a buyer's prices. Anywhere else the audience is absent and this
 * is simply `getCurrentAccount()`, as before.
 */
export async function getAccountForAudience(audience?: string): Promise<Account | null> {
  return audience === AUDIENCES.public ? null : getCurrentAccount();
}

export async function getApplication(): Promise<Application | null> {
  const store = await cookies();
  const id = store.get(APPLICATION_COOKIE)?.value;
  if (!id) return null;
  return (await getApplicationById(id)) ?? null;
}
