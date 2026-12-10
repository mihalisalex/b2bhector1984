"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { formatEUR } from "@/lib/pricing";
import { formatDate } from "@/lib/format";
import { toCsv } from "@/lib/csv";
import { useToastResult } from "@/components/ui/ToastProvider";
import {
  setProductQuickFieldAction,
  bulkAdjustPriceAction,
  bulkDeleteAction,
  bulkUpdateStatusAction,
} from "@/lib/productActions";
import { hasGreekCopy } from "@/lib/localizeStyle";
import { campaignImageUrl } from "@/lib/campaignEmail";
import type { ProductRow } from "@/lib/data/productAdmin";
import { categoryName, PRODUCT_SEASONS, PRODUCT_STATUSES } from "@/lib/productLabels";
import type { FormState } from "@/lib/actions";
import type { ProductStatus, Season, Style } from "@/lib/types";

type BulkMode = "status" | "price" | "delete";

const SELECT = "border border-stone-300 bg-white px-2 py-1.5 text-sm outline-none focus-visible:border-signal";

export function ProductsBrowser({ items, closedSeasons }: { items: ProductRow[]; closedSeasons: Season[] }) {
  // Fixed once per mount: reading the clock during render is impure.
  const [renderedAt] = useState(() => Date.now());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkMode, setBulkMode] = useState<BulkMode>("status");
  const [bulkStatus, setBulkStatus] = useState<ProductStatus>("active");
  const [bulkPriceMode, setBulkPriceMode] = useState<"set" | "increase_pct" | "decrease_pct">("increase_pct");
  const [bulkPriceValue, setBulkPriceValue] = useState("10");
  const [isPending, startTransition] = useTransition();
  const showResult = useToastResult();

  // Drop any selected id no longer in the current (filtered/paginated) list —
  // otherwise a bulk action after changing filters/pages can silently act on
  // off-screen rows the admin can no longer see.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing selection to the current external item list, not derived render state
    setSelected((prev) => {
      const visibleIds = new Set(items.map((i) => i.id));
      const next = new Set([...prev].filter((id) => visibleIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  const allSelected = items.length > 0 && items.every((i) => selected.has(i.id));

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(items.map((i) => i.id)));
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function quickSave(id: string, fields: Parameters<typeof setProductQuickFieldAction>[1]) {
    startTransition(async () => showResult(await setProductQuickFieldAction(id, fields)));
  }

  function applyBulk() {
    const ids = Array.from(selected);
    if (bulkMode === "delete" && !confirm(
      `Οριστική διαγραφή ${ids.length} προϊόντων; Δεν αναιρείται: φεύγουν και οι φωτογραφίες και τα έγγραφά τους. ` +
      `Οι παλιές παραγγελίες κρατούν τις γραμμές τους, αλλά το προϊόν θα φαίνεται διαγραμμένο.`,
    )) return;
    startTransition(async () => {
      let result: FormState;
      switch (bulkMode) {
        case "status":
          result = await bulkUpdateStatusAction(ids, bulkStatus);
          break;
        case "delete":
          result = await bulkDeleteAction(ids);
          break;
        case "price":
          result = await bulkAdjustPriceAction(ids, bulkPriceMode, Number(bulkPriceValue) || 0);
          break;
      }
      showResult(result);
      if (!result?.error) setSelected(new Set());
    });
  }

  function exportCsv() {
    const header = [
      "SKU", "Name", "Category", "Brand", "Supplier", "Price", "Sale Price", "Cost Price", "Margin %",
      "Stock", "Reserved", "Status", "Featured", "Created", "Updated",
    ];
    const rows = items.map((p) => [
      p.styleNumber, p.name, p.category, p.brandName, p.supplierName ?? "", p.basePrice, p.salePrice ?? "", p.costPrice,
      p.marginPct, p.onHand, p.reserved, p.derivedStatus, p.featured ? "Yes" : "No", formatDate(p.createdAt), formatDate(p.createdAt),
    ]);
    download(toCsv([header, ...rows]), "hector-footwear-products.csv");
  }

  /**
   * The Greek-copy worksheet. Deliberately a *separate* export from the operational one
   * above: this is a translation job, and pouring price, stock and margin columns into it
   * would bury the four fields being written under eleven that aren't.
   *
   * Shape is chosen for writing rather than for reading. Each English source column sits
   * immediately left of the empty Greek column it feeds, so the translator never has to
   * scroll sideways to see what they are translating, and `Slug` is included so the
   * product page can be opened alongside — you asked to translate in context, not guess
   * which field you are filling.
   *
   * Ordered featured-first, then by catalogue order, so the styles that carry the launch
   * are the ones at the top of the file.
   */
  function exportGreekCopyCsv() {
    // Headers are chosen so the filled file re-imports with zero mapping work: "SKU" and
    // "Name" are what the importer matches and requires, and the four _el headers match
    // `guessMapping`'s table exactly. "Slug"/"Featured"/"Has Greek?" fall through to
    // Ignore, which is what they are — context for the translator, not data coming back.
    //
    // "Name" is NOT labelled "do not translate" in the header despite that being the
    // intent: the importer requires a name on every row, and a decorated header would map
    // to Ignore and fail validation on all 31. The instruction lives in the README instead.
    const header = [
      "SKU", "Slug", "Name", "Featured", "Has Greek?",
      "Tagline (EN)", "tagline_el",
      "Description (EN)", "description_el",
      "Materials (EN, pipe-separated)", "materials_el",
      "Last note (EN)", "last_note_el",
    ];
    const ordered = [...items].sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    const rows = ordered.map((p) => [
      p.styleNumber,
      p.slug,
      p.name,
      p.featured ? "Yes" : "No",
      hasGreekCopy(p) ? "Yes" : "No",
      p.tagline,
      p.taglineEl ?? "",
      p.description,
      p.descriptionEl ?? "",
      p.materials.join(" | "),
      (p.materialsEl ?? []).join(" | "),
      p.lastNote,
      p.lastNoteEl ?? "",
    ]);
    download(toCsv([header, ...rows]), "hector-footwear-greek-copy.csv");
  }

  /**
   * A BOM is prepended, and it matters here specifically. Excel on Windows opens a CSV as
   * the system ANSI codepage unless one is present, which renders every Greek character as
   * mojibake — and this is the one export whose whole purpose is Greek text going out and
   * coming back. Without it the round-trip corrupts on the owner's own machine.
   */
  function download(csv: string, filename: string) {
    const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      {selected.size > 0 && (
        <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-3 border border-stone-300 bg-stone-100 px-4 py-3 shadow-sm">
          <span className="text-sm font-semibold text-ink">{selected.size} επιλεγμένα</span>
          <select
            value={bulkMode}
            onChange={(e) => setBulkMode(e.target.value as BulkMode)}
            className="border border-stone-300 bg-white px-2 py-1.5 text-sm outline-none focus-visible:border-signal"
            aria-label="Μαζική ενέργεια"
          >
            <option value="status">Αλλαγή κατάστασης</option>
            <option value="price">Αλλαγή τιμής</option>
            <option value="delete">Διαγραφή</option>
          </select>

          {bulkMode === "status" && (
            <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value as ProductStatus)} className="border border-stone-300 bg-white px-2 py-1.5 text-sm">
              {PRODUCT_STATUSES.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          )}
          {bulkMode === "price" && (
            <>
              <select value={bulkPriceMode} onChange={(e) => setBulkPriceMode(e.target.value as typeof bulkPriceMode)} className="border border-stone-300 bg-white px-2 py-1.5 text-sm">
                <option value="increase_pct">Αύξηση %</option>
                <option value="decrease_pct">Μείωση %</option>
                <option value="set">Συγκεκριμένη τιμή (€)</option>
              </select>
              <input
                type="number"
                value={bulkPriceValue}
                onChange={(e) => setBulkPriceValue(e.target.value)}
                className="w-24 border border-stone-300 bg-white px-2 py-1.5 text-sm"
                aria-label="Τιμή"
              />
            </>
          )}

          <button
            type="button"
            onClick={applyBulk}
            disabled={isPending}
            className={`px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50 ${
              bulkMode === "delete" ? "bg-ember hover:bg-ember/85" : "bg-ink hover:bg-ink/85"
            }`}
          >
            {isPending ? "Εφαρμογή…" : bulkMode === "delete" ? `Διαγραφή ${selected.size}` : `Εφαρμογή σε ${selected.size}`}
          </button>
        </div>
      )}

      <div className="overflow-x-auto border border-stone-300 bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-stone-300 text-left text-xs text-ink-soft">
              <th className="px-3 py-3">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Επιλογή όλων" />
              </th>
              <th className="px-3 py-3 font-medium">Προϊόν</th>
              <th className="hidden px-3 py-3 font-medium lg:table-cell">Κατηγορία</th>
              <th className="px-3 py-3 text-right font-medium">Χονδρική</th>
              <th className="hidden px-3 py-3 font-medium md:table-cell">Σεζόν</th>
              <th className="hidden px-3 py-3 font-medium md:table-cell">Κατάσταση</th>
              <th className="hidden px-3 py-3 text-center font-medium lg:table-cell">Νέο</th>
              <th className="px-3 py-3" />
            </tr>
          </thead>
          <tbody>
            {items.map((p) => {
              const onSale = p.salePrice !== undefined && (!p.saleEndAt || new Date(p.saleEndAt).getTime() > renderedAt);
              return (
                <tr key={p.id} className="border-b border-stone-200 last:border-b-0 hover:bg-stone-50">
                  <td className="px-3 py-2">
                    <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggleOne(p.id)} aria-label={`Επιλογή ${p.name}`} />
                  </td>
                  <td className="px-3 py-2">
                    <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3">
                      <span className="relative block h-14 w-14 shrink-0 overflow-hidden bg-stone-100">
                        {p.primaryImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- our own resizer, see /api/img
                          <img src={campaignImageUrl(p.primaryImageUrl, 240)} alt="" loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-[10px] text-ember">χωρίς φωτό</span>
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-medium text-ink hover:underline">{p.name}</span>
                        <span className="block text-xs text-ink-soft">
                          {p.styleNumber}
                          {p.status !== "active" && (
                            <span className="md:hidden"> · {PRODUCT_STATUSES.find((o) => o.value === p.status)?.label ?? "Κρυφό"}</span>
                          )}
                          {p.status === "active" && closedSeasons.some((season) => season === p.season) && " · κλειστή σεζόν, κρυφό"}
                          {!hasGreekCopy(p) && <span className="text-ember"> · λείπουν ελληνικά</span>}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="hidden px-3 py-2 text-ink-soft lg:table-cell">{categoryName(p.category)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-ink">
                    {onSale && <span className="block text-xs text-ink-soft line-through">{formatEUR(p.basePrice)}</span>}
                    {formatEUR(onSale ? p.salePrice! : p.basePrice)}
                  </td>
                  <td className="hidden px-3 py-2 md:table-cell">
                    <select
                      key={p.season}
                      defaultValue={p.season}
                      disabled={isPending}
                      aria-label={`Σεζόν ${p.name}`}
                      onChange={(e) => quickSave(p.id, { season: e.target.value as Style["season"] })}
                      className={SELECT}
                    >
                      {PRODUCT_SEASONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </td>
                  <td className="hidden px-3 py-2 md:table-cell">
                    <select
                      key={p.status}
                      defaultValue={p.status}
                      disabled={isPending}
                      aria-label={`Κατάσταση ${p.name}`}
                      onChange={(e) => quickSave(p.id, { status: e.target.value as ProductStatus })}
                      className={`${SELECT} ${p.status === "active" ? "text-positive" : "text-ink-soft"}`}
                    >
                      {PRODUCT_STATUSES.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                      {p.status === "private" && <option value="private">Κρυφό</option>}
                    </select>
                  </td>
                  <td className="hidden px-3 py-2 text-center lg:table-cell">
                    <input
                      key={String(p.newArrival)}
                      type="checkbox"
                      defaultChecked={p.newArrival}
                      disabled={isPending}
                      aria-label={`Νέο μοντέλο ${p.name}`}
                      onChange={(e) => quickSave(p.id, { newArrival: e.target.checked })}
                      className="h-4 w-4 accent-ink"
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <Link href={`/admin/products/new?from=${p.id}`} className="text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline">
                      Νέο χρώμα
                    </Link>
                  </td>
                </tr>
              );
            })}
            {items.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-sm text-ink-soft">
                  Κανένα προϊόν με αυτά τα φίλτρα.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-soft">
        <span>Αρχεία:</span>
        <button type="button" onClick={exportCsv} className="underline underline-offset-4 hover:text-ink">Λίστα προϊόντων (Excel)</button>
        <Link href="/admin/products/import" className="underline underline-offset-4 hover:text-ink">Εισαγωγή από αρχείο</Link>
        {items.some((p) => !hasGreekCopy(p)) && (
          <button type="button" onClick={exportGreekCopyCsv} className="underline underline-offset-4 hover:text-ink">Κείμενα για μετάφραση (Excel)</button>
        )}
      </div>
    </div>
  );
}
