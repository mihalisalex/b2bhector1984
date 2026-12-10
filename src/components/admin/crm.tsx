import { campaignImageUrl } from "@/lib/campaignEmail";
import type { QuoteStatus } from "@/lib/data/quotes";
import { cn } from "@/lib/cn";

export const BUTTON = "inline-block border border-ink bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink/85";
export const BUTTON_LIGHT = "inline-block border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-ink hover:border-ink";

/** Greek "πριν 3 μέρες" for a timestamp. */
export function timeAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "σήμερα";
  if (days === 1) return "χθες";
  if (days < 31) return `πριν ${days} μέρες`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? "πριν 1 μήνα" : `πριν ${months} μήνες`;
  return "πάνω από χρόνο πριν";
}

export function Panel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border border-stone-300 bg-white p-5">
      <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
      {hint && <p className="mt-1 max-w-[65ch] text-sm text-ink-soft">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-ink-soft">{children}</p>;
}

export function WhatsAppLink({ href, children = "WhatsApp" }: { href: string | null; children?: React.ReactNode }) {
  if (!href) return <span className="text-sm text-ink-soft">Χωρίς κινητό</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-positive underline underline-offset-4">
      {children}
    </a>
  );
}

export function ShoeThumb({ src }: { src?: string }) {
  return (
    <span className="block h-14 w-14 shrink-0 overflow-hidden bg-stone-100">
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- our own resizer, see /api/img
        <img src={campaignImageUrl(src, 240)} alt="" loading="lazy" className="h-full w-full object-cover" />
      )}
    </span>
  );
}

const QUOTE_STATUS: Record<QuoteStatus, { label: string; className: string }> = {
  open: { label: "Ανοιχτό", className: "border-signal/40 bg-signal-100 text-signal-600" },
  ordered: { label: "Έγινε παραγγελία", className: "border-positive/40 bg-positive-100 text-positive" },
  declined: { label: "Δεν προχώρησε", className: "border-stone-300 bg-stone-100 text-ink-soft" },
};

export function QuoteBadge({ status }: { status: QuoteStatus }) {
  const s = QUOTE_STATUS[status];
  return <span className={cn("inline-block whitespace-nowrap border px-2 py-0.5 text-xs font-semibold", s.className)}>{s.label}</span>;
}
