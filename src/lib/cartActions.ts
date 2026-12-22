"use server";

import { getCurrentAccount } from "@/lib/session";
import { getCart, saveCart, type StoredCartLine } from "@/lib/data/cart";
import type { BoxTypeId } from "@/lib/types";

const BOX_TYPE_IDS: BoxTypeId[] = ["box8", "box10", "box12"];

/**
 * Never trust the client's cart shape. These lines arrive from localStorage, which is a
 * user-writable store, and they end up in a database row — so every field is checked and
 * anything malformed is dropped rather than stored. Nothing here is priced; checkout re-reads
 * prices and stock from the catalogue regardless of what a cart says.
 */
function sanitize(lines: unknown): StoredCartLine[] {
  if (!Array.isArray(lines)) return [];
  const clean: StoredCartLine[] = [];
  for (const raw of lines.slice(0, 200)) {
    if (!raw || typeof raw !== "object") continue;
    const line = raw as Record<string, unknown>;
    const styleId = typeof line.styleId === "string" ? line.styleId.slice(0, 100) : "";
    const colorwayId = typeof line.colorwayId === "string" ? line.colorwayId.slice(0, 100) : "";
    const boxTypeId = line.boxTypeId as BoxTypeId;
    const qty = Number(line.qty);
    if (!styleId || !colorwayId) continue;
    if (!BOX_TYPE_IDS.includes(boxTypeId)) continue;
    if (!Number.isInteger(qty) || qty <= 0 || qty > 999) continue;
    clean.push({ styleId, colorwayId, boxTypeId, qty });
  }
  return clean;
}

/**
 * The cart stored for this account, or null when it can't be read (signed out, database
 * trouble): the device then carries on with its own copy. The account comes from the session,
 * never a parameter, so one buyer can't read or write another's cart by passing an id.
 */
export async function loadCartAction(): Promise<StoredCartLine[] | null> {
  const account = await getCurrentAccount();
  if (!account) return null;
  try {
    return await getCart(account.id);
  } catch (err) {
    console.error("loadCartAction failed, keeping the local cart:", err);
    return null;
  }
}

/** Stores the device's cart after a change. False when it wasn't stored: it is still in localStorage. */
export async function persistCartAction(lines: unknown): Promise<boolean> {
  const account = await getCurrentAccount();
  if (!account) return false;
  try {
    await saveCart(account.id, sanitize(lines));
    return true;
  } catch (err) {
    console.error("persistCartAction failed; the cart is still in localStorage:", err);
    return false;
  }
}
