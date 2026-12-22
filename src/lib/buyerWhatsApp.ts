import "server-only";
import { waLinkTo } from "@/lib/whatsapp";
import { greekVocative, greetingFirstName } from "@/i18n/greek";
import { resolveLocale } from "@/lib/localeHeuristic";
import type { Account } from "@/lib/types";

type Kind = "hello" | "cart" | "quote" | "selection";

/** Drafts only: the owner reads the message in WhatsApp and presses send. */
const TEXT: Record<"el" | "en", Record<Kind, string>> = {
  el: {
    hello: "Καλησπέρα {name}, σας γράφουμε από την Hector Footwear. Θέλετε να σας βοηθήσουμε με την επόμενη παραγγελία σας;",
    cart: "Καλησπέρα {name}, σας γράφουμε από την Hector Footwear. Έχετε ξεκινήσει μια παραγγελία στο site μας. Θέλετε να την ολοκληρώσουμε μαζί;",
    quote: "Καλησπέρα {name}, σας γράφουμε από την Hector Footwear για το προτιμολόγιο {ref}. Θέλετε να προχωρήσουμε ή να αλλάξουμε κάτι;",
    selection: "Καλησπέρα {name}, από την Hector Footwear. Διαλέξαμε μερικά παπούτσια για το κατάστημά σας: {ref}",
  },
  en: {
    hello: "Hello {name}, this is Hector Footwear. Can we help with your next order?",
    cart: "Hello {name}, this is Hector Footwear. You have started an order on our site. Would you like us to finish it together?",
    quote: "Hello {name}, this is Hector Footwear about proforma {ref}. Shall we go ahead, or would you like to change something?",
    selection: "Hello {name}, this is Hector Footwear. We picked some shoes for your shop: {ref}",
  },
};

export function buyerWhatsAppLink(
  account: Pick<Account, "phone" | "contactName" | "locale" | "storeLocation">,
  kind: Kind,
  ref = "",
): string | null {
  const lang = resolveLocale(account.locale, account.storeLocation) === "el" ? "el" : "en";
  const first = greetingFirstName(account.contactName);
  const name = lang === "el" ? greekVocative(first) : first;
  return waLinkTo(account.phone, TEXT[lang][kind].replace("{name}", name).replace(" ,", ",").replace("{ref}", ref));
}
