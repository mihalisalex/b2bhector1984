import { notFound } from "next/navigation";
import { getStyleDetailForAdmin } from "@/lib/data/productAdmin";
import { getAllStylesForAdmin } from "@/lib/data/styles";
import { listImagesForStyle } from "@/lib/data/styleImages";
import { listSlugHistory } from "@/lib/data/seoRedirects";
import { getSeoSettings } from "@/lib/data/seoSettings";
import { isSeasonOpenFor } from "@/lib/data/seasonSettings";
import { getCurrentAccount } from "@/lib/session";
import { hasPermission, PRODUCT_PERMISSION_KEYS } from "@/lib/data/permissions";
import { modelSiblings } from "@/lib/modelColours";
import { ProductEditorShell } from "@/components/admin/products/editor/ProductEditorShell";
import type { ProductPermissionKey } from "@/lib/types";

export const metadata = { title: "Προϊόν — Admin" };

export default async function ProductEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; new?: string }>;
}) {
  const [{ id }, { tab, new: created }] = await Promise.all([params, searchParams]);
  const style = await getStyleDetailForAdmin(id);
  if (!style) notFound();

  const [allStyles, images, slugHistory, seoSettings, seasonOpen, account] = await Promise.all([
    getAllStylesForAdmin(),
    listImagesForStyle(id),
    listSlugHistory(id),
    getSeoSettings(),
    isSeasonOpenFor(style.season),
    getCurrentAccount(),
  ]);

  const permissionEntries = await Promise.all(
    PRODUCT_PERMISSION_KEYS.map(async (key) => [key, await hasPermission(account?.adminRole, key)] as const),
  );

  const hiddenBecause =
    style.status === "archived"
      ? "έχει αποσυρθεί."
      : style.status !== "active"
        ? "είναι πρόχειρο."
        : style.colorways.length === 0
          ? "δεν έχει χρώμα."
          : !seasonOpen
            ? `η ${style.season === "winter" ? "χειμερινή" : "καλοκαιρινή"} σεζόν είναι κλειστή.`
            : undefined;

  return (
    <ProductEditorShell
      // A different product is a different form: without this, jumping between colours would carry
      // one product's unsaved text into the other.
      key={style.id}
      style={style}
      siblings={modelSiblings(style, allStyles.filter((s) => s.status !== "archived" || s.id === id)).map((s) => ({
        id: s.id,
        colour: s.colorways[0]?.name ?? s.styleNumber,
        swatch: s.colorways[0]?.swatch[0] ?? "#ffffff",
      }))}
      images={images}
      permissions={Object.fromEntries(permissionEntries) as Record<ProductPermissionKey, boolean>}
      slugHistory={slugHistory}
      commerceIndexable={seoSettings.commerceIndexable}
      hiddenBecause={hiddenBecause}
      justCreated={created === "colour" || created === "style" ? created : undefined}
      // The SEO pages link here with ?tab=seo.
      openSeo={tab === "seo"}
    />
  );
}
