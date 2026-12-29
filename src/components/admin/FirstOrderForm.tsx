"use client";

import { useActionState, useState } from "react";
import { saveFirstOrderAction } from "@/lib/adminActions";
import { BUTTON, ShoeThumb } from "@/components/admin/crm";
import { cn } from "@/lib/cn";

export interface FirstOrderShoe {
  id: string;
  name: string;
  imageUrl?: string;
  pairs: number;
  /** Its season is closed, so customers don't see it even when picked. */
  closed: boolean;
}

/** Picks the shoes at /first-order. The number on each is its place on that page. */
export function FirstOrderForm({ list, chosen, shoes }: { list: "main" | "optional"; chosen: string[]; shoes: FirstOrderShoe[] }) {
  const [state, action, pending] = useActionState(saveFirstOrderAction.bind(null, list), {});
  const [picked, setPicked] = useState(() => chosen.filter((id) => shoes.some((s) => s.id === id)));
  const pairs = shoes.filter((s) => picked.includes(s.id) && !s.closed).reduce((sum, s) => sum + s.pairs, 0);

  return (
    <form action={action} className="mt-4">
      <input type="hidden" name="styleIds" value={picked.join(",")} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shoes.map((shoe) => {
          const place = picked.indexOf(shoe.id) + 1;
          return (
            <button
              key={shoe.id}
              type="button"
              aria-pressed={place > 0}
              onClick={() => setPicked((prev) => (prev.includes(shoe.id) ? prev.filter((id) => id !== shoe.id) : [...prev, shoe.id]))}
              className={cn("flex items-center gap-3 border bg-white p-2 pr-3 text-left text-sm text-ink", place ? "border-ink" : "border-stone-300 hover:border-ink")}
            >
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center border text-xs tabular-nums", place ? "border-ink bg-ink text-white" : "border-stone-300")}>
                {place || ""}
              </span>
              <ShoeThumb src={shoe.imageUrl} />
              <span className="min-w-0">
                {shoe.name}
                <span className="block text-xs text-ink-soft">{shoe.closed ? "Κλειστή σεζόν, δεν φαίνεται" : `${shoe.pairs} ζευγάρια`}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-4 border-t border-stone-300 bg-white py-4">
        <button type="submit" disabled={pending || (list === "main" && picked.length === 0)} className={`${BUTTON} disabled:opacity-50`}>
          {pending ? "Αποθήκευση…" : "Αποθήκευση"}
        </button>
        <span className="text-sm tabular-nums text-ink-soft">{`${picked.length} παπούτσια · ${pairs} ζευγάρια`}</span>
        {state.error && <span role="alert" className="text-sm text-ember">{state.error}</span>}
        {state.success && <span role="status" className="text-sm text-positive">{state.success}</span>}
      </div>
    </form>
  );
}
