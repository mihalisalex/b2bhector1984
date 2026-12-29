"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useFormat, useI18n } from "@/i18n/I18nProvider";
import { t } from "@/i18n/format";
import { withLocale } from "@/i18n/paths";
import { useCart } from "@/lib/cart-context";
import { getAvailableBoxTypes } from "@/lib/data/boxTypes";
import { getUnitPrice } from "@/lib/pricing";
import type { CreditTerms, Style } from "@/lib/types";

/** One box of every shoe on the page. A shoe already in the cart is left as the buyer set it. */
export function AddSelectionButton({
  styles,
  priceMultiplier,
  showPrepaid = false,
}: {
  styles: Style[];
  priceMultiplier: number;
  /** Also say what it costs paid in advance. */
  showPrepaid?: boolean;
}) {
  const { addLines, lines, terms } = useCart();
  const { eur } = useFormat();
  const { dict, locale } = useI18n();
  const router = useRouter();
  const [added, setAdded] = useState(false);

  const picks = styles.map((style) => ({ style, box: getAvailableBoxTypes(style)[0], colorwayId: style.colorways[0].id }));
  const pairs = picks.reduce((sum, p) => sum + p.box.totalPairs, 0);
  const totalAt = (at: CreditTerms) => picks.reduce((sum, p) => sum + p.box.totalPairs * getUnitPrice(p.style, at, priceMultiplier), 0);

  function addAll() {
    for (const { style, box, colorwayId } of picks) {
      if (lines.some((l) => l.styleId === style.id)) continue;
      addLines(style.id, [{ colorwayId, boxTypeId: box.id, qty: 1 }]);
    }
    setAdded(true);
    router.push(withLocale(locale, "/cart"));
  }

  return (
    <div>
      <Button size="lg" className="w-full whitespace-normal sm:w-auto" onClick={addAll} disabled={added}>
        {added ? dict.selection.added : dict.selection.addAll}
      </Button>
      <p className="mt-3 text-sm tabular-nums text-ink">
        {t(dict.selection.addAllSummary, { boxes: picks.length, pairs, total: eur(totalAt(terms)) })}
        {showPrepaid && terms !== "prepay" && <span className="text-ink-soft"> · {t(dict.firstOrder.prepaid, { total: eur(totalAt("prepay")) })}</span>}
      </p>
      <p className="mt-1 text-sm text-ink-soft">{dict.selection.changeLater}</p>
    </div>
  );
}
