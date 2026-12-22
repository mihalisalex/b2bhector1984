"use client";

import { keepFields } from "@/lib/keepFields";
import { useActionState, useEffect, useState, useTransition } from "react";
import { resetEntityMetaAction, updateEntityMetaAction } from "@/lib/seoActions";
import { useToastResult } from "@/components/ui/ToastProvider";
import { SelectField, TextAreaField, TextField } from "@/components/admin/products/editor/FormField";
import { SerpPreview, SocialPreview } from "@/components/admin/seo/SeoPreviews";
import type { FormState } from "@/lib/actions";
import { LOCALE_NAME, type Locale } from "@/i18n/config";
import type { SeoEntityMeta } from "@/lib/data/seoEntityMeta";

const initialState: FormState = {};

type Defaults = { title: string; description: string };

export interface EntityTarget {
  path: string;
  label: string;
  /** What ships when no override is set, where known — shown as placeholder text, not as a value. */
  defaults: Partial<Record<Locale, Defaults>>;
}

export interface EntityGroup {
  heading: string;
  targets: EntityTarget[];
}

/** Greek first: it is the main site. */
const LANGUAGES: Locale[] = ["el", "en", "de", "fr"];

export function EntitySeoEditor({
  groups,
  overrides,
  canEdit,
  initialPath,
}: {
  groups: EntityGroup[];
  /** Keyed `page:path:locale`. */
  overrides: Record<string, SeoEntityMeta>;
  canEdit: boolean;
  initialPath?: string;
}) {
  const allTargets = groups.flatMap((group) => group.targets);
  const [activePath, setActivePath] = useState(initialPath);
  const [locale, setLocale] = useState<Locale>("el");
  const active = allTargets.find((target) => target.path === activePath) ?? allTargets[0];
  const overrideFor = (path: string) => overrides[`page:${path}:${locale}`];
  const override = overrideFor(active.path);

  return (
    <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
      <nav className="space-y-6" aria-label="Σελίδες">
        {groups.map((group) => (
          <div key={group.heading}>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{group.heading}</h2>
            <ul className="mt-2 space-y-0.5">
              {group.targets.map((target) => {
                const current = target === active;
                return (
                  <li key={target.path}>
                    <button
                      type="button"
                      onClick={() => setActivePath(target.path)}
                      aria-current={current ? "true" : undefined}
                      className={`flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-sm transition-colors ${
                        current ? "bg-ink text-white" : "text-ink hover:bg-stone-100"
                      }`}
                    >
                      <span className="truncate">{target.label}</span>
                      {overrideFor(target.path) && (
                        <span
                          title="Έχει δικά σου κείμενα"
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${current ? "bg-white" : "bg-signal"}`}
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div>
        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Γλώσσα">
          {LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLocale(l)}
              aria-pressed={l === locale}
              className={`border px-3 py-1.5 text-sm ${l === locale ? "border-ink bg-ink text-white" : "border-stone-300 bg-white text-ink hover:border-ink"}`}
            >
              {LOCALE_NAME[l]}
            </button>
          ))}
        </div>
        {/* Remounted per page and language, and after a reset, so no field keeps the previous one's text. */}
        <EntityForm key={`${active.path}:${locale}:${override ? "own" : "default"}`} target={active} locale={locale} override={override} canEdit={canEdit} />
      </div>
    </div>
  );
}

function EntityForm({
  target,
  locale,
  override,
  canEdit,
}: {
  target: EntityTarget;
  locale: Locale;
  override?: SeoEntityMeta;
  canEdit: boolean;
}) {
  const defaults = target.defaults[locale];
  const action = updateEntityMetaAction.bind(null, "page", target.path, locale);
  const [state, formAction, isPending] = useActionState(action, initialState);
  const showResult = useToastResult();
  useEffect(() => {
    if (state.error || state.success) showResult(state);
  }, [state, showResult]);

  // Live preview state. Falls back to the shipped default so the preview shows
  // what visitors will actually see, not an empty card.
  const [title, setTitle] = useState(override?.seoTitle ?? "");
  const [description, setDescription] = useState(override?.metaDescription ?? "");
  const [ogImage, setOgImage] = useState(override?.ogImageUrl ?? "");

  const effectiveTitle = title.trim() || defaults?.title || target.label;
  const effectiveDescription = description.trim() || defaults?.description || "Η περιγραφή που έχει ήδη η σελίδα.";

  return (
    <form onSubmit={keepFields(formAction)} className="max-w-3xl space-y-5">
      <header className="border-b border-stone-300 pb-4">
        <h2 className="font-display text-lg font-bold uppercase tracking-tight text-ink">{target.label}</h2>
        <p className="mt-1 font-mono-tab text-xs text-ink-soft">{target.path}</p>
      </header>

      <div>
        <label htmlFor="seoTitle" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-soft">
          Τίτλος SEO
        </label>
        <input
          id="seoTitle"
          name="seoTitle"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={defaults?.title}
          disabled={!canEdit}
          className="w-full border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-signal disabled:bg-stone-100"
        />
        <p className="mt-1 text-xs text-ink-soft">
          Άφησέ το κενό για την προεπιλογή.
        </p>
      </div>

      <div>
        <label
          htmlFor="metaDescription"
          className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-soft"
        >
          Περιγραφή SEO
        </label>
        <textarea
          id="metaDescription"
          name="metaDescription"
          rows={3}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={defaults?.description}
          disabled={!canEdit}
          className="w-full border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-signal disabled:bg-stone-100"
        />
      </div>

      <SerpPreview title={effectiveTitle} description={effectiveDescription} path={target.path} />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Βασική λέξη-κλειδί" name="focusKeyword" defaultValue={override?.focusKeyword} disabled={!canEdit} />
        <TextField
          label="Δευτερεύουσες λέξεις-κλειδιά (με κόμμα)"
          name="secondaryKeywords"
          defaultValue={override?.secondaryKeywords.join(", ")}
          disabled={!canEdit}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Canonical URL"
          name="canonicalUrl"
          defaultValue={override?.canonicalUrl}
          disabled={!canEdit}
          placeholder={target.path}
        />
        <SelectField
          label="Αναζητήσεις (robots)"
          name="robots"
          defaultValue={override?.robots ?? "index,follow"}
          disabled={!canEdit}
          options={[
            { value: "index,follow", label: "Εμφάνιση στις αναζητήσεις" },
            { value: "noindex,follow", label: "Χωρίς εμφάνιση" },
            { value: "index,nofollow", label: "Εμφάνιση, χωρίς τα links της" },
            { value: "noindex,nofollow", label: "Χωρίς εμφάνιση, χωρίς τα links της" },
          ]}
        />
      </div>

      <fieldset className="space-y-4 border border-stone-300 bg-white p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">Κοινοποίηση (Open Graph)</legend>
        <TextField label="Τίτλος κοινοποίησης" name="ogTitle" defaultValue={override?.ogTitle} disabled={!canEdit} placeholder={effectiveTitle} />
        <TextAreaField label="Περιγραφή κοινοποίησης" name="ogDescription" defaultValue={override?.ogDescription} rows={2} disabled={!canEdit} />
        <div>
          <label htmlFor="ogImageUrl" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-soft">
            Φωτογραφία κοινοποίησης (URL)
          </label>
          <input
            id="ogImageUrl"
            name="ogImageUrl"
            value={ogImage}
            onChange={(event) => setOgImage(event.target.value)}
            disabled={!canEdit}
            className="w-full border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus-visible:border-signal disabled:bg-stone-100"
          />
        </div>
      </fieldset>

      <fieldset className="space-y-4 border border-stone-300 bg-white p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">X / Twitter</legend>
        <p className="text-xs text-ink-soft">Άφησέ το κενό για τις τιμές Open Graph.</p>
        <TextField label="Τίτλος για X" name="twitterTitle" defaultValue={override?.twitterTitle} disabled={!canEdit} />
        <TextAreaField label="Περιγραφή για X" name="twitterDescription" defaultValue={override?.twitterDescription} rows={2} disabled={!canEdit} />
        <TextField label="Φωτογραφία για X (URL)" name="twitterImageUrl" defaultValue={override?.twitterImageUrl} disabled={!canEdit} />
        <SelectField
          label="Τύπος κάρτας"
          name="twitterCard"
          defaultValue={override?.twitterCard ?? "summary_large_image"}
          disabled={!canEdit}
          options={[
            { value: "summary_large_image", label: "Μεγάλη φωτογραφία" },
            { value: "summary", label: "Μικρή φωτογραφία" },
          ]}
        />
      </fieldset>

      <SocialPreview
        network="Open Graph"
        title={override?.ogTitle || effectiveTitle}
        description={override?.ogDescription || effectiveDescription}
        imageUrl={ogImage || undefined}
      />

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isPending}
            className="border border-ink bg-ink px-5 py-2 text-xs font-semibold uppercase tracking-wide text-white hover:bg-ink/85 disabled:opacity-50"
          >
            {isPending ? "Αποθήκευση…" : "Αποθήκευση"}
          </button>
          {override && <ResetButton path={target.path} locale={locale} label={target.label} />}
        </div>
      )}
    </form>
  );
}

/** A plain button, not a form: it sits inside the editor's own form. */
function ResetButton({ path, locale, label }: { path: string; locale: Locale; label: string }) {
  const [isPending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        if (!window.confirm(`Να σβηστούν τα δικά σου κείμενα SEO για «${label}» (${LOCALE_NAME[locale]});`)) return;
        startTransition(() => resetEntityMetaAction("page", path, locale));
      }}
      className="text-xs text-ember underline underline-offset-2 disabled:opacity-50"
    >
      Επαναφορά
    </button>
  );
}
