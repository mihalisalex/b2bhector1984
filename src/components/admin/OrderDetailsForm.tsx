"use client";

import { keepFields } from "@/lib/keepFields";
import { useActionState } from "react";
import { updateOrderDetailsAction } from "@/lib/adminActions";
import type { FormState } from "@/lib/actions";
import { TERMS_EL } from "@/lib/orderLabels";
import { Button } from "@/components/ui/Button";
import type { CreditTerms, ShipToAddress } from "@/lib/types";

const TERMS_OPTIONS: CreditTerms[] = ["prepay", "net30", "net60"];
const initialState: FormState = {};

export function OrderDetailsForm({
  orderId,
  accountId,
  terms,
  shipToId,
  notes,
  invoiceUrl,
  trackingNumber,
  carrier,
  shipToOptions,
}: {
  orderId: string;
  accountId: string;
  terms: CreditTerms;
  shipToId: string;
  notes?: string;
  invoiceUrl?: string;
  trackingNumber?: string;
  carrier?: string;
  shipToOptions: ShipToAddress[];
}) {
  const [state, formAction, pending] = useActionState(updateOrderDetailsAction.bind(null, orderId, accountId), initialState);

  return (
    <form onSubmit={keepFields(formAction)} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Όροι πληρωμής</span>
          <select
            name="terms"
            defaultValue={terms}
            className="border border-stone-300 bg-white px-3 py-2.5 text-sm text-ink outline-none focus-visible:border-signal"
          >
            {TERMS_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {TERMS_EL[t]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Αποστολή σε</span>
          <select
            name="shipToId"
            defaultValue={shipToId}
            className="border border-stone-300 bg-white px-3 py-2.5 text-sm text-ink outline-none focus-visible:border-signal"
          >
            {shipToOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} — {s.line1}, {s.city}, {s.state} {s.zip}
              </option>
            ))}
          </select>
        </label>

        {/* This was write-only: the value was saved and then rendered nowhere at all — not
            to the buyer, not on this page, only back into its own input. Now it's a real
            link once set, so an admin can actually reach whatever they filed here (an
            accounting-system invoice, a signed PDF) instead of re-reading a text box. */}
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Field label="Link τιμολογίου" name="invoiceUrl" defaultValue={invoiceUrl} />
          {invoiceUrl && (
            <a
              href={invoiceUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="self-start text-xs text-signal underline underline-offset-2"
            >
              Άνοιγμα τιμολογίου ↗
            </a>
          )}
        </div>

        <Field label="Μεταφορική" name="carrier" defaultValue={carrier} placeholder="π.χ. ACS, DHL" />
        <Field label="Αριθμός αποστολής" name="trackingNumber" defaultValue={trackingNumber} />

        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Σημειώσεις</span>
          <textarea
            name="notes"
            defaultValue={notes}
            rows={3}
            className="border border-stone-300 bg-white px-3 py-2.5 text-sm text-ink outline-none focus-visible:border-signal"
          />
        </label>
      </div>

      {state.error && (
        <p role="alert" className="border border-ember/40 bg-ember-100 px-3 py-2 text-sm text-ember">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="border border-positive/40 bg-positive-100 px-3 py-2 text-sm text-positive">
          {state.success}
        </p>
      )}

      <Button type="submit" size="sm" className="self-start" disabled={pending}>
        {pending ? "Αποθήκευση…" : "Αποθήκευση"}
      </Button>
    </form>
  );
}

function Field({
  label,
  name,
  defaultValue,
  required,
  className,
  placeholder,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  required?: boolean;
  className?: string;
  placeholder?: string;
}) {
  return (
    <label className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</span>
      <input
        name={name}
        defaultValue={defaultValue}
        required={required}
        placeholder={placeholder}
        className="border border-stone-300 bg-white px-3 py-2.5 text-sm text-ink outline-none focus-visible:border-signal"
      />
    </label>
  );
}
