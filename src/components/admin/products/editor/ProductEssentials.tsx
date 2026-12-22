"use client";

import { useActionState, useEffect, useState } from "react";
import { saveProductEssentialsAction } from "@/lib/productActions";
import { keepFields } from "@/lib/keepFields";
import { athensDay, PRODUCT_BOXES, PRODUCT_CATEGORIES, PRODUCT_SEASONS, PRODUCT_STATUSES } from "@/lib/productLabels";
import { useToastResult } from "@/components/ui/ToastProvider";
import { TextField, TextAreaField, SelectField } from "@/components/admin/products/editor/FormField";
import { RichTextEditor } from "@/components/admin/products/editor/RichTextEditor";
import type { FormState } from "@/lib/actions";
import type { ProductStatus, Style } from "@/lib/types";

const initialState: FormState = {};
const LEAVE = "Έχεις αλλαγές που δεν αποθηκεύτηκαν. Να φύγεις χωρίς να τις κρατήσεις;";

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-stone-300 pt-8">
      <h2 className="font-display text-2xl text-ink">{title}</h2>
      {note && <p className="mt-1 max-w-2xl text-sm text-ink-soft">{note}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

/**
 * Everything a product needs, with one Save button. Photos save themselves, so they sit above.
 * Columns not shown here (brand, tags, cost, VAT…) keep whatever they already hold.
 */
export function ProductEssentials({ style, canEdit, canPrice }: { style: Style; canEdit: boolean; canPrice: boolean }) {
  const showResult = useToastResult();
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<ProductStatus>(style.status === "private" ? "draft" : style.status);
  const [, formAction, isPending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveProductEssentialsAction(style.id, prev, formData);
    showResult(result);
    if (result.success) {
      setDirty(false);
      if (formData.get("publish")) setStatus("active");
    }
    return result;
  }, initialState);

  // Closing the tab, and the links inside the admin, which the browser's own warning misses.
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank") return;
      if (!confirm(LEAVE)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  const colour = style.colorways[0];
  const box = PRODUCT_BOXES.find((b) => style.availableBoxTypes.includes(b.value))?.value ?? "box8";
  const [expired] = useState(() => Boolean(style.saleEndAt && new Date(style.saleEndAt).getTime() < Date.now()));
  const saleEnded = style.salePrice !== undefined && expired;

  return (
    <form onSubmit={keepFields(formAction)} onInput={() => setDirty(true)} className="max-w-5xl space-y-10">
      <Section title="Βασικά">
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField label="Όνομα" name="name" defaultValue={style.name} required disabled={!canEdit} />
          <TextField label="Κωδικός" name="styleNumber" defaultValue={style.styleNumber} required disabled={!canEdit} />
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <SelectField label="Κατηγορία" name="category" defaultValue={style.category} disabled={!canEdit} options={PRODUCT_CATEGORIES} />
          <SelectField label="Σεζόν" name="season" defaultValue={style.season} disabled={!canEdit} options={PRODUCT_SEASONS} />
          <TextField label="Χρώμα στα αγγλικά" name="colourName" defaultValue={colour?.name ?? ""} required disabled={!canEdit} />
          <div>
            <label htmlFor="colourSwatch" className="mb-1 block text-sm text-ink-soft">Δείγμα</label>
            <input id="colourSwatch" type="color" name="colourSwatch" defaultValue={colour?.swatch[0] ?? "#121212"} disabled={!canEdit} className="h-[38px] w-16 border border-stone-300 bg-white p-1" />
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm text-ink-soft">Κιβώτιο</legend>
          <div className="flex flex-wrap gap-6">
            {PRODUCT_BOXES.map((b) => (
              <label key={b.value} className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                <input type="radio" name="box" value={b.value} defaultChecked={box === b.value} disabled={!canEdit} className="h-4 w-4 accent-ink" />
                {b.label}
              </label>
            ))}
          </div>
        </fieldset>
      </Section>

      <Section title="Τιμές" note={canPrice ? "Χωρίς ΦΠΑ. Η χονδρική είναι η τιμή καταλόγου· η έκπτωση προπληρωμής αφαιρείται αυτόματα." : "Ο ρόλος σου δεν αλλάζει τιμές."}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <TextField label="Χονδρική (€)" name="basePrice" type="number" step="0.01" defaultValue={style.basePrice} required disabled={!canPrice} />
          <TextField label="Λιανική (€)" name="msrp" type="number" step="0.01" defaultValue={style.msrp} disabled={!canPrice} />
          <TextField label="Τιμή έκπτωσης (€)" name="salePrice" type="number" step="0.01" defaultValue={style.salePrice} placeholder="χωρίς έκπτωση" disabled={!canPrice} />
          <TextField label="Έκπτωση έως και" name="saleEndDay" type="date" defaultValue={athensDay(style.saleEndAt)} disabled={!canPrice} />
        </div>
        {saleEnded && (
          <p className="text-sm text-ink">
            Η έκπτωση έχει λήξει, οπότε ισχύει η κανονική χονδρική. Για νέα έκπτωση άλλαξε την ημερομηνία.
          </p>
        )}
      </Section>

      <Section title="Κείμενα" note="Οι Έλληνες πελάτες βλέπουν τα ελληνικά, όλοι οι άλλοι τα αγγλικά.">
        <div className="grid gap-8 lg:grid-cols-2">
          <Copy
            title="Ελληνικά"
            suffix="El"
            values={{ tagline: style.taglineEl ?? "", description: style.descriptionEl ?? "", features: style.featuresEl ?? [], materials: style.materialsEl ?? [], lastNote: style.lastNoteEl ?? "" }}
            disabled={!canEdit}
          />
          <Copy
            title="Αγγλικά"
            suffix=""
            values={{ tagline: style.tagline, description: style.description, features: style.features, materials: style.materials, lastNote: style.lastNote }}
            disabled={!canEdit}
          />
        </div>
      </Section>

      <Section title="Εμφάνιση">
        <div className="grid gap-2 sm:grid-cols-3">
          {PRODUCT_STATUSES.map((s) => (
            <label key={s.value} className="flex cursor-pointer items-start gap-3 border border-stone-300 bg-white p-3 has-[:checked]:border-ink">
              <input type="radio" name="status" value={s.value} checked={status === s.value} onChange={() => setStatus(s.value)} disabled={!canEdit} className="mt-1 h-4 w-4 accent-ink" />
              <span>
                <span className="block text-sm font-semibold text-ink">{s.label}</span>
                <span className="block text-sm text-ink-soft">{s.note}</span>
              </span>
            </label>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="newArrival" defaultChecked={style.newArrival} disabled={!canEdit} className="h-4 w-4 accent-ink" />
          Νέο μοντέλο: να φαίνεται στην αρχική σελίδα
        </label>
        <details>
          <summary className="cursor-pointer text-sm text-ink-soft hover:text-ink">Περισσότερα: βάρος, φύλο, σειρά στον κατάλογο</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <TextField label="Βάρος ζεύγους (γραμμάρια)" name="weightG" type="number" step="1" defaultValue={style.weightG} disabled={!canEdit} />
            <SelectField label="Φύλο" name="gender" defaultValue={style.gender} disabled={!canEdit} options={[{ value: "mens", label: "Ανδρικό" }, { value: "womens", label: "Γυναικείο" }, { value: "unisex", label: "Unisex" }]} />
            <div>
              <TextField label="Μπήκε στον κατάλογο" name="createdDay" type="date" defaultValue={style.createdAt.slice(0, 10)} disabled={!canEdit} />
              <p className="mt-1 text-xs text-ink-soft">Τα πιο πρόσφατα φαίνονται πρώτα.</p>
            </div>
          </div>
        </details>
      </Section>

      {(canEdit || canPrice) && (
        <div className="sticky bottom-0 z-10 -mx-6 flex flex-wrap items-center gap-3 border-t border-stone-300 bg-white/95 px-6 py-3 backdrop-blur lg:-mx-10 lg:px-10">
          <button type="submit" disabled={isPending} className="border border-ink bg-ink px-6 py-2.5 text-sm font-semibold text-white hover:bg-ink/85 disabled:opacity-50">
            {isPending ? "Αποθήκευση…" : "Αποθήκευση"}
          </button>
          {canEdit && style.status !== "active" && (
            <button type="submit" name="publish" value="1" disabled={isPending} className="border border-ink bg-white px-6 py-2.5 text-sm font-semibold text-ink hover:bg-stone-100 disabled:opacity-50">
              Αποθήκευση και δημοσίευση
            </button>
          )}
          {dirty && !isPending && <span className="text-sm text-ink-soft">Έχεις αλλαγές που δεν αποθηκεύτηκαν.</span>}
        </div>
      )}
    </form>
  );
}

/** One language's texts. The field names are the same in both, with "El" after the Greek ones. */
function Copy({
  title,
  suffix,
  values,
  disabled,
}: {
  title: string;
  suffix: "" | "El";
  values: { tagline: string; description: string; features: string[]; materials: string[]; lastNote: string };
  disabled: boolean;
}) {
  return (
    <div className="space-y-5">
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      <TextField label="Μία πρόταση" name={`tagline${suffix}`} defaultValue={values.tagline} disabled={disabled} />
      <div>
        <p className="mb-1 text-sm text-ink-soft">Περιγραφή</p>
        <RichTextEditor name={`description${suffix}`} label={`Περιγραφή, ${title}`} defaultValue={values.description} disabled={disabled} simple />
      </div>
      <TextAreaField label="Χαρακτηριστικά (ένα σε κάθε γραμμή)" name={`features${suffix}`} defaultValue={values.features.join("\n")} rows={4} disabled={disabled} />
      <TextField label="Υλικά (με κόμμα)" name={`materials${suffix}`} defaultValue={values.materials.join(", ")} disabled={disabled} />
      <TextAreaField label="Σχόλιο εκπροσώπου (φαίνεται στη σελίδα του προϊόντος)" name={`lastNote${suffix}`} defaultValue={values.lastNote} rows={2} disabled={disabled} />
    </div>
  );
}
