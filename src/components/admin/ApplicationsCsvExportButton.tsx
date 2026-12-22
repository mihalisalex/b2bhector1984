"use client";

import { formatDate } from "@/lib/format";
import { APPLICATION_STATUS_EL } from "@/lib/orderLabels";
import { toCsv } from "@/lib/csv";
import type { Application } from "@/lib/types";

export function ApplicationsCsvExportButton({ applications }: { applications: Application[] }) {
  function exportCsv() {
    const header = ["Κατάστημα", "Όνομα", "Email", "Κατάσταση", "Ημερομηνία"];
    const rows = applications.map((a) => [a.businessName, a.contactName, a.email, APPLICATION_STATUS_EL[a.status], formatDate(a.submittedAt, "el")]);
    const csv = toCsv([header, ...rows]);
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "hector-footwear-applications.csv";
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
