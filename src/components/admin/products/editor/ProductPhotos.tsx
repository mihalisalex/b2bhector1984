"use client";

import { useRef, useState, useTransition } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { campaignImageUrl } from "@/lib/campaignEmail";
import { useToastResult } from "@/components/ui/ToastProvider";
import {
  createProductImageUploadUrlAction,
  finalizeProductImageUploadAction,
  setPrimaryProductImageAction,
  deleteProductImageAction,
} from "@/lib/productActions";
import type { FormState } from "@/lib/actions";
import type { StyleImage } from "@/lib/data/styleImages";

/**
 * The product's photos. Picking or dropping files uploads them at once, several together; each
 * one saves itself, so nothing here waits for the Save button below.
 */
export function ProductPhotos({ styleId, images, canEdit }: { styleId: string; images: StyleImage[]; canEdit: boolean }) {
  const [progress, setProgress] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const showResult = useToastResult();
  const busy = isPending || progress !== null;

  async function uploadOne(file: File): Promise<string | undefined> {
    const target = await createProductImageUploadUrlAction(styleId, file.name);
    if ("error" in target) return target.error;
    const { error } = await supabaseBrowser.storage.from(target.bucket).uploadToSignedUrl(target.path, target.token, file, {
      contentType: file.type || "application/octet-stream",
      cacheControl: "31536000",
    });
    if (error) return "Η φωτογραφία δεν ανέβηκε. Δοκίμασε ξανά.";
    return (await finalizeProductImageUploadAction(styleId, target.path)).error;
  }

  async function upload(files: File[]) {
    if (busy || files.length === 0) return;
    let failed: string | undefined;
    let done = 0;
    // One at a time: the first photo of a product becomes its main one.
    for (const [i, file] of files.entries()) {
      setProgress(`Ανεβαίνει ${i + 1} από ${files.length}…`);
      try {
        const error = await uploadOne(file);
        if (error) failed ??= `${file.name}: ${error}`;
        else done++;
      } catch {
        failed ??= `${file.name}: η φωτογραφία δεν ανέβηκε. Δοκίμασε ξανά.`;
      }
    }
    setProgress(null);
    if (inputRef.current) inputRef.current.value = "";
    showResult(failed ? { error: failed } : { success: done === 1 ? "Η φωτογραφία ανέβηκε." : `Ανέβηκαν ${done} φωτογραφίες.` });
  }

  function run(action: (prev: FormState, data: FormData) => Promise<FormState>, imageId: string) {
    const data = new FormData();
    data.set("styleId", styleId);
    data.set("imageId", imageId);
    startTransition(async () => showResult(await action({}, data)));
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {images.map((image) => (
        <div key={image.id}>
          <div className="relative aspect-square overflow-hidden bg-stone-100">
            {/* eslint-disable-next-line @next/next/no-img-element -- our own resizer, see /api/img */}
            <img src={campaignImageUrl(image.publicUrl, 560)} alt={image.altText} loading="lazy" className="h-full w-full object-cover" />
            {image.isPrimary && <span className="absolute left-2 top-2 bg-ink px-2 py-1 text-xs text-white">Κύρια</span>}
          </div>
          {canEdit && (
            <div className="mt-2 flex min-h-6 items-center justify-between gap-2 text-sm">
              {image.isPrimary ? (
                <span />
              ) : (
                <button type="button" disabled={busy} onClick={() => run(setPrimaryProductImageAction, image.id)} className="text-ink underline-offset-4 hover:underline disabled:opacity-50">
                  Κάνε την κύρια
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (confirm("Να διαγραφεί αυτή η φωτογραφία; Δεν αναιρείται.")) run(deleteProductImageAction, image.id);
                }}
                className="text-ember underline-offset-4 hover:underline disabled:opacity-50"
              >
                Διαγραφή
              </button>
            </div>
          )}
        </div>
      ))}
      {canEdit && (
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void upload(Array.from(e.dataTransfer.files));
          }}
          className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 border border-dashed px-4 text-center has-[:focus-visible]:border-ink ${
            dragging ? "border-ink bg-stone-200" : "border-stone-300 bg-white hover:border-ink"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            // Not image/*: naming the formats makes an iPhone hand over a JPEG instead of a HEIC.
            accept=".jpg,.jpeg,.png,.webp"
            disabled={busy}
            onChange={(e) => void upload(Array.from(e.target.files ?? []))}
            className="sr-only"
          />
          <span className="text-sm font-semibold text-ink">{progress ?? "Πρόσθεσε φωτογραφίες"}</span>
          {!progress && <span className="text-xs text-ink-soft">Πάτα ή σύρε εδώ όσες θέλεις</span>}
        </label>
      )}
      {images.length === 0 && !canEdit && <p className="text-sm text-ink-soft">Δεν έχει φωτογραφία ακόμα.</p>}
    </div>
  );
}
