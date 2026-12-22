"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useCart } from "@/lib/cart-context";
import { useCatalog } from "@/lib/catalog-context";
import { boxLabel, getBoxType } from "@/lib/data/boxTypes";
import { getStyleImageUrl } from "@/lib/data/styleLabels";
import { getOrderMinimumError, MAX_BACKORDER_QTY, validateMatrix } from "@/lib/pricing";
import { useFormat, useI18n } from "@/i18n/I18nProvider";
import { withLocale } from "@/i18n/paths";
import { t } from "@/i18n/format";
import { VatNotice } from "@/components/ui/VatNotice";
import { TermsNote } from "@/components/product/TermsNote";
import type { BoxTypeId } from "@/lib/types";
import type { StyleInventory } from "@/lib/data/inventory";
import type { BoxOption } from "@/lib/orderMinimum";
import { Button, LinkButton } from "@/components/ui/Button";
import { StepIcon } from "@/components/ui/StepIcon";
import { TextAction, TextActionLink } from "@/components/ui/TextAction";
import { VatSuffix } from "@/components/ui/VatSuffix";
import { StylePlate } from "@/components/product/StylePlate";
import { SaveAssortmentButton } from "@/components/dashboard/SaveAssortmentButton";
import { CompleteMinimum } from "@/components/cart/CompleteMinimum";
import { cn } from "@/lib/cn";

export function CartView({
  inStockOptions,
  inventory,
}: {
  inStockOptions: BoxOption[];
  /** Real per-colorway/box stock — the +/- steppers below clamp against this (or, for a
   * style with backorders allowed, against MAX_BACKORDER_QTY instead — the shortfall goes
   * to production rather than blocking the buyer). */
  inventory: Record<string, StyleInventory>;
}) {
  const { eur } = useFormat();
  const { locale, dict } = useI18n();
  const c = dict.checkout;
  const { lines, unavailableLines, setLineQty, removeStyle, clearCart, cartTotal, cartVatTotal, cartGrandTotal, priceMultiplier, minOrderPairs, chargesVat, terms } = useCart();
  const { getStyleById, productionLeadTimeDays } = useCatalog();

  function onHandFor(styleId: string, colorwayId: string, boxTypeId: BoxTypeId): number {
    return inventory[styleId]?.[colorwayId]?.[boxTypeId] ?? 0;
  }

  /** The real ceiling for a line: uncapped (well, sanity-capped) when its style allows
   * backorders, otherwise exactly what's on the shelf — same distinction every other
   * add-to-cart surface (PrimaryPurchasePanel, QuickAdd, OrderableLinesheet) already makes. */
  function maxFor(styleId: string, colorwayId: string, boxTypeId: BoxTypeId): number {
    const onHand = onHandFor(styleId, colorwayId, boxTypeId);
    return getStyleById(styleId)?.allowBackorder ? MAX_BACKORDER_QTY : onHand;
  }

  function clamp(styleId: string, colorwayId: string, boxTypeId: BoxTypeId, value: number): number {
    const max = maxFor(styleId, colorwayId, boxTypeId);
    return Math.min(max, Math.max(0, Math.floor(value) || 0));
  }

  /** Per-line stock status: whether the "+" should be disabled, whether the quantity
   * typed/loaded in is a real problem (over the true ceiling, blocking checkout), and the
   * message to show underneath — including the made-to-order/pre-order distinction once a
   * backorder-allowed style's line runs past on-hand into production. */
  function lineStatus(styleId: string, colorwayId: string, boxTypeId: BoxTypeId, qty: number) {
    const style = getStyleById(styleId);
    const onHand = onHandFor(styleId, colorwayId, boxTypeId);
    const allowBackorder = style?.allowBackorder ?? false;
    const max = allowBackorder ? MAX_BACKORDER_QTY : onHand;
    const overStock = qty > max;
    const willBeProduction = allowBackorder && qty > onHand;
    const inStock = t(dict.dashboard.inStockCount, { count: onHand });
    const produced = t(style?.backorderMode === "pre_order" ? dict.catalog.preOrderShips : dict.catalog.madeToOrderShips, {
      days: productionLeadTimeDays,
    });
    const label = overStock
      ? t(c.onlyAvailable, { count: onHand })
      : willBeProduction
        ? onHand > 0
          ? `${inStock} · ${produced}`
          : produced
        : inStock;
    return { onHand, max, overStock, willBeProduction, label };
  }

  // Everything below counts only sellable lines. A line whose style has been archived or
  // deleted can't be priced, ordered, or even rendered, so including it inflated the pair
  // count and the stock check against a style that isn't there.
  const sellableLines = useMemo(() => lines.filter((l) => getStyleById(l.styleId)), [lines, getStyleById]);
  const styleIds = useMemo(
    () => Array.from(new Set(sellableLines.map((l) => l.styleId))),
    [sellableLines],
  );
  const grandTotalPairs = useMemo(
    () => sellableLines.reduce((sum, l) => sum + l.qty * getBoxType(l.boxTypeId).totalPairs, 0),
    [sellableLines],
  );
  const minimumError = getOrderMinimumError(c.belowMinimum, grandTotalPairs, minOrderPairs);
  // Belt-and-suspenders alongside the disabled "+" button: also gate the actual checkout
  // hand-off, so a line that's over its real ceiling for any reason (a stale cart from
  // before this fix, stock dropping after the line was added) can't slip through. A line
  // over on-hand is fine — expected, even — when its style allows backorders; `maxFor`
  // is what actually caps it (on-hand, or MAX_BACKORDER_QTY when backorders are allowed),
  // so only a line past *that* ceiling is a real problem.
  const overStockLine = sellableLines.find((l) => l.qty > maxFor(l.styleId, l.colorwayId, l.boxTypeId));
  const unavailableStyleIds = useMemo(
    () => Array.from(new Set(unavailableLines.map((l) => l.styleId))),
    [unavailableLines],
  );
  const blockedReason =
    minimumError ||
    (overStockLine ? c.overStock : undefined) ||
    (unavailableLines.length > 0
      ? c.removeUnavailable
      : undefined);

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-[900px] px-6 py-24 text-center">
        <p className="font-display text-xl font-bold uppercase tracking-tight text-ink">{c.cartEmptyTitle}</p>
        <p className="mt-2 text-sm text-ink-soft">{c.cartEmptyBody}</p>
        <LinkButton href={withLocale(locale, "/catalogue")} className="mt-6 inline-flex">{c.browseCatalogue}</LinkButton>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-8 pb-28 lg:px-10 lg:pb-8">
      <div className="flex items-center justify-between border-b border-stone-300 pb-6">
        <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-ink">
          {dict.dashboard.cart}
        </h1>
        <div className="flex items-center gap-4">
          <TextAction
            tone="neutralDanger"
            onClick={() => {
              if (confirm(c.emptyCartConfirm)) clearCart();
            }}
          >
            {c.emptyCart}
          </TextAction>
          <TextActionLink href={withLocale(locale, "/catalogue")} tone="neutral">
            {c.continueShopping}
          </TextActionLink>
        </div>
      </div>

      {unavailableStyleIds.length > 0 && (
        <div className="mt-6 border border-ember/40 bg-ember-100 px-4 py-3">
          {/* Whole sentences per plural case, not "A style"/"Some styles" + a shared tail:
              Greek inflects the rest of the clause with the number, so the two halves
              cannot be assembled independently. */}
          <p className="text-sm font-semibold text-ember">
            {unavailableStyleIds.length === 1 ? c.unavailableOne : c.unavailableMany}
          </p>
          <p className="mt-1 text-xs text-ink-soft">{c.unavailableBody}</p>
          <ul className="mt-3 flex flex-col gap-2">
            {unavailableStyleIds.map((styleId) => {
              const pairs = unavailableLines
                .filter((l) => l.styleId === styleId)
                .reduce((sum, l) => sum + l.qty * getBoxType(l.boxTypeId).totalPairs, 0);
              return (
                <li key={styleId} className="flex items-center justify-between gap-3 border-t border-ember/20 pt-2">
                  <span className="text-xs text-ink-soft">
                    <span className="font-mono-tab text-ink">{styleId}</span> · {t(c.pairsCount, { count: pairs })}
                  </span>
                  <TextAction tone="danger" onClick={() => removeStyle(styleId)}>
                    {dict.dashboard.remove}
                  </TextAction>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-6">
        {styleIds.map((styleId) => {
          const style = getStyleById(styleId);
          if (!style) return null;
          const styleLines = lines.filter((l) => l.styleId === styleId);
          const qtyMap: Record<string, Partial<Record<BoxTypeId, number>>> = {};
          for (const l of styleLines) {
            qtyMap[l.colorwayId] = qtyMap[l.colorwayId] || {};
            qtyMap[l.colorwayId]![l.boxTypeId] = l.qty;
          }
          const validation = validateMatrix(style, qtyMap, terms, priceMultiplier);

          return (
            <div key={styleId} className="border border-stone-300 bg-white">
              <div className="flex items-center gap-4 border-b border-stone-200 p-4">
                <StylePlate
                  swatch={style.colorways[0].swatch}
                  imageUrl={getStyleImageUrl(style)}
                  sizes="120px"
                  alt={style.name}
                  className="h-16 w-20 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <Link href={withLocale(locale, `/product/${style.slug}`)} className="font-display text-base font-bold uppercase text-ink hover:underline">
                    {style.name}
                  </Link>
                  <p className="font-mono-tab text-xs text-ink-soft">{style.styleNumber}</p>
                </div>
                <TextAction tone="danger" onClick={() => removeStyle(styleId)}>
                  {dict.dashboard.remove}
                </TextAction>
              </div>

              {/* Mobile/tablet: one stacked row per line, full-width controls — no
                  horizontal scroll needed to reach the stepper or remove button. */}
              <div className="flex flex-col divide-y divide-stone-100 lg:hidden">
                {styleLines.map((l) => {
                  const colorway = style.colorways.find((c) => c.id === l.colorwayId);
                  const box = getBoxType(l.boxTypeId);
                  const { max, overStock, willBeProduction, label } = lineStatus(styleId, l.colorwayId, l.boxTypeId, l.qty);
                  return (
                    <div key={`${l.colorwayId}-${l.boxTypeId}`} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-ink">{colorway?.name ?? l.colorwayId}</p>
                        <p className="font-mono-tab text-xs text-ink-soft">
                          {boxLabel(dict, box)} · {t(c.pairsCount, { count: l.qty * box.totalPairs })}
                        </p>
                        <p className={cn("text-[11px]", overStock ? "font-medium text-ember" : willBeProduction ? "text-ink" : "text-ink-soft")}>
                          {label}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center overflow-hidden border border-stone-300">
                        <button
                          type="button"
                          aria-label={c.decreaseQty}
                          onClick={() => setLineQty(styleId, l.colorwayId, l.boxTypeId, Math.max(0, l.qty - 1))}
                          className="flex h-9 w-9 items-center justify-center text-ink hover:bg-stone-100"
                        >
                          <StepIcon kind="minus" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={max}
                          value={l.qty}
                          onChange={(e) => setLineQty(styleId, l.colorwayId, l.boxTypeId, clamp(styleId, l.colorwayId, l.boxTypeId, Number(e.target.value)))}
                          aria-label={t(dict.dashboard.boxQtyAria, { name: style.name, colour: colorway?.name ?? "" })}
                          className="font-mono-tab w-12 border-x border-stone-300 bg-white px-1 py-1 text-center text-sm outline-none focus-visible:border-signal"
                        />
                        <button
                          type="button"
                          aria-label={c.increaseQty}
                          onClick={() => setLineQty(styleId, l.colorwayId, l.boxTypeId, l.qty + 1)}
                          disabled={l.qty >= max}
                          className="flex h-9 w-9 items-center justify-center text-ink hover:bg-stone-100 disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <StepIcon kind="plus" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLineQty(styleId, l.colorwayId, l.boxTypeId, 0)}
                        aria-label={t(c.removeLineAria, { name: `${style.name} ${colorway?.name ?? ""}`.trim() })}
                        className="shrink-0 px-1 text-ink-soft hover:text-ember"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop: full table. */}
              <div className="scroll-thin hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[480px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-[11px] uppercase tracking-wide text-ink-soft">
                      <th className="px-4 py-2 font-semibold">{c.colorway}</th>
                      <th className="px-2 py-2 font-semibold">{dict.dashboard.thBox}</th>
                      <th className="px-2 py-2 text-right font-semibold">{dict.orderDetail.thQty}</th>
                      <th className="px-4 py-2 text-right font-semibold">{c.pairs}</th>
                      <th className="w-10 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {styleLines.map((l) => {
                      const colorway = style.colorways.find((c) => c.id === l.colorwayId);
                      const box = getBoxType(l.boxTypeId);
                      const { max, overStock, willBeProduction, label } = lineStatus(styleId, l.colorwayId, l.boxTypeId, l.qty);
                      return (
                        <tr key={`${l.colorwayId}-${l.boxTypeId}`} className="border-b border-stone-100 last:border-b-0">
                          <td className="px-4 py-2 text-ink">{colorway?.name ?? l.colorwayId}</td>
                          <td className="font-mono-tab px-2 py-2 text-ink-soft">{boxLabel(dict, box)}</td>
                          <td className="px-2 py-2 text-right">
                            <div className="ml-auto flex w-fit items-center overflow-hidden border border-stone-300">
                              <button
                                type="button"
                                aria-label={c.decreaseQty}
                                onClick={() => setLineQty(styleId, l.colorwayId, l.boxTypeId, Math.max(0, l.qty - 1))}
                                className="flex h-9 w-9 items-center justify-center text-ink hover:bg-stone-100"
                              >
                                <StepIcon kind="minus" />
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={max}
                                value={l.qty}
                                onChange={(e) =>
                                  setLineQty(styleId, l.colorwayId, l.boxTypeId, clamp(styleId, l.colorwayId, l.boxTypeId, Number(e.target.value)))
                                }
                                aria-label={t(dict.dashboard.boxQtyAria, { name: style.name, colour: colorway?.name ?? "" })}
                                className="font-mono-tab w-12 border-x border-stone-300 bg-white px-1 py-1 text-center text-sm outline-none focus-visible:border-signal"
                              />
                              <button
                                type="button"
                                aria-label={c.increaseQty}
                                onClick={() => setLineQty(styleId, l.colorwayId, l.boxTypeId, l.qty + 1)}
                                disabled={l.qty >= max}
                                className="flex h-9 w-9 items-center justify-center text-ink hover:bg-stone-100 disabled:opacity-30 disabled:hover:bg-transparent"
                              >
                                <StepIcon kind="plus" />
                              </button>
                            </div>
                            <p className={cn("mt-1 text-[11px]", overStock ? "font-medium text-ember" : willBeProduction ? "text-ink" : "text-ink-soft")}>
                              {label}
                            </p>
                          </td>
                          <td className="font-mono-tab px-4 py-2 text-right text-ink-soft">{l.qty * box.totalPairs}</td>
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => setLineQty(styleId, l.colorwayId, l.boxTypeId, 0)}
                              aria-label={t(c.removeLineAria, { name: `${style.name} ${colorway?.name ?? ""}`.trim() })}
                              className="text-ink-soft hover:text-ember"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 bg-stone-50 px-4 py-3">
                <div className="flex items-center gap-4 text-xs text-ink-soft">
                  <span className="font-mono-tab">{t(c.boxesAndPairs, { boxes: validation.totalBoxes, pairs: validation.totalPairs })}</span>
                </div>
                <span className="text-base font-semibold tabular-nums text-ink">
                  {eur(validation.subtotal)}
                  <VatSuffix vatRate={style.vatRate} className="text-xs font-normal text-ink-soft" />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <CompleteMinimum options={inStockOptions} totalPairs={grandTotalPairs} />

      <div className="mt-8 flex flex-col items-end gap-3 border-t border-stone-300 pt-6">
        <SaveAssortmentButton lines={lines} />
        {/* The cart total is at the account's terms; the buyer can change them at checkout. */}
        <TermsNote className="text-right" />
        <div className="flex items-baseline gap-3">
          <span className="text-sm font-semibold uppercase tracking-wide text-ink-soft">{c.cartTotalNet60}</span>
          <span className="text-2xl font-semibold tabular-nums text-ink">{eur(cartTotal)}</span>
        </div>
        {cartVatTotal > 0 && (
          <p className="text-right text-xs text-ink-soft">
            {dict.tax.vatSuffix} {eur(cartVatTotal)} = {eur(cartGrandTotal)}
          </p>
        )}
        <p className="text-right text-xs text-ink-soft">{t(c.pairsInCart, { count: grandTotalPairs })}</p>
        {/* Same disclosure as checkout — the cart is where a buyer forms their price
            expectation, so it cannot be the one screen that omits it. */}
        <VatNotice dict={dict} chargesVat={chargesVat} className="mt-2 text-right text-[11px] text-ink-soft" />
        {blockedReason && (
          <p className="max-w-sm text-right text-xs font-medium text-ember">{blockedReason}</p>
        )}
        <div className="hidden lg:block">
          {/* A real disabled <button> when blocked, not an <a href="#">. `pointer-events-none`
              stops the mouse but not the keyboard: the anchor stayed in the tab order with no
              `aria-disabled`, so it announced as a working link and Enter navigated to "#".
              (The server re-enforces the minimum in `placeOrder` either way.) */}
          {blockedReason ? (
            <Button size="lg" disabled className="w-full">
              {dict.dashboard.proceedToCheckout}
            </Button>
          ) : (
            <LinkButton href={withLocale(locale, "/checkout")} size="lg">
              {dict.dashboard.proceedToCheckout}
            </LinkButton>
          )}
        </div>
      </div>

      {/* Sticky mobile checkout bar — the primary action stays reachable without scrolling back down a long cart. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-300 bg-white/97 px-4 py-3 backdrop-blur lg:hidden" style={{ boxShadow: "0 -8px 24px rgba(26,29,34,0.12)" }}>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold tabular-nums text-ink">{eur(cartGrandTotal)}</p>
            <p className="truncate text-[10px] text-ink-soft">{t(c.pairsCount, { count: grandTotalPairs })}</p>
          </div>
          {blockedReason ? (
            <Button disabled className="shrink-0">
              {dict.dashboard.checkout}
            </Button>
          ) : (
            <LinkButton href={withLocale(locale, "/checkout")} className="shrink-0">
              {dict.dashboard.checkout}
            </LinkButton>
          )}
        </div>
        {blockedReason && <p className="mt-1.5 text-[11px] font-medium text-ember">{blockedReason}</p>}
      </div>
    </div>
  );
}
