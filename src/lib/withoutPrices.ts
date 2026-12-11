import type { Style } from "@/lib/types";

/**
 * A style with every price removed, for anything rendered to someone not signed in.
 *
 * Hiding a price on screen is not enough: whatever is passed to a client component is also
 * written into the page's source, where anyone can read it.
 *
 * A discount stays visible as a percentage (the sale badge is public), on a made-up base of 100.
 */
export function withoutPrices(style: Style): Style {
  const onSale = style.salePrice !== undefined && style.basePrice > 0;
  return {
    ...style,
    basePrice: onSale ? 100 : 0,
    salePrice: onSale ? (100 * style.salePrice!) / style.basePrice : undefined,
    msrp: 0,
    costPrice: 0,
    distributorPrice: undefined,
    customerGroupPrices: [],
  };
}
