"use client";

import { formatDate } from "@/lib/format";
import { keepFields } from "@/lib/keepFields";
import { useActionState, useEffect } from "react";
import { updateVisibilityAction } from "@/lib/journalActions";
import { useToastResult } from "@/components/ui/ToastProvider";
import type { FormState } from "@/lib/actions";
import type { JournalPost, JournalStatus } from "@/lib/types";

const initialState: FormState = {};

const STATUS_OPTIONS: { value: JournalStatus; label: string; description: string }[] = [
  { value: "draft", label: "Πρόχειρο", description: "Δεν φαίνεται στο site." },
  { value: "scheduled", label: "Προγραμματισμένο", description: "Δεν φαίνεται ακόμα. Το δημοσιεύεις εσύ όταν έρθει η ώρα." },
  { value: "published", label: "Δημοσιευμένο", description: "Φαίνεται στο site και στο Google." },
  { value: "archived", label: "Αρχειοθετημένο", description: "Αποσύρθηκε." },
];

function toLocalInput(iso?: string): string {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 16);
}

export function VisibilityTab({ post }: { post: JournalPost }) {
  const [state, formAction, isPending] = useActionState(updateVisibilityAction.bind(null, post.id, post.slug), initialState);
  const showResult = useToastResult();

  useEffect(() => {
    if (state.error || state.success) showResult(state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form onSubmit={keepFields(formAction)} className="max-w-xl space-y-6 pb-20">
      <div className="space-y-2">
        {STATUS_OPTIONS.map((opt) => (
          <label key={opt.value} className="flex cursor-pointer items-start gap-3 border border-stone-300 bg-white px-4 py-3">
            <input type="radio" name="status" value={opt.value} defaultChecked={post.status === opt.value} className="mt-1 h-4 w-4 accent-ink" />
            <span>
              <span className="block text-sm font-semibold text-ink">{opt.label}</span>
              <span className="block text-xs text-ink-soft">{opt.description}</span>
            </span>
          </label>
        ))}
      </div>

      <div>
        <label htmlFor="publishAt" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-soft">
          Προγραμματισμένη ημερομηνία (προαιρετικό)
        </label>
        <input
          id="publishAt"
          name="publishAt"
          type="datetime-local"
          defaultValue={toLocalInput(post.publishAt)}
          className="border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-signal"
        />
        <p className="mt-1 text-xs text-ink-soft">
          Μόνο για σημείωση: το άρθρο δεν δημοσιεύεται αυτόματα.
        </p>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
        <input type="checkbox" name="featured" defaultChecked={post.featured} className="h-4 w-4 accent-ink" />
        Προβεβλημένο άρθρο
      </label>

      {post.publishedAt && (
        <p className="text-xs text-ink-soft">Πρώτη δημοσίευση {formatDate(post.publishedAt, "el")}.</p>
      )}

      <button type="submit" disabled={isPending} className="border border-ink bg-ink px-5 py-2 text-xs font-semibold uppercase tracking-wide text-white hover:bg-ink/85 disabled:opacity-50">
        {isPending ? "Αποθήκευση…" : "Αποθήκευση"}
      </button>
    </form>
  );
}
