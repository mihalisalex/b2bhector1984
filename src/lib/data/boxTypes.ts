import { t } from "@/i18n/format";
import type { Dictionary } from "@/i18n/dictionaries/en";
import type { BoxType, BoxTypeId, Style } from "@/lib/types";

/**
 * The pre-pack box formats. Wholesale is sold by the box, never by the single pair, and
 * each style is sold in exactly one of these.
 *
 * `label` is the name the (Greek) admin shows. Buyers get `boxLabel`, in their language.
 */
export const EU_SIZES = ["40", "41", "42", "43", "44", "45"];

export const BOX_TYPES: BoxType[] = [
  {
    id: "box8",
    label: "Κιβώτιο 8 ζευγαριών",
    totalPairs: 8,
    sizeBreakdown: { "40": 1, "41": 2, "42": 2, "43": 2, "44": 1 },
  },
  {
    id: "box10",
    label: "Κιβώτιο 10 ζευγαριών",
    totalPairs: 10,
    sizeBreakdown: { "40": 1, "41": 2, "42": 2, "43": 2, "44": 2, "45": 1 },
  },
  {
    id: "box12",
    label: "Κιβώτιο 12 ζευγαριών",
    totalPairs: 12,
    sizeBreakdown: { "40": 1, "41": 2, "42": 3, "43": 3, "44": 2, "45": 1 },
  },
];

export function getBoxType(id: BoxTypeId): BoxType {
  const box = BOX_TYPES.find((b) => b.id === id);
  if (!box) throw new Error(`Unknown box type: ${id}`);
  return box;
}

/** The box's name in the buyer's language. */
export function boxLabel(dict: Dictionary, box: BoxType): string {
  return t(dict.catalog.boxFilterOption, { pairs: box.totalPairs });
}

/** Not every style ships in all three box sizes — filter down to what this style actually offers. */
export function getAvailableBoxTypes(style: Style): BoxType[] {
  return BOX_TYPES.filter((b) => style.availableBoxTypes.includes(b.id));
}

export function getTotalPairs(boxQty: Partial<Record<BoxTypeId, number>>): number {
  return BOX_TYPES.reduce((sum, box) => sum + (boxQty[box.id] ?? 0) * box.totalPairs, 0);
}

export function getTotalBoxes(boxQty: Partial<Record<BoxTypeId, number>>): number {
  return BOX_TYPES.reduce((sum, box) => sum + (boxQty[box.id] ?? 0), 0);
}
