import "server-only";
import type { FormState } from "@/lib/actions";

/** What the admin sees when a save fails. Everything unexpected keeps the database's own words. */
export function friendlyDbError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("duplicate key value")) {
    if (message.includes("style_number")) return "Ο κωδικός χρησιμοποιείται ήδη σε άλλο προϊόν.";
    if (message.includes("slug")) return "Η διεύθυνση χρησιμοποιείται ήδη.";
  }
  return message;
}

/** Runs a save for a form: undefined when it worked, otherwise the error to show. */
export async function runOrError(fn: () => Promise<void>): Promise<FormState | undefined> {
  try {
    await fn();
    return undefined;
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
}
