import type { BoxTypeId } from "@/lib/types";

export interface MergeableCartLine {
  styleId: string;
  colorwayId: string;
  boxTypeId: BoxTypeId;
  qty: number;
}

/** A cart line's natural identity — the same tuple as `cart_lines`' primary key. */
function lineKey(line: MergeableCartLine): string {
  return `${line.styleId}::${line.colorwayId}::${line.boxTypeId}`;
}

/**
 * Brings this device's cart and the account's stored cart together.
 *
 * `base` is the cart both sides last agreed on. A line this device hasn't touched since then
 * takes the stored value, including "gone", so a box removed on the phone, or a whole cart
 * already sent as an order, stays gone on the laptop. A line this device did change wins.
 *
 * Without a `base` (a device that has never synced) nothing says which side is newer, so it
 * keeps every line and the larger quantity rather than lose somebody's work.
 */
export function mergeCarts(base: MergeableCartLine[] | null, local: MergeableCartLine[], stored: MergeableCartLine[]): MergeableCartLine[] {
  const quantities = (lines: MergeableCartLine[]) => new Map(lines.map((line) => [lineKey(line), line.qty]));
  const inBase = base && quantities(base);
  const inLocal = quantities(local);
  const inStored = quantities(stored);

  const merged = new Map<string, MergeableCartLine>();
  for (const line of [...local, ...stored]) {
    const key = lineKey(line);
    if (merged.has(key)) continue;
    const here = inLocal.get(key) ?? 0;
    const there = inStored.get(key) ?? 0;
    const qty = !inBase ? Math.max(here, there) : here === (inBase.get(key) ?? 0) ? there : here;
    if (qty > 0) merged.set(key, { ...line, qty });
  }
  return [...merged.values()];
}

/** True when the two carts describe the same set of lines at the same quantities. */
export function cartsEqual(a: MergeableCartLine[], b: MergeableCartLine[]): boolean {
  if (a.length !== b.length) return false;
  const byKey = new Map(a.map((line) => [lineKey(line), line.qty]));
  return b.every((line) => byKey.get(lineKey(line)) === line.qty);
}
