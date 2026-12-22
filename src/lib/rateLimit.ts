import "server-only";
import { createHash } from "crypto";
import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Limits for the server actions anyone can call without signing in: login, password reset and
 * applications. Counted in the database (migration 0047), so every server shares one count.
 *
 * Fails **open**: if the client's address or the database can't be read, the request goes
 * through. Locking real buyers out of their own login is a worse failure than an extra attempt.
 */

/** Best-effort client IP: the left-most `x-forwarded-for` entry is the original client. */
async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip");
}

/** Hashed, so the table holds no readable address or email. */
const keyFor = (...parts: string[]) => createHash("sha256").update(parts.join("\n")).digest("hex");

/** Counts one attempt. Returns the seconds left to wait, 0 when it may go ahead. */
async function hit(key: string, limit: number, windowMinutes: number): Promise<number> {
  const { data, error } = await supabaseAdmin.rpc("hit_rate_limit", {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowMinutes * 60,
  });
  if (error) console.error("[rate-limit] not counted:", error.message);
  return error ? 0 : Number(data);
}

/** For forms that are rarely sent twice: `limit` per visitor address. Returns seconds to wait. */
export async function checkRateLimit(action: string, limit: number, windowMinutes: number): Promise<number> {
  const ip = await clientIp();
  return ip ? hit(keyFor(action, ip), limit, windowMinutes) : 0;
}

/**
 * Sign-in is counted three ways: the same address on the same account (a password being
 * guessed), one address over many accounts (a stolen list being tried), and one account from
 * many addresses. `succeeded` clears the first and takes this attempt back from the others; it
 * never empties those, or signing in to an account of one's own would restart the count.
 */
export async function checkLoginLimit(email: string): Promise<{ waitSeconds: number; succeeded: () => Promise<void> }> {
  const ip = (await clientIp()) ?? "unknown";
  const account = email.toLowerCase();
  const pair = keyFor("login", ip, account);
  const address = keyFor("login-ip", ip);
  const target = keyFor("login-account", account);

  const waits = await Promise.all([hit(pair, 10, 15), ip === "unknown" ? 0 : hit(address, 40, 15), hit(target, 100, 15)]);
  return {
    waitSeconds: Math.max(...waits),
    succeeded: async () => {
      await Promise.all([
        supabaseAdmin.from("rate_limits").delete().eq("key", pair),
        supabaseAdmin.rpc("refund_rate_limit", { p_key: address }),
        supabaseAdmin.rpc("refund_rate_limit", { p_key: target }),
      ]);
    },
  };
}
