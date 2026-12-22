"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCatalog } from "@/lib/catalog-context";
import { getBoxType } from "@/lib/data/boxTypes";
import { getUnitPrice } from "@/lib/pricing";
import { loadCartAction, persistCartAction } from "@/lib/cartActions";
import { cartsEqual, mergeCarts } from "@/lib/cartMerge";
import type { BoxTypeId, CreditTerms } from "@/lib/types";

export interface CartLine {
  styleId: string;
  colorwayId: string;
  boxTypeId: BoxTypeId;
  /** Number of boxes. */
  qty: number;
}

interface CartContextValue {
  /** False until this device's saved cart has been read; `lines` means nothing before that. */
  hydrated: boolean;
  lines: CartLine[];
  /**
   * Lines whose style is no longer purchasable — archived, or deleted outright — so it's
   * gone from the storefront catalogue this provider resolves against. They're kept in
   * `lines` (never silently dropped: an archive can be reversed, and quietly deleting a
   * buyer's work is worse than showing it) but excluded from every total, and the cart
   * surfaces them separately so they can actually be removed.
   */
  unavailableLines: CartLine[];
  /** Total pairs across the cart, excluding unavailable lines. */
  itemCount: number;
  addLines: (styleId: string, incoming: { colorwayId: string; boxTypeId: BoxTypeId; qty: number }[]) => void;
  setLineQty: (styleId: string, colorwayId: string, boxTypeId: BoxTypeId, qty: number) => void;
  removeStyle: (styleId: string) => void;
  clearCart: () => void;
  styleSubtotal: (styleId: string) => number;
  /** VAT on one style's cart lines, using that style's own vatRate. 0 for a style with no rate set. */
  styleVat: (styleId: string) => number;
  /** Net (pre-VAT) total across the cart — unchanged meaning from before VAT existed. */
  cartTotal: number;
  /** VAT across the whole cart, per-style rate applied to that style's own subtotal. */
  cartVatTotal: number;
  /** What checkout will actually charge — cartTotal + cartVatTotal. */
  cartGrandTotal: number;
  priceMultiplier: number;
  /** This account's override of `MIN_ORDER_PAIRS` (src/lib/pricing.ts), if an admin has set
   * one — undefined means no override, so every consumer should fall back to
   * `MIN_ORDER_PAIRS` itself rather than treating undefined as "no minimum". */
  minOrderPairs?: number;
  /** False for a buyer based outside Greece — they are invoiced without Greek VAT (see
   * `chargesGreekVat` in src/lib/tax.ts), so no "+VAT" marker and no VAT line anywhere. */
  chargesVat: boolean;
  /**
   * The payment terms every price on the site is shown at for this buyer: their account's
   * default until they pick another (product page, cart or checkout), then remembered in
   * this browser. Before this, every screen showed the Net-60 list price and the prepay or
   * Net-30 discount only appeared at checkout — so a prepay buyer never saw their real
   * price while choosing.
   */
  terms: CreditTerms;
  setTerms: (terms: CreditTerms) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function storageKey(accountId: string) {
  return `hector_cart_${accountId}`;
}

function baseKey(accountId: string) {
  return `hector_cart_base_${accountId}`;
}

const RESYNC_AFTER_MS = 15_000;

/** Null when nothing usable is saved. Drops lines from an older cart shape (by size, not box). */
function readStoredLines(key: string): CartLine[] | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (l): l is CartLine => l && typeof l.qty === "number" && ["box8", "box10", "box12"].includes(l.boxTypeId),
    );
  } catch {
    return null;
  }
}

function pairsInLine(line: CartLine): number {
  return line.qty * getBoxType(line.boxTypeId).totalPairs;
}

export function CartProvider({
  accountId,
  priceMultiplier = 1,
  minOrderPairs,
  chargesVat = true,
  defaultTerms = "net60",
  children,
}: {
  accountId: string;
  priceMultiplier?: number;
  minOrderPairs?: number;
  chargesVat?: boolean;
  /** The account's own payment terms — what prices show until the buyer picks others. */
  defaultTerms?: CreditTerms;
  children: ReactNode;
}) {
  const { getStyleById } = useCatalog();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [synced, setSynced] = useState(false);
  const [terms, setTerms] = useState<CreditTerms>(defaultTerms);
  /** The cart this device and the account's stored copy last agreed on; null = never synced. */
  const baseRef = useRef<CartLine[] | null>(null);

  const rememberBase = useCallback(
    (agreed: CartLine[]) => {
      baseRef.current = agreed;
      window.localStorage.setItem(baseKey(accountId), JSON.stringify(agreed));
    },
    [accountId],
  );

  useEffect(() => {
    // Sync from localStorage (an external system unavailable during SSR), not a
    // derived-state update — the documented exception to this rule. Re-runs when
    // `accountId` changes, which is why the empty case must still reset: these layouts keep
    // this provider mounted across soft navigations, so signing in as a different account can
    // swap `accountId` in place, and the previous account's cart must not carry over.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLines(readStoredLines(storageKey(accountId)) ?? []);
    baseRef.current = readStoredLines(baseKey(accountId));
    setHydrated(true);

    // Bring in what changed on the buyer's other devices: on load, and again when they come
    // back to a tab left open (they may have sent the order from their phone meanwhile). The
    // cart shows from localStorage at once and changes only if the account's copy differs.
    // `cancelled` stops one account's cart landing on another if `accountId` changes first.
    let cancelled = false;
    let lastSync = 0;
    const sync = () => {
      if (Date.now() - lastSync < RESYNC_AFTER_MS) return;
      lastSync = Date.now();
      loadCartAction()
        .then((stored) => {
          if (cancelled || !stored) return;
          const base = baseRef.current;
          rememberBase(stored);
          setLines((current) => {
            const merged = mergeCarts(base, current, stored);
            return cartsEqual(current, merged) ? current : merged;
          });
          setSynced(true);
        })
        .catch(() => {}); // offline: this device's own copy stands
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    sync();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      setSynced(false);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [accountId, rememberBase]);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(storageKey(accountId), JSON.stringify(lines));
  }, [lines, accountId, hydrated]);

  // Store the cart once it settles, and only when it differs from the account's copy. Waits
  // for the first sync: writing before it would overwrite what another device put there.
  // Debounced because the quantity steppers fire on every tap; localStorage above is already
  // written, so the delay only affects the other devices.
  useEffect(() => {
    if (!synced) return;
    const timer = setTimeout(() => {
      if (baseRef.current && cartsEqual(lines, baseRef.current)) return;
      persistCartAction(lines)
        .then((stored) => {
          if (stored) rememberBase(lines);
        })
        .catch(() => {}); // offline: the next change tries again
    }, 800);
    return () => clearTimeout(timer);
  }, [lines, synced, rememberBase]);

  const addLines: CartContextValue["addLines"] = useCallback((styleId, incoming) => {
    setLines((prev) => {
      const next = [...prev];
      for (const item of incoming) {
        const idx = next.findIndex(
          (l) => l.styleId === styleId && l.colorwayId === item.colorwayId && l.boxTypeId === item.boxTypeId,
        );
        if (item.qty <= 0) {
          if (idx >= 0) next.splice(idx, 1);
          continue;
        }
        if (idx >= 0) next[idx] = { ...next[idx], qty: item.qty };
        else next.push({ styleId, colorwayId: item.colorwayId, boxTypeId: item.boxTypeId, qty: item.qty });
      }
      return next;
    });
  }, []);

  const setLineQty: CartContextValue["setLineQty"] = useCallback((styleId, colorwayId, boxTypeId, qty) => {
    setLines((prev) => {
      if (qty <= 0) {
        return prev.filter(
          (l) => !(l.styleId === styleId && l.colorwayId === colorwayId && l.boxTypeId === boxTypeId),
        );
      }
      const idx = prev.findIndex(
        (l) => l.styleId === styleId && l.colorwayId === colorwayId && l.boxTypeId === boxTypeId,
      );
      if (idx < 0) return [...prev, { styleId, colorwayId, boxTypeId, qty }];
      const next = [...prev];
      next[idx] = { ...next[idx], qty };
      return next;
    });
  }, []);

  const removeStyle: CartContextValue["removeStyle"] = useCallback((styleId) => {
    setLines((prev) => prev.filter((l) => l.styleId !== styleId));
  }, []);

  const clearCart = useCallback(() => setLines([]), []);

  const unavailableLines = useMemo(
    () => lines.filter((l) => !getStyleById(l.styleId)),
    [lines, getStyleById],
  );

  // Counts only what can actually be bought. Counting orphaned lines here is what let a
  // cart show "64 pairs" on the badge while the cart page rendered nothing — the page
  // skips styles it can't resolve, so the pairs were real to the badge and invisible
  // everywhere else, with no control to clear them.
  const itemCount = useMemo(
    () => lines.reduce((sum, l) => (getStyleById(l.styleId) ? sum + pairsInLine(l) : sum), 0),
    [lines, getStyleById],
  );

  const styleSubtotal = useCallback(
    (styleId: string) => {
      const style = getStyleById(styleId);
      if (!style) return 0;
      const styleLines = lines.filter((l) => l.styleId === styleId);
      const totalPairs = styleLines.reduce((sum, l) => sum + pairsInLine(l), 0);
      const unitPrice = getUnitPrice(style, terms, priceMultiplier);
      return Math.round(unitPrice * totalPairs * 100) / 100;
    },
    [getStyleById, lines, priceMultiplier, terms],
  );

  const styleVat = useCallback(
    (styleId: string) => {
      const style = getStyleById(styleId);
      if (!chargesVat || !style?.vatRate) return 0;
      return Math.round(styleSubtotal(styleId) * style.vatRate * 100) / 100;
    },
    [getStyleById, styleSubtotal, chargesVat],
  );

  const cartTotal = useMemo(() => {
    const styleIds = Array.from(new Set(lines.map((l) => l.styleId)));
    return Math.round(styleIds.reduce((sum, id) => sum + styleSubtotal(id), 0) * 100) / 100;
  }, [lines, styleSubtotal]);

  const cartVatTotal = useMemo(() => {
    const styleIds = Array.from(new Set(lines.map((l) => l.styleId)));
    return Math.round(styleIds.reduce((sum, id) => sum + styleVat(id), 0) * 100) / 100;
  }, [lines, styleVat]);

  const cartGrandTotal = useMemo(() => Math.round((cartTotal + cartVatTotal) * 100) / 100, [cartTotal, cartVatTotal]);

  const value = useMemo<CartContextValue>(
    () => ({
      hydrated,
      lines,
      unavailableLines,
      itemCount,
      addLines,
      setLineQty,
      removeStyle,
      clearCart,
      styleSubtotal,
      styleVat,
      cartTotal,
      cartVatTotal,
      cartGrandTotal,
      priceMultiplier,
      minOrderPairs,
      chargesVat,
      terms,
      setTerms,
    }),
    [
      hydrated,
      lines,
      unavailableLines,
      itemCount,
      addLines,
      setLineQty,
      removeStyle,
      clearCart,
      styleSubtotal,
      styleVat,
      cartTotal,
      cartVatTotal,
      cartGrandTotal,
      priceMultiplier,
      minOrderPairs,
      chargesVat,
      terms,
      setTerms,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

/**
 * The payment terms prices are shown at. Safe outside a CartProvider — Net 60 (list price)
 * there, which is only ever a logged-out page that shows no prices anyway.
 */
export function useBuyerTerms(): CreditTerms {
  return useContext(CartContext)?.terms ?? "net60";
}

/**
 * Whether prices shown to the current viewer carry Greek VAT. Safe outside a CartProvider
 * (logged-out pages, which show no prices anyway) — it answers true there, the Greek default.
 */
export function useChargesVat(): boolean {
  return useContext(CartContext)?.chargesVat ?? true;
}

/** The cart when there is one (a signed-in buyer), otherwise null — for shared chrome like
 * the header, which renders for visitors too. */
export function useOptionalCart(): CartContextValue | null {
  return useContext(CartContext);
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within a CartProvider");
  return ctx;
}
