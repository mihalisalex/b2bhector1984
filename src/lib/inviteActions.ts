"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/adminGuard";
import { hasOpenApplication, insertInvitedApplication } from "@/lib/data/applications";
import { getAccountByEmail } from "@/lib/data/accounts";
import { logAudit } from "@/lib/data/auditLog";
import { sendEmail } from "@/lib/email";
import { buildInviteEmailBody, textToHtml } from "@/lib/emailTemplates";
import { isEmail } from "@/lib/contact";
import { waLinkTo } from "@/lib/whatsapp";
import { isKnownCountry } from "@/lib/countries";
import { getDictionary } from "@/i18n/getDictionary";
import { urlForLocale } from "@/i18n/domains";
import { greekVocative, greetingFirstName } from "@/i18n/greek";
import { t } from "@/i18n/format";
import { LOCALES, type Locale } from "@/i18n/config";

export interface InviteState {
  error?: string;
  success?: string;
  /** The shop's personal set-your-password link — shown so the admin can copy it. */
  link?: string;
  /** Click-to-send WhatsApp message to the shop, when a mobile was given. */
  whatsappLink?: string;
}

/**
 * Invite a shop the business already sells to: creates an application that is already
 * approved, emails the shop its set-your-password link in its own language, and hands the
 * admin a ready-written WhatsApp message with the same link. The shop's account is created
 * the moment they set a password (the normal `activateAccount` path).
 */
export async function inviteShop(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const admin = await requirePermission("accounts.manage");
  const str = (k: string) => String(formData.get(k) ?? "").trim();

  const businessName = str("businessName");
  const contactName = str("contactName");
  const email = str("email").toLowerCase();
  const phone = str("phone");
  const country = str("country").toUpperCase() || "GR";
  const city = str("city");
  const vatNumber = str("vatNumber");
  const repId = str("repId") || null;
  const rawMultiplier = str("priceMultiplier");
  const priceMultiplier = rawMultiplier ? Number(rawMultiplier.replace(",", ".")) : 1;
  const localeRaw = str("locale");
  const locale: Locale = (LOCALES as readonly string[]).includes(localeRaw) ? (localeRaw as Locale) : country === "GR" || country === "CY" ? "el" : "en";

  if (!businessName || !contactName || !email) return { error: "Συμπλήρωσε κατάστημα, όνομα και email." };
  if (!isEmail(email)) return { error: `Το «${email}» δεν μοιάζει με email.` };
  if (!isKnownCountry(country)) return { error: "Διάλεξε χώρα από τη λίστα." };
  if (!Number.isFinite(priceMultiplier) || priceMultiplier <= 0 || priceMultiplier > 5) {
    return { error: "Ο συντελεστής τιμής πρέπει να είναι από 0,01 έως 5 (1 = κανονικές τιμές)." };
  }
  if (await getAccountByEmail(email)) return { error: `Το ${email} έχει ήδη λογαριασμό.` };
  if (await hasOpenApplication(email)) {
    return { error: `Το ${email} έχει ήδη αίτηση ή πρόσκληση σε αναμονή. Ξαναστείλε την από τις Αιτήσεις.` };
  }

  const id = await insertInvitedApplication({ businessName, contactName, email, phone, country, city, vatNumber, repId, priceMultiplier, locale });
  // The shop's own language and domain: .gr for Greek, .com (/de, /fr) otherwise.
  const link = urlForLocale(locale, `/apply/pending?app=${id}`);

  const e = (await getDictionary(locale)).email;
  const sent = await sendEmail({
    to: email,
    subject: e.inviteSubject,
    html: textToHtml(buildInviteEmailBody(e, contactName, businessName, link), e.inviteSubject, e, locale),
  });
  await logAudit(admin.id, "application.invited", "application", id, `${businessName} <${email}> ${country}`);
  revalidatePath("/admin/applications");
  revalidatePath("/admin/invite");

  const firstName = greetingFirstName(contactName);
  const greeting = locale === "el" ? greekVocative(firstName) : firstName;
  const whatsappLink = waLinkTo(phone, t(e.inviteWhatsapp, { name: greeting, business: businessName, link }).replace(" ,", ",")) ?? undefined;
  if (!sent) {
    return {
      error: `Η πρόσκληση αποθηκεύτηκε, αλλά το email στο ${email} δεν στάλθηκε. Στείλε το link παρακάτω ή ξαναστείλε την από τις Αιτήσεις.`,
      link,
      whatsappLink,
    };
  }
  return { success: `Η πρόσκληση στάλθηκε στο ${email}.`, link, whatsappLink };
}
