import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccountById } from "@/lib/data/accounts";
import { getViewsForAccount } from "@/lib/data/customerActivity";
import { getSelection } from "@/lib/data/selections";
import { getStorefrontStyles } from "@/lib/data/styles";
import { SelectionForm } from "@/components/admin/SelectionForms";

export const metadata = { title: "Επιλογή για πελάτη", robots: { index: false, follow: false } };

export default async function SelectionEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string | string[] }>;
}) {
  const { id } = await params;
  const { edit } = await searchParams;
  const account = await getAccountById(id);
  if (!account || account.role !== "buyer") notFound();
  const selection = typeof edit === "string" ? await getSelection(edit) : undefined;
  if (edit && selection?.accountId !== id) notFound();

  const [styles, views] = await Promise.all([getStorefrontStyles(), getViewsForAccount(id)]);
  const seen = new Set(views.map((v) => v.styleId));
  const shoes = styles
    .map((s) => ({ id: s.id, name: s.name, imageUrl: s.primaryImageUrl, seen: seen.has(s.id) }))
    .sort((a, b) => Number(b.seen) - Number(a.seen));

  return (
    <div className="max-w-5xl">
      <nav className="mb-6 text-xs text-ink-soft">
        <Link href="/admin/accounts" className="hover:text-ink">Πελάτες</Link> /{" "}
        <Link href={`/admin/accounts/${id}`} className="hover:text-ink">{account.businessName}</Link> / Επιλογή
      </nav>
      <h1 className="font-display mb-6 text-3xl font-semibold text-ink">Επιλογή για {account.businessName}</h1>
      <SelectionForm accountId={id} selectionId={selection?.id ?? null} note={selection?.note ?? ""} chosen={selection?.styleIds ?? []} shoes={shoes} />
    </div>
  );
}
