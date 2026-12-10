"use client";

import { useActionState, useState } from "react";
import { createProductAction } from "@/lib/productActions";
import { keepFields } from "@/lib/keepFields";
import { nameInColour, nextStyleNumber, PRODUCT_BOXES, PRODUCT_CATEGORIES, PRODUCT_SEASONS, suggestedRetail } from "@/lib/productLabels";
import { TextField, SelectField } from "@/components/admin/products/editor/FormField";
import type { FormState } from "@/lib/actions";

const initialState: FormState = {};
const INPUT = "w-full border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-signal";

export function NewProductForm({
  source,
  takenNumbers,
}: {
  /** The shoe this is a new colour of; absent for a new model. */
  source?: { id: string; name: string; colour: string; styleNumber: string };
  takenNumbers: string[];
}) {
  const [state, formAction, isPending] = useActionState(createProductAction, initialState);
  const [colour, setColour] = useState("");
  // Follows the colour until it is edited by hand.
  const [typedName, setTypedName] = useState<string | null>(null);
  const [wholesale, setWholesale] = useState("");
  const suggestedName = source ? (colour.trim() ? nameInColour(source.name, source.colour, colour) : "") : "";

  const colourFields = (
    <div className="grid grid-cols-[1fr_auto] gap-4">
      <div>
        <label htmlFor="colourName" className="mb-1 block text-sm text-ink-soft">Χρώμα στα αγγλικά, π.χ. Brown</label>
        <input id="colourName" name="colourName" required value={colour} onChange={(e) => setColour(e.target.value)} className={INPUT} />
      </div>
      <div>
        <label htmlFor="colourSwatch" className="mb-1 block text-sm text-ink-soft">Δείγμα</label>
        <input id="colourSwatch" type="color" name="colourSwatch" defaultValue="#121212" className="h-[38px] w-16 border border-stone-300 bg-white p-1" />
      </div>
    </div>
  );

  const nameField = (
    <div>
      <label htmlFor="name" className="mb-1 block text-sm text-ink-soft">Όνομα στα αγγλικά</label>
      <input
        id="name"
        name="name"
        required
        value={typedName ?? suggestedName}
        onChange={(e) => setTypedName(e.target.value)}
        placeholder={source ? "Συμπληρώνεται από το χρώμα" : "π.χ. 5109 Brown - Leather formal boots"}
        className={INPUT}
      />
    </div>
  );

  return (
    <form onSubmit={keepFields(formAction)} className="mt-6 space-y-5">
      {state?.error && <p role="alert" className="border border-ember bg-ember-100 px-4 py-2 text-sm text-ember">{state.error}</p>}

      {source ? (
        <>
          <input type="hidden" name="from" value={source.id} />
          <p className="text-sm text-ink-soft">Τιμές, κιβώτιο και κείμενα αντιγράφονται από το «{source.name}».</p>
          {colourFields}
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            {nameField}
            <TextField label="Κωδικός" name="styleNumber" defaultValue={nextStyleNumber(source.styleNumber, takenNumbers)} required />
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            {nameField}
            <TextField label="Κωδικός" name="styleNumber" required placeholder="π.χ. 5109-1" />
          </div>
          {colourFields}
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Κατηγορία" name="category" options={PRODUCT_CATEGORIES} />
            <SelectField label="Σεζόν" name="season" options={PRODUCT_SEASONS} />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm text-ink-soft">Κιβώτιο</legend>
            <div className="flex flex-wrap gap-6">
              {PRODUCT_BOXES.map((b) => (
                <label key={b.value} className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                  <input type="radio" name="box" value={b.value} required className="h-4 w-4 accent-ink" />
                  {b.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="basePrice" className="mb-1 block text-sm text-ink-soft">Χονδρική (€ το ζευγάρι, χωρίς ΦΠΑ)</label>
              <input id="basePrice" name="basePrice" type="number" step="0.01" min="0.01" required value={wholesale} onChange={(e) => setWholesale(e.target.value)} className={INPUT} />
            </div>
            <TextField label="Λιανική (€, προαιρετικό)" name="msrp" type="number" step="0.01" placeholder={Number(wholesale) > 0 ? `κενό = ${suggestedRetail(Number(wholesale))}` : undefined} />
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-4 pt-2">
        <button type="submit" disabled={isPending} className="border border-ink bg-ink px-6 py-2.5 text-sm font-semibold text-white hover:bg-ink/85 disabled:opacity-50">
          {isPending ? "Δημιουργία…" : "Συνέχεια στις φωτογραφίες"}
        </button>
        <span className="text-sm text-ink-soft">Δεν το βλέπουν οι πελάτες μέχρι να το δημοσιεύσεις.</span>
      </div>
    </form>
  );
}
