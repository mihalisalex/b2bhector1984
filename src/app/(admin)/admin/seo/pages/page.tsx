import { getCurrentAccount } from "@/lib/session";
import { hasPermission } from "@/lib/data/permissions";
import { getAllEntityMeta } from "@/lib/data/seoEntityMeta";
import { CATEGORY_PAGES } from "@/lib/categoryPages";
import { PUBLIC_PAGES } from "@/lib/seoRoutes";
import { LOCALES } from "@/i18n/config";
import { EntitySeoEditor, type EntityGroup } from "@/components/admin/seo/EntitySeoEditor";

export default async function SeoPagesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [{ page }, overrides, account] = await Promise.all([searchParams, getAllEntityMeta(), getCurrentAccount()]);
  const canEdit = await hasPermission(account?.adminRole, "products.seo");

  const groups: EntityGroup[] = [
    {
      heading: "Βασικές σελίδες",
      targets: PUBLIC_PAGES.map((p) => ({
        path: p.path,
        label: p.label,
        // The shipped texts live in each page's own code; only the English ones are listed.
        defaults: { en: { title: p.defaultTitle, description: p.defaultDescription } },
      })),
    },
    {
      heading: "Κατηγορίες",
      targets: CATEGORY_PAGES.map((p) => ({
        path: `/collections/${p.slug}`,
        label: p.copy.el.label,
        defaults: Object.fromEntries(LOCALES.map((l) => [l, { title: p.copy[l].title, description: p.copy[l].description }])),
      })),
    },
  ];

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-ink-soft">
        Ο τίτλος και η περιγραφή που δείχνει η Google για κάθε σελίδα, ξεχωριστά σε κάθε γλώσσα. Άφησε ένα πεδίο
        κενό για να μείνει το κείμενο της σελίδας. Η τελεία δίπλα σε μια σελίδα σημαίνει ότι έχει δικά σου κείμενα
        σε αυτή τη γλώσσα.
      </p>

      <EntitySeoEditor groups={groups} overrides={Object.fromEntries(overrides)} canEdit={canEdit} initialPath={page} />
    </div>
  );
}
