import Link from "next/link";
import { getAllStylesForAdmin } from "@/lib/data/styles";
import { modelCode, modelSiblings } from "@/lib/modelColours";
import { NewProductForm } from "@/components/admin/products/NewProductForm";

export const metadata = { title: "Νέο προϊόν — Admin" };

export default async function NewProductPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const styles = await getAllStylesForAdmin();
  const source = from ? styles.find((s) => s.id === from) : undefined;
  // One entry per model, so a new colour starts from the shoe and not from one of its colours.
  const models = styles
    .filter((s) => modelSiblings(s, styles)[0]?.id === s.id)
    .sort((a, b) => a.name.localeCompare(b.name, "el", { numeric: true }));

  return (
    <div className="max-w-3xl">
      <nav className="text-sm text-ink-soft">
        <Link href={source ? `/admin/products/${source.id}` : "/admin/products"} className="hover:text-ink">
          {source ? `← ${source.name}` : "← Όλα τα προϊόντα"}
        </Link>
      </nav>
      <h1 className="mt-3 font-display text-3xl text-ink">{source ? `Νέο χρώμα για το ${modelCode(source)}` : "Νέο μοντέλο"}</h1>
      {!source && models.length > 0 && (
        <p className="mt-2 text-sm text-ink-soft">Για νέο χρώμα υπάρχοντος μοντέλου, πάτα «Νέο χρώμα» δίπλα του στη λίστα.</p>
      )}
      <NewProductForm
        key={source?.id ?? "new"}
        source={
          source && {
            id: source.id,
            name: source.name,
            colour: source.colorways[0]?.name ?? "",
            styleNumber: source.styleNumber,
          }
        }
        takenNumbers={styles.map((s) => s.styleNumber)}
      />
    </div>
  );
}
