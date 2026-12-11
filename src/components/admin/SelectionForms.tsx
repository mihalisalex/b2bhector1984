"use client";

import { useActionState, useState, useTransition } from "react";
import { deleteSelectionAction, saveSelectionAction } from "@/lib/selectionActions";
import { keepFields } from "@/lib/keepFields";
import { BUTTON, ShoeThumb } from "@/components/admin/crm";
import { cn } from "@/lib/cn";

export interface SelectableShoe {
  id: string;
  name: string;
  imageUrl?: string;
  seen: boolean;
}

export function SelectionForm({
  accountId,
  selectionId,
  note,
  chosen,
  shoes,
}: {
  accountId: string;
  selectionId: string | null;
  note: string;
  chosen: string[];
  shoes: SelectableShoe[];
}) {
  const [state, action, pending] = useActionState(saveSelectionAction.bind(null, accountId, selectionId), {});
  const [picked, setPicked] = useState(() => new Set(chosen));

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <form onSubmit={keepFields(action)} className="grid gap-6">
      <label className="grid gap-1.5">
        <span className="text-sm font-semibold text-ink">Μήνυμα προς τον πελάτη</span>
        <span className="text-sm text-ink-soft">Το διαβάζει όποιος ανοίξει τον σύνδεσμο. Μη γράψεις τιμές.</span>
        <textarea
          name="note"
          defaultValue={note}
          rows={3}
          maxLength={1000}
          placeholder="π.χ. Αυτά ταιριάζουν στο κατάστημά σας για το καλοκαίρι. Πείτε μου ποια σας αρέσουν."
          className="w-full max-w-2xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-ink outline-none focus-visible:border-signal"
        />
      </label>

      <fieldset>
        <legend className="text-sm font-semibold text-ink">Παπούτσια</legend>
        <p className="mt-1 text-sm text-ink-soft">Πρώτα όσα έχει ήδη κοιτάξει. Με 8 έως 12 γίνεται μια καλή πρώτη παραγγελία.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {shoes.map((shoe) => (
            <label
              key={shoe.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 border bg-white p-2 pr-3 text-sm text-ink",
                picked.has(shoe.id) ? "border-ink" : "border-stone-300 hover:border-ink",
              )}
            >
              <input type="checkbox" name="styleIds" value={shoe.id} checked={picked.has(shoe.id)} onChange={() => toggle(shoe.id)} className="ml-1 h-4 w-4 shrink-0 accent-ink" />
              <ShoeThumb src={shoe.imageUrl} />
              <span className="min-w-0">
                {shoe.name}
                {shoe.seen && <span className="block text-xs text-positive">Το έχει κοιτάξει</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-4 border-t border-stone-300 bg-white py-4">
        <button type="submit" disabled={pending || picked.size === 0} className={`${BUTTON} disabled:opacity-50`}>
          {pending ? "Αποθήκευση…" : "Αποθήκευση"}
        </button>
        <span className="text-sm tabular-nums text-ink-soft">{picked.size === 1 ? "1 παπούτσι" : `${picked.size} παπούτσια`}</span>
        {state.error && <span role="alert" className="text-sm text-ember">{state.error}</span>}
      </div>
    </form>
  );
}

const TEXT_BUTTON = "text-sm text-ink-soft underline underline-offset-4 hover:text-ink disabled:opacity-50";

export function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={TEXT_BUTTON} onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}>
      {copied ? "Αντιγράφηκε" : "Αντιγραφή συνδέσμου"}
    </button>
  );
}

export function DeleteSelectionButton({ accountId, selectionId }: { accountId: string; selectionId: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  if (!asking) return <button type="button" className={TEXT_BUTTON} onClick={() => setAsking(true)}>Διαγραφή</button>;
  return (
    <span className="flex items-center gap-3 text-sm text-ink">
      Ο σύνδεσμος θα σταματήσει να ανοίγει.
      <button type="button" disabled={pending} className={TEXT_BUTTON} onClick={() => start(() => deleteSelectionAction(accountId, selectionId))}>Διαγραφή</button>
      <button type="button" disabled={pending} className={TEXT_BUTTON} onClick={() => setAsking(false)}>Άκυρο</button>
    </span>
  );
}
