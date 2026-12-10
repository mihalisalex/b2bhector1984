import type { Dictionary } from "@/i18n/dictionaries/en";
import { cn } from "@/lib/cn";
import type { OrderStatus } from "@/lib/types";

const STATUS: Record<OrderStatus, { label: string; className: string }> = {
  submitted: { label: "Proforma Invoice", className: "border-cinder-300 bg-stone-100 text-ink-soft" },
  confirmed: { label: "Confirmed", className: "border-signal/40 bg-signal-100 text-signal-600" },
  in_production: { label: "In Production", className: "border-court/50 bg-court-100 text-ink" },
  shipped: { label: "Shipped", className: "border-signal/40 bg-signal-100 text-signal-600" },
  delivered: { label: "Delivered", className: "border-positive/40 bg-positive-100 text-positive" },
  cancelled: { label: "Cancelled", className: "border-ember/40 bg-ember-100 text-ember" },
};

/** The buyer's own words for a status, from the `dashboard` dictionary. */
export function buyerStatusLabel(d: Dictionary["dashboard"], status: OrderStatus): string {
  return {
    submitted: d.statusSubmitted,
    confirmed: d.statusConfirmed,
    in_production: d.statusInProduction,
    shipped: d.statusShipped,
    delivered: d.statusDelivered,
    cancelled: d.statusCancelled,
  }[status];
}

export function StatusBadge({ status, label }: { status: OrderStatus; label?: string }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide", s.className)}>
      {label ?? s.label}
    </span>
  );
}
