import type { BoxTypeId, ProductStatus, Style } from "@/lib/types";

/** The admin's Greek names for a product's choices, in the order they are offered. */
export const PRODUCT_CATEGORIES: { value: Style["category"]; label: string }[] = [
  { value: "loafers", label: "Loafers" },
  { value: "formal", label: "Επίσημα" },
  { value: "boots", label: "Μπότες" },
  { value: "sneakers", label: "Sneakers" },
  { value: "sandals", label: "Σανδάλια" },
  { value: "wedding", label: "Γαμπριάτικα" },
  { value: "anatomic", label: "Ανατομικά" },
];

export const PRODUCT_SEASONS: { value: Style["season"]; label: string }[] = [
  { value: "summer", label: "Καλοκαιρινό" },
  { value: "winter", label: "Χειμερινό" },
  { value: "both", label: "Και οι δύο σεζόν" },
];

export const PRODUCT_STATUSES: { value: ProductStatus; label: string; note: string }[] = [
  { value: "active", label: "Ενεργό", note: "Φαίνεται στους πελάτες και παραγγέλνεται." },
  { value: "draft", label: "Πρόχειρο", note: "Το βλέπεις μόνο εσύ." },
  { value: "archived", label: "Αποσύρθηκε", note: "Δεν πουλιέται πια. Μένει στις παλιές παραγγελίες." },
];

/** A style comes in one of these two boxes, never both. */
export const PRODUCT_BOXES: { value: BoxTypeId; label: string }[] = [
  { value: "box8", label: "8 ζευγάρια (40–44)" },
  { value: "box10", label: "10 ζευγάρια (40–45)" },
];

export const categoryName = (value: string) => PRODUCT_CATEGORIES.find((c) => c.value === value)?.label ?? value;

/** Recommended retail when none is typed: what the catalogue uses, about 2.7 times the wholesale price. */
export const suggestedRetail = (wholesale: number) => Math.ceil(wholesale * 2.7);

/**
 * The product's name in another colour: "5109 Black - Leather boots" + Brown gives
 * "5109 Brown - Leather boots". When the old name doesn't say its colour, the new one goes after
 * the model code.
 */
export function nameInColour(name: string, oldColour: string, newColour: string): string {
  const colour = newColour.trim();
  if (!colour) return name;
  const pretty = colour.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  const old = oldColour.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (old && new RegExp(`\\b${old}\\b`, "i").test(name)) return name.replace(new RegExp(`\\b${old}\\b`, "i"), pretty);
  const [first, ...rest] = name.trim().split(/\s+/);
  return [first, pretty, ...rest].join(" ");
}

/** The next free code in a model's family: 5109-1 and 5109-2 exist, so 5109-3. */
export function nextStyleNumber(styleNumber: string, taken: string[]): string {
  const base = styleNumber.replace(/-\d+$/, "");
  const used = new Set(taken.map((t) => t.toUpperCase()));
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`.toUpperCase())) return `${base}-${n}`;
}

/** A sale runs to the end of this day in Greece. */
export function athensDay(iso?: string): string {
  return iso ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Athens" }).format(new Date(iso)) : "";
}

export function endOfAthensDay(day: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  // Greece is +03:00 in summer and +02:00 in winter: the right one lands on 23:59 of that day.
  for (const offset of ["+03:00", "+02:00"]) {
    const date = new Date(`${day}T23:59:59${offset}`);
    if (Number.isNaN(date.getTime())) return undefined;
    const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Athens", hour: "2-digit", hourCycle: "h23" }).format(date);
    if (hour === "23") return date.toISOString();
  }
  return undefined;
}
