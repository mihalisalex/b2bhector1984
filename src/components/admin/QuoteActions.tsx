"use client";

import Link from "next/link";
import { useActionState, useTransition } from "react";
import { orderFromQuoteAction, setQuoteDeclinedAction } from "@/lib/quoteActions";
import { keepFields } from "@/lib/keepFields";
import { BUTTON } from "@/components/admin/crm";

export function QuoteToOrderForm({
  quoteId,
  accountId,
  accounts,
}: {
  quoteId: string;
  accountId?: string;
  accounts: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(orderFromQuoteAction.bind(null, quoteId), {});
  return (
    <form onSubmit={keepFields(action)} className="grid gap-3">
      <label className="grid gap-1.5">
        <span className="text-sm text-ink-soft">Πελάτης</span>
        <select name="accountId" required defaultValue={accountId ?? ""} className="border border-stone-300 bg-white px-3 py-2.5 text-sm outline-none focus-visible:border-signal">
          <option value="" disabled>Διάλεξε</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      {!accountId && (
        <p className="text-sm text-ink-soft">
          Δεν έχει λογαριασμό; <Link href="/admin/invite" className="text-ink underline underline-offset-4">Κάλεσέ τον πρώτα</Link>.
        </p>
      )}
      {state.error && <p role="alert" className="text-sm text-ember">{state.error}</p>}
      <button type="submit" disabled={pending} className={`${BUTTON} disabled:opacity-50`}>
        {pending ? "Δημιουργία…" : "Κάνε το παραγγελία"}
      </button>
    </form>
  );
}

export function DeclineQuoteButton({ quoteId, declined }: { quoteId: string; declined: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => setQuoteDeclinedAction(quoteId, !declined))}
      className="text-sm text-ink-soft underline underline-offset-4 hover:text-ink disabled:opacity-50"
    >
      {declined ? "Άνοιξέ το ξανά" : "Δεν προχώρησε"}
    </button>
  );
}
