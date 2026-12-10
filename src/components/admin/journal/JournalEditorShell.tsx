"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { deleteJournalPostAction } from "@/lib/journalActions";
import { GeneralTab } from "@/components/admin/journal/GeneralTab";
import { ContentTab } from "@/components/admin/journal/ContentTab";
import { MediaTab } from "@/components/admin/journal/MediaTab";
import { SeoTab } from "@/components/admin/journal/SeoTab";
import { VisibilityTab } from "@/components/admin/journal/VisibilityTab";
import type { JournalPost } from "@/lib/types";

const TABS = ["Κείμενο", "Τίτλος", "Φωτογραφία", "Google", "Δημοσίευση"] as const;
const STATUS_EL = { draft: "Πρόχειρο", scheduled: "Προγραμματισμένο", published: "Δημοσιευμένο", archived: "Αρχειοθετημένο" };
type Tab = (typeof TABS)[number];

export function JournalEditorShell({ post, siteName }: { post: JournalPost; siteName: string }) {
  const [tab, setTab] = useState<Tab>("Κείμενο");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(() => {
      deleteJournalPostAction(post.id);
    });
  }

  return (
    <div>
      <div className="sticky top-0 z-20 -mx-6 border-b border-stone-300 bg-stone-50/95 px-6 pb-4 pt-2 backdrop-blur lg:-mx-10 lg:px-10">
        <nav className="pt-2 text-xs text-ink-soft">
          <Link href="/admin/journal" className="hover:text-ink">
            Άρθρα
          </Link>{" "}
          / {post.title}
        </nav>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold uppercase tracking-tight text-ink">{post.title}</h1>
            <p className="font-mono-tab mt-0.5 text-xs text-ink-soft">
              {STATUS_EL[post.status]}
              {post.featured && " · Προβεβλημένο"} · {post.category}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/journal/${post.slug}`}
              target="_blank"
              className="border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink hover:border-ink"
            >
              Προεπισκόπηση
            </Link>
            {confirmingDelete ? (
              <span className="flex items-center gap-2 border border-ember bg-ember-100 px-2 py-1 text-xs text-ember">
                Οριστική διαγραφή;
                <button type="button" onClick={handleDelete} disabled={isPending} className="font-semibold underline">
                  Ναι
                </button>
                <button type="button" onClick={() => setConfirmingDelete(false)} className="underline">
                  Άκυρο
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="border border-ember px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-ember hover:bg-ember-100"
              >
                Διαγραφή
              </button>
            )}
          </div>
        </div>

        <div role="tablist" className="scroll-thin mt-4 -mb-px flex gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              id={`tab-${t}`}
              role="tab"
              aria-selected={tab === t}
              aria-controls="journal-editor-tabpanel"
              onClick={() => setTab(t)}
              className={`whitespace-nowrap border-b-2 px-3 py-2 text-xs font-semibold uppercase tracking-wide transition-colors ${
                tab === t ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div id="journal-editor-tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="pt-6">
        {/* All five stay mounted, so switching tab doesn't lose unsaved text. */}
        <div hidden={tab !== "Κείμενο"}><ContentTab post={post} /></div>
        <div hidden={tab !== "Τίτλος"}><GeneralTab post={post} /></div>
        <div hidden={tab !== "Φωτογραφία"}><MediaTab post={post} /></div>
        <div hidden={tab !== "Google"}><SeoTab post={post} siteName={siteName} /></div>
        <div hidden={tab !== "Δημοσίευση"}><VisibilityTab post={post} /></div>
      </div>
    </div>
  );
}
