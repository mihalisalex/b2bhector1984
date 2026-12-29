import Image from "next/image";
import { getHomepageHero } from "@/lib/data/siteContent";
import {
  updateHomepageHeroAction,
  createHeroImageUploadUrlAction,
  finalizeHeroImageUploadAction,
} from "@/lib/adminActions";
import { isWhatsAppConfigured } from "@/lib/whatsapp";
import { originForLocale } from "@/i18n/domains";
import { getAllStylesForAdmin } from "@/lib/data/styles";
import { getAvailableBoxTypes } from "@/lib/data/boxTypes";
import { isSeasonOpenFor } from "@/lib/data/seasonSettings";
import { FirstOrderForm } from "@/components/admin/FirstOrderForm";
import { ImageUploadForm } from "@/components/admin/ImageUploadForm";

export default async function AdminContentPage() {
  const [hero, allStyles] = await Promise.all([getHomepageHero(), getAllStylesForAdmin()]);
  const firstOrderShoes = await Promise.all(
    allStyles
      .filter((s) => s.status === "active")
      .map(async (s) => ({
        id: s.id,
        name: s.name,
        imageUrl: s.primaryImageUrl,
        pairs: getAvailableBoxTypes(s)[0].totalPairs,
        closed: !(await isSeasonOpenFor(s.season)),
      })),
  );
  // Every Greek hero field, not just the headline — a hero with Greek copy and an English
  // button reads worse than one that is consistently English, so "complete" means all five.
  const heroGreekComplete = [
    hero.eyebrowEl,
    hero.headingEl,
    hero.bodyEl,
    hero.primaryCtaLabelEl,
    hero.secondaryCtaLabelEl,
  ].every((v) => v.trim().length > 0);
  const whatsappEnabled = isWhatsAppConfigured();

  return (
    <div>
      <h1 className="font-display border-b border-stone-300 pb-6 text-2xl font-bold uppercase tracking-tight text-ink">
        Αρχική σελίδα
      </h1>
      <p className="mt-2 text-sm text-ink-soft">Φωτογραφία και κείμενα της αρχικής σελίδας.</p>

      <div className="mt-6 max-w-xl border border-stone-300 bg-stone-100 p-4 text-xs leading-relaxed text-ink-soft">
        <p className="font-semibold uppercase tracking-wide text-ink">Σημείωση: διαστάσεις φωτογραφιών αρχικής</p>
        <p className="mt-2">
          Οι φωτογραφίες της αρχικής μπαίνουν σε πλαίσια με σταθερές διαστάσεις ανά οθόνη, όχι στις αναλογίες της ίδιας της φωτογραφίας. Διάλεξε φωτογραφίες που κόβονται καλά σε αυτά:
        </p>
        <p className="mt-2 font-mono-tab">
          Κεντρική φωτογραφία, ελάχιστο ύψος: 520px (κινητό) · 560px (≥640px) · 640px (≥1024px) · 720px (≥1536px). Ψηλώνει μόνη της αν το κείμενο θέλει χώρο και δεν το κόβει ποτέ.
        </p>
        <p className="mt-1 font-mono-tab">
          Φωτογραφία σεζόν, αναλογία: 4:3 (κινητό/tablet) · 3:2 (≥1024px).
        </p>
      </div>

      <section className="mt-8">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Κεντρική φωτογραφία</h2>
        <div className="relative mt-3 aspect-[21/9] w-full max-w-xl overflow-hidden border border-stone-300 bg-ink">
          <Image
            src={hero.heroImageUrl}
            alt="Κεντρική φωτογραφία της αρχικής"
            fill
            sizes="(min-width: 1024px) 576px, 100vw"
            className="object-cover"
          />
        </div>
        <ImageUploadForm
          createUploadTarget={createHeroImageUploadUrlAction}
          finalizeUpload={finalizeHeroImageUploadAction}
          buttonLabel="Αλλαγή φωτογραφίας"
        />
      </section>

      <section className="mt-10 max-w-xl">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Κείμενα αρχικής</h2>
        <form action={updateHomepageHeroAction} className="mt-3 space-y-5">
          <div className="border border-stone-300 bg-stone-100 p-4">
            <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
              <input type="checkbox" name="announcementEnabled" defaultChecked={hero.announcementEnabled} className="h-4 w-4 accent-ink" />
              Γραμμή ανακοίνωσης
            </label>
            <p className="mt-0.5 text-[11px] font-normal normal-case tracking-normal text-ink-soft/70">
              Η γραμμή πάνω από το λογότυπο, στην αρχική και στον κατάλογο. Ξετσεκαρισμένη δεν φαίνεται. Για την πρώτη παραγγελία βάλε στο «Οδηγεί στο» το /first-order: τότε προστίθεται μόνο του το «Δείτε εδώ τι προτείνουμε» και κρύβεται σε όποιον έχει ήδη παραγγείλει.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Field label="Κείμενο, αγγλικά">
                <input
                  type="text"
                  name="announcementText"
                  defaultValue={hero.announcementText}
                  placeholder="Summer 2027 Collection is Live Now"
                  className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
                />
              </Field>
              <Field label="Κείμενο, ελληνικά" hint="Κενό δείχνει τα αγγλικά.">
                <input
                  type="text"
                  name="announcementTextEl"
                  defaultValue={hero.announcementTextEl}
                  lang="el"
                  placeholder="Δεν έχει συμπληρωθεί"
                  className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
                />
              </Field>
            </div>
            <Field label="Οδηγεί στο">
              <input
                type="text"
                name="announcementHref"
                defaultValue={hero.announcementHref}
                placeholder="/catalogue"
                className="w-full max-w-[240px] border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>
            <Field label="Χρώμα γραμμής">
              <select
                name="announcementColor"
                defaultValue={hero.announcementColor}
                className="w-full max-w-[180px] border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              >
                <option value="black">Μαύρο</option>
                <option value="burgundy">Μπορντό</option>
              </select>
            </Field>
          </div>

          <div className="border border-stone-300 bg-stone-100 p-4">
            <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
              <input type="checkbox" name="orderPulseEnabled" defaultChecked={hero.orderPulseEnabled} className="h-4 w-4 accent-ink" />
              Λωρίδα πρόσφατων παραγγελιών
            </label>
            <p className="mt-0.5 text-[11px] font-normal normal-case tracking-normal text-ink-soft/70">
              Η σκούρα λωρίδα με τις σημερινές παραγγελίες και το μοντέλο του μήνα. Κρύβεται μόνη της όταν δεν υπάρχει κίνηση.
            </p>
          </div>

          {/*
            English and Greek side by side. Greek fields are deliberately NOT `required`:
            an empty Greek hero is a valid, expected state (it falls back to English), and
            marking them required would block every save of the English copy until the
            Greek exists. The banner below is what keeps the gap visible instead.
          */}
          {!heroGreekComplete && (
            <p className="border border-signal bg-signal/10 px-3 py-2 text-xs font-semibold text-signal">
              Τα ελληνικά της αρχικής δεν είναι πλήρη: το {new URL(originForLocale("el")).host} δείχνει τα αγγλικά παρακάτω μέχρι να συμπληρωθούν όλα τα ελληνικά πεδία.
            </p>
          )}

          <div className="grid grid-cols-1 gap-x-4 gap-y-4 lg:grid-cols-2">
            <Field label="Μικρή γραμμή, αγγλικά">
              <input
                type="text"
                name="eyebrow"
                defaultValue={hero.eyebrow}
                required
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>
            <Field label="Μικρή γραμμή, ελληνικά">
              <input
                type="text"
                name="eyebrowEl"
                defaultValue={hero.eyebrowEl}
                lang="el"
                placeholder="Δεν έχει συμπληρωθεί"
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>

            <Field label="Τίτλος, αγγλικά" hint="Κάθε γραμμή εδώ είναι και γραμμή στο site.">
              <textarea
                name="heading"
                defaultValue={hero.heading}
                required
                rows={3}
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>
            <Field label="Τίτλος, ελληνικά" hint="Κάθε γραμμή εδώ είναι και γραμμή στο site.">
              <textarea
                name="headingEl"
                defaultValue={hero.headingEl}
                lang="el"
                rows={3}
                placeholder="Δεν έχει συμπληρωθεί"
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>

            <Field label="Κείμενο, αγγλικά">
              <textarea
                name="body"
                defaultValue={hero.body}
                required
                rows={3}
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>
            <Field label="Κείμενο, ελληνικά">
              <textarea
                name="bodyEl"
                defaultValue={hero.bodyEl}
                lang="el"
                rows={3}
                placeholder="Δεν έχει συμπληρωθεί"
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>

            <Field label="Κύριο κουμπί, αγγλικά">
              <input
                type="text"
                name="primaryCtaLabel"
                defaultValue={hero.primaryCtaLabel}
                required
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>
            <Field label="Κύριο κουμπί, ελληνικά">
              <input
                type="text"
                name="primaryCtaLabelEl"
                defaultValue={hero.primaryCtaLabelEl}
                lang="el"
                placeholder="Δεν έχει συμπληρωθεί"
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>

            <Field label="Δεύτερο κουμπί, αγγλικά">
              <input
                type="text"
                name="secondaryCtaLabel"
                defaultValue={hero.secondaryCtaLabel}
                required
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>
            <Field label="Δεύτερο κουμπί, ελληνικά">
              <input
                type="text"
                name="secondaryCtaLabelEl"
                defaultValue={hero.secondaryCtaLabelEl}
                lang="el"
                placeholder="Δεν έχει συμπληρωθεί"
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>
          </div>

          {/* The two links are shared, not duplicated per language: they are routes, and
              each domain serves the same page at the same path. */}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Link κύριου κουμπιού" hint="Ίδιο και στις δύο γλώσσες.">
              <input
                type="text"
                name="primaryCtaHref"
                defaultValue={hero.primaryCtaHref}
                required
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>
            <Field label="Link δεύτερου κουμπιού" hint="Ίδιο και στις δύο γλώσσες.">
              <input
                type="text"
                name="secondaryCtaHref"
                defaultValue={hero.secondaryCtaHref}
                required
                className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
              />
            </Field>
          </div>

          <Field
            label="Ανώτατος χρόνος παράδοσης (ημέρες)"
            hint="Ο χρόνος παραγωγής που βλέπουν οι πελάτες στο site και στα emails."
          >
            <input
              type="number"
              name="productionLeadTimeDays"
              defaultValue={hero.productionLeadTimeDays}
              min={1}
              required
              className="w-32 border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
            />
          </Field>

          <Field
            label="Μήνυμα παραγγελίας WhatsApp: κλείσιμο"
            hint="Η τελευταία γραμμή στο αυτόματο WhatsApp που παίρνει ο πελάτης με την παραγγελία του."
          >
            {/* Whether WhatsApp is actually wired up is invisible from inside the app — the send
                path just logs a warning and no-ops — so an admin could edit this note for months
                without knowing no message ever goes out. Stating it here is the only place the
                deployment's real configuration is visible without shell access. */}
            {whatsappEnabled ? (
              <p className="mb-2 inline-block border border-positive/40 bg-positive-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-positive">
                Το WhatsApp είναι συνδεδεμένο: στέλνεται αυτή η σημείωση
              </p>
            ) : (
              <p className="mb-2 border border-court/50 bg-court-100 px-3 py-2 text-xs text-ink">
                <strong className="font-semibold uppercase tracking-wide">Δεν είναι συνδεδεμένο.</strong>{" "}
                Οι πελάτες παίρνουν την επιβεβαίωση μόνο με email.
              </p>
            )}
            <textarea
              name="whatsappClosingNote"
              defaultValue={hero.whatsappClosingNote}
              rows={2}
              className="w-full border border-stone-300 bg-white px-3 py-2 text-sm text-ink"
            />
          </Field>

          <button
            type="submit"
            className="border border-ink bg-ink px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white hover:bg-ink/85"
          >
            Αποθήκευση αλλαγών
          </button>
        </form>
      </section>

      <section id="first-order" className="mt-12 max-w-5xl">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Πρόταση για πρώτη παραγγελία</h2>
        <p className="mt-2 text-sm text-ink-soft">
          Τα παπούτσια στη σελίδα «Η πρώτη σας παραγγελία», ένα κιβώτιο από το καθένα. Πάτα τα με τη σειρά που θέλεις να φαίνονται.
        </p>
        <FirstOrderForm list="main" chosen={hero.firstOrderStyleIds} shoes={firstOrderShoes} />
        <details className="mt-6 border-t border-stone-300 pt-5">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Προαιρετικά ({hero.firstOrderOptionalIds.length})</summary>
          <p className="mt-2 text-sm text-ink-soft">Φαίνονται πιο κάτω στην ίδια σελίδα. Δεν μπαίνουν στο σύνολο ούτε στο κουμπί, ο πελάτης τα προσθέτει ένα ένα.</p>
          <FirstOrderForm list="optional" chosen={hero.firstOrderOptionalIds} shoes={firstOrderShoes} />
        </details>
      </section>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</span>
      {hint && <span className="mt-0.5 block text-[11px] font-normal normal-case tracking-normal text-ink-soft/70">{hint}</span>}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}
