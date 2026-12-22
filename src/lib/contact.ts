/**
 * The one place the company's public contact addresses are written.
 *
 * `info@hectorfootwear.gr` was hardcoded in eight files — the footer, the shop footer, the
 * contact page, two FAQ answers (English and Greek), an account-activation error, and both
 * PDF documents. Changing it meant finding all eight, and the acceptance criteria for the
 * domain split require no hardcoded domain strings anywhere.
 *
 * Deliberately NOT per-domain. The mailbox is the same one whichever site the buyer came
 * from, and giving hectorfootwear.com its own address would split the inbox for no reason
 * — the language of the *reply* is what varies, and that is driven by `accounts.locale`.
 *
 * No `server-only` import: this is referenced from client components (the footers) as well
 * as from server-rendered PDFs and email bodies.
 */

/** Public enquiries mailbox, shown to buyers. */
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "info@hectorfootwear.gr";

/** `mailto:` href for {@link SUPPORT_EMAIL}. */
export const SUPPORT_EMAIL_HREF = `mailto:${SUPPORT_EMAIL}`;

/**
 * The From: address on transactional mail. Must exactly match a sender on a domain verified
 * in Resend's dashboard (Domains → hectorfootwear.gr) or sending fails outright — which is
 * why this is separate from SUPPORT_EMAIL despite currently sharing a mailbox: one is a
 * display string, the other is bound to an external provider's configuration.
 */
export const FROM_EMAIL = process.env.RESEND_FROM_EMAIL ?? `Hector Footwear Wholesale <${SUPPORT_EMAIL}>`;

/**
 * The business's WhatsApp (a mobile — the +30 2814 landline on the legal pages can't take
 * WhatsApp). Greek shop owners ask quick questions by WhatsApp rather than email, so it is
 * offered as a floating button and on the contact page. Owner-supplied, 2026-09-25.
 */
export const WHATSAPP_NUMBER = "+30 694 643 9965";

/**
 * The owner's own inbox. Every real buyer campaign also goes here, exactly as buyers get it,
 * so there is a record of what was sent (owner's request, 2026-10-13).
 */
export const CAMPAIGN_COPY_TO = "mihalisalex@gmail.com";

/** A wa.me link that opens a chat with the business, optionally with a message typed in. */
export function whatsappHref(message?: string): string {
  const digits = WHATSAPP_NUMBER.replace(/\D/g, "");
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

/** A plausible email address. Loose on purpose: it catches typos, it doesn't prove delivery. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
