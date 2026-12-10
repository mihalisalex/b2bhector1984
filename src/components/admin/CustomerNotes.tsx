"use client";

import { useActionState } from "react";
import { saveCustomerNotesAction } from "@/lib/quoteActions";
import { keepFields } from "@/lib/keepFields";
import { BUTTON_LIGHT } from "@/components/admin/crm";

export function CustomerNotes({ accountId, notes }: { accountId: string; notes: string }) {
  const [state, action, pending] = useActionState(saveCustomerNotesAction.bind(null, accountId), {});
  return (
    <form onSubmit={keepFields(action)} className="grid justify-items-start gap-3">
      <textarea
        name="notes"
        defaultValue={notes}
        rows={5}
        maxLength={5000}
        aria-label="Σημειώσεις"
        placeholder="π.χ. θέλει μόνο μαύρα, πληρώνει στην παραλαβή, τηλέφωνο το πρωί"
        className="w-full border border-stone-300 bg-white px-3 py-2.5 text-sm text-ink outline-none focus-visible:border-signal"
      />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={`${BUTTON_LIGHT} disabled:opacity-50`}>{pending ? "Αποθήκευση…" : "Αποθήκευση"}</button>
        <span role="status" className={state.error ? "text-sm text-ember" : "text-sm text-positive"}>{state.error ?? state.success}</span>
      </div>
    </form>
  );
}
