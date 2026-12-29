"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { stripLocale, withLocale } from "@/i18n/paths";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

const COLOR_CLASSES: Record<"black" | "burgundy", string> = {
  black: "bg-ink hover:bg-ink/85",
  burgundy: "bg-burgundy hover:bg-burgundy/85",
};

/** The suggested-first-order page. The bar speaks every language when it points here. */
const FIRST_ORDER = "/first-order";

/**
 * Renders above `MarketingHeader`, not inside the homepage's own content — the ask was
 * for it to sit above the logo/nav, and `MarketingLayout` is a Server Component that
 * renders the header before `{children}`, so nothing the homepage returns can appear
 * above it. This is the layout's own top-of-page slot instead.
 *
 * `MarketingLayout` wraps every marketing route (brand story, FAQ, contact, …), so this
 * checks the pathname itself: the bar belongs on the homepage and the catalogue, not on every
 * page. `hasOrdered` hides it for shops that have already ordered, when it is about a first order.
 */
export function HomeAnnouncementBar({
  enabled,
  text,
  textEl,
  href,
  color = "black",
  hasOrdered = false,
}: {
  enabled: boolean;
  text: string;
  /** Greek text (migration 0039). Empty falls back to `text` — the bar renders above the
   * hero on BOTH domains, so before this existed whichever language it was written in
   * was also what the other domain showed. */
  textEl: string;
  href: string;
  /** Admin-selectable on /admin/content — see COLOR_CLASSES above. */
  color?: "black" | "burgundy";
  hasOrdered?: boolean;
}) {
  const pathname = usePathname();
  const { locale, dict } = useI18n();
  const firstOrder = href === FIRST_ORDER;
  // German and French have no text of their own in the admin.
  const copy = locale === "el" && textEl ? textEl : firstOrder && locale !== "en" ? dict.firstOrder.bar : text;
  // The cached copy of a page is rendered at its internal address (/el/public), so the bar has
  // to recognise that one too, or it only appears once the page wakes up and pushes it down.
  const path = stripLocale(pathname).path.replace(/^\/public(?=\/|$)/, "") || "/";
  if ((path !== "/" && path !== "/catalogue") || !enabled || !copy || (firstOrder && hasOrdered)) return null;

  return (
    <Link
      href={withLocale(locale, href)}
      className={cn(
        "block px-4 py-2.5 text-center text-[13px] text-white transition-colors print:hidden",
        COLOR_CLASSES[color],
      )}
    >
      {copy}
      {firstOrder && <span className="ml-2 font-semibold underline underline-offset-4">{dict.firstOrder.cta}</span>}
    </Link>
  );
}
