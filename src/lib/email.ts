import "server-only";

import { FROM_EMAIL } from "@/lib/contact";

export interface EmailAttachment {
  filename: string;
  /** Base64-encoded file bytes — Resend's REST API takes JSON, which can't carry raw
   * binary, so this has to already be base64 by the time it gets here (a plain Buffer
   * would just get its `.toString()` called and silently send garbage). */
  contentBase64: string;
  contentType: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  attachments?: EmailAttachment[];
}

/**
 * Plain `fetch()` against Resend's REST API — no `resend` npm dependency,
 * consistent with this project's preference for built-ins over new packages
 * (e.g. `crypto.scrypt` over a hashing library). No-ops with a console
 * warning if `RESEND_API_KEY` isn't set, so this never blocks or fails the
 * caller before a real key is provided. Never throws: a failed notification email
 * shouldn't fail the order or status change that triggered it. Returns whether the provider
 * accepted the message, so a screen that says "sent" can say so truthfully.
 */
export async function sendEmail({ to, subject, html, attachments }: SendEmailInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn(`[email] RESEND_API_KEY not set — skipping email to ${to}: "${subject}"`);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to,
        subject,
        html,
        attachments: attachments?.map((a) => ({
          filename: a.filename,
          content: a.contentBase64,
          content_type: a.contentType,
        })),
      }),
    });
    if (!res.ok) {
      console.error(`[email] Resend send failed (${res.status}): ${await res.text()}`);
    }
    return res.ok;
  } catch (err) {
    console.error("[email] Resend send threw:", err);
    return false;
  }
}
