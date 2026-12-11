import Link from "next/link";
import { ColorwayPicker } from "@/components/product/ColorwayPicker";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { whatsappHref } from "@/lib/contact";
import { t } from "@/i18n/format";
import { LinkButton } from "@/components/ui/Button";
import type { Style } from "@/lib/types";
import type { StyleInventory } from "@/lib/data/inventory";

/**
 * What stands in for the buy box when nobody is signed in.
 *
 * The product page is public so search engines can index it, but trade pricing,
 * live stock and the box-matrix order form are for approved accounts. This panel
 * keeps the parts of the buy box that are genuinely product information — the
 * colourway swatches, which also drive the photo gallery, and the availability
 * badge — and replaces the pricing and ordering controls with the reason they
 * are missing and the two ways to resolve it.
 *
 * Deliberately a server component with no cart or catalog context: the
 * `(catalog)` layout mounts neither provider for anonymous visitors, and
 * `useCart`/`useCatalog` throw rather than degrade. Anything rendered here must
 * survive without them.
 */
export function PublicPurchasePanel({
  style,
  inventory,
  applyHref,
  loginHref,
  dict,
  leadTimeDays,
}: {
  style: Style;
  inventory: StyleInventory;
  applyHref: string;
  loginHref: string;
  /** Passed in rather than read from a hook. This is a server component by design (see
   * the note above) and `useI18n` is a client hook — calling it here threw on every
   * logged-out product page, which is exactly what that note was warning about. */
  dict: Dictionary;
  /** Production lead time from /admin — every order is produced for the buyer. */
  leadTimeDays: number;
}) {
  const c = dict.catalog;
  return (
    <div className="flex flex-col gap-6">
      <ColorwayPicker style={style} inventory={inventory} />

      <div>
        <p className="text-[15px] leading-relaxed text-ink-soft">{t(c.publicPanelBody, { days: leadTimeDays })}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4">
          <LinkButton href={applyHref} size="lg">
            {c.publicPanelApply}
          </LinkButton>
          <Link
            href={loginHref}
            className="text-sm text-ink underline decoration-ink/30 underline-offset-[6px] transition-colors duration-300 hover:decoration-ink"
          >
            {c.publicPanelSignIn}
          </Link>
          <a
            href={whatsappHref(dict.contact.whatsappCatalogueMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-ink underline decoration-ink/30 underline-offset-[6px] transition-colors duration-300 hover:decoration-ink"
          >
            {dict.contact.whatsappCatalogue}
          </a>
        </div>
      </div>
    </div>
  );
}
