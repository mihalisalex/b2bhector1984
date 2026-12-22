"use client";

import { formatEUR, summarizeOrder } from "@/lib/pricing";
import { formatDate } from "@/lib/format";
import { toCsv } from "@/lib/csv";
import type { AdminOrder } from "@/lib/runtimeOrders";

export function OrdersCsvExportButton({ orders }: { orders: AdminOrder[] }) {
  function exportCsv() {
    const header = ["Order", "Business", "Placed", "Terms", "Status", "Subtotal (EUR)", "VAT (EUR)", "Total (EUR)"];
    const rows = orders.map((o) => {
      const { total, vatTotal, grandTotal } = summarizeOrder(o);
      return [
        o.id,
        o.businessName,
        formatDate(o.placedAt),
        o.terms.toUpperCase(),
        o.status,
        formatEUR(total),
        formatEUR(vatTotal),
        formatEUR(grandTotal),
      ];
    });
    const csv = toCsv([header, ...rows]);
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "hector-footwear-orders.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button
      type="button"
      onClick={exportCsv}
      className="border border-ink px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-ink hover:text-white"
    >
      Εξαγωγή (CSV)
    </button>
  );
}
