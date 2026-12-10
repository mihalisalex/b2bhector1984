"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToastResult } from "@/components/ui/ToastProvider";
import { deleteProductAction } from "@/lib/productActions";
import { categoryName } from "@/lib/productLabels";
import { ProductEssentials } from "@/components/admin/products/editor/ProductEssentials";
import { ProductPhotos } from "@/components/admin/products/editor/ProductPhotos";
import { SeoTab } from "@/components/admin/products/editor/SeoTab";
import type { ProductPermissionKey, Style } from "@/lib/types";
import type { StyleImage } from "@/lib/data/styleImages";

/**
 * One product on one page: photos, the form with its Save button, then search settings and
 * deletion folded at the bottom, where they can't be mistaken for part of the daily work.
 */
export function ProductEditorShell({
  style,
  siblings,
  images,
  permissions,
  slugHistory,
  commerceIndexable,
  hiddenBecause,
  justCreated,
  openSeo,
}: {
  style: Style;
  /** The same model's other colours. */
  siblings: { id: string; colour: string; swatch: string }[];
  images: StyleImage[];
  permissions: Record<ProductPermissionKey, boolean>;
  slugHistory: { slug: string; isCurrent: boolean; createdAt: string }[];
  commerceIndexable: boolean;
  /** Why buyers don't see it, or undefined when they do. */
  hiddenBecause?: string;
  justCreated?: "style" | "colour";
  openSeo: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const showResult = useToastResult();
  const router = useRouter();

  function handleDelete() {
    if (!confirm(`Οριστική διαγραφή του «${style.name}»; Φεύγουν και οι φωτογραφίες του και δεν αναιρείται.`)) return;
    startTransition(async () => {
      const result = await deleteProductAction(style.id);
      showResult(result);
      if (!result.error) router.push("/admin/products");
    });
  }

  return (
    <div>
      <nav className="text-sm text-ink-soft">
        <Link href="/admin/products" className="hover:text-ink">← Όλα τα προϊόντα</Link>
      </nav>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink">{style.name}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {style.styleNumber} · {categoryName(style.category)}
          </p>
          {hiddenBecause ? (
            <p className="mt-2 text-sm text-ember">Δεν το βλέπουν οι πελάτες: {hiddenBecause}</p>
          ) : (
            <p className="mt-2 text-sm text-positive">Το βλέπουν οι πελάτες.</p>
          )}
        </div>
        {!hiddenBecause && (
          <Link href={`/product/${style.slug}`} target="_blank" className="border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-ink hover:border-ink">
            Δες το στο site
          </Link>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {siblings.length > 1 &&
          siblings.map((s) => {
            const chip = (
              <>
                <span className="h-3.5 w-3.5 rounded-full border border-stone-300" style={{ background: s.swatch }} />
                {s.colour}
              </>
            );
            return s.id === style.id ? (
              <span key={s.id} aria-current="page" className="flex items-center gap-2 border border-ink bg-white px-3 py-1.5 text-sm font-semibold text-ink">
                {chip}
              </span>
            ) : (
              <Link key={s.id} href={`/admin/products/${s.id}`} className="flex items-center gap-2 border border-stone-300 bg-white px-3 py-1.5 text-sm text-ink hover:border-ink">
                {chip}
              </Link>
            );
          })}
        {permissions["products.create"] && (
          <Link href={`/admin/products/new?from=${style.id}`} className="border border-dashed border-stone-300 px-3 py-1.5 text-sm text-ink hover:border-ink">
            + Νέο χρώμα
          </Link>
        )}
      </div>

      {justCreated && style.status === "draft" && (
        <p className="mt-6 border border-ink bg-stone-100 px-4 py-3 text-sm text-ink">
          {justCreated === "colour"
            ? "Έτοιμο. Ανέβασε τις φωτογραφίες, δες μήπως τα κείμενα γράφουν το παλιό χρώμα και πάτα «Αποθήκευση και δημοσίευση»."
            : "Έτοιμο. Ανέβασε τις φωτογραφίες, γράψε τα κείμενα και πάτα «Αποθήκευση και δημοσίευση»."}
        </p>
      )}

      <section className="mt-8 max-w-5xl pb-10">
        <h2 className="mb-4 font-display text-2xl text-ink">Φωτογραφίες</h2>
        <ProductPhotos styleId={style.id} images={images} canEdit={permissions["products.edit"]} />
      </section>

      <ProductEssentials style={style} canEdit={permissions["products.edit"]} canPrice={permissions["products.pricing"]} />

      <details open={openSeo} className="mt-12 border-t border-stone-300 pt-6">
        <summary className="cursor-pointer font-display text-2xl text-ink">Google</summary>
        <p className="mb-6 mt-1 text-sm text-ink-soft">
          Γεμίζει μόνο του. Άλλαξέ το μόνο αν θέλεις άλλο τίτλο ή περιγραφή στην αναζήτηση. Έχει δικό του κουμπί.
        </p>
        <SeoTab style={style} images={images} slugHistory={slugHistory} commerceIndexable={commerceIndexable} canEdit={permissions["products.seo"]} />
      </details>

      {permissions["products.delete"] && (
        <div className="mt-12 border-t border-stone-300 pt-6">
          <button type="button" onClick={handleDelete} disabled={isPending} className="text-sm text-ember underline-offset-4 hover:underline disabled:opacity-50">
            Οριστική διαγραφή προϊόντος
          </button>
          <p className="mt-1 text-sm text-ink-soft">Αν απλώς σταμάτησες να το πουλάς, βάλε «Αποσύρθηκε» πιο πάνω.</p>
        </div>
      )}
    </div>
  );
}
