import Link from "next/link";
import { getEnabledSeasons } from "@/lib/data/seasonSettings";
import { listProductsForAdmin } from "@/lib/data/productAdmin";
import { ProductFilterBar } from "@/components/admin/products/ProductFilterBar";
import { ProductsBrowser } from "@/components/admin/products/ProductsBrowser";
import { Pagination } from "@/components/admin/products/Pagination";
import type { ProductListParams } from "@/lib/data/productAdmin";

export const metadata = { title: "Προϊόντα — Admin" };

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(sp: SearchParams, key: string): string | undefined {
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;

  const params: ProductListParams = {
    q: firstParam(sp, "q"),
    status: (firstParam(sp, "status") as ProductListParams["status"]) ?? "all",
    category: firstParam(sp, "category"),
    season: firstParam(sp, "season") as ProductListParams["season"],
    missing: firstParam(sp, "missing") as ProductListParams["missing"],
    sort: (firstParam(sp, "sort") as ProductListParams["sort"]) ?? "alphabetical",
    page: Number(firstParam(sp, "page") ?? "1") || 1,
    pageSize: Number(firstParam(sp, "pageSize") ?? "100") || 100,
  };
  const [{ items, total, page, pageSize }, openSeasons] = await Promise.all([listProductsForAdmin(params), getEnabledSeasons()]);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-300 pb-6">
        <div>
          <h1 className="font-display text-3xl text-ink">Προϊόντα</h1>
          <p className="mt-1 text-sm text-ink-soft">{total} {total === 1 ? "προϊόν" : "προϊόντα"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/products/new"
            className="border border-ink bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink/85"
          >
            Νέο μοντέλο
          </Link>
        </div>
      </div>

      <ProductFilterBar />

      <div className="mt-6">
        <ProductsBrowser items={items} closedSeasons={(["summer", "winter"] as const).filter((season) => !openSeasons.has(season))} />
      </div>

      <Pagination total={total} page={page} pageSize={pageSize} />
    </div>
  );
}
