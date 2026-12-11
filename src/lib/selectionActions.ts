"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/adminGuard";
import { getAccountById } from "@/lib/data/accounts";
import { logAudit } from "@/lib/data/auditLog";
import { createSelection, deleteSelection, markSelectionOpened, updateSelection } from "@/lib/data/selections";
import { getStorefrontStyles } from "@/lib/data/styles";
import { getCurrentAccount } from "@/lib/session";
import type { FormState } from "@/lib/actions";

/** Bound to `.bind(null, accountId, selectionId)`; no selectionId makes a new one. */
export async function saveSelectionAction(
  accountId: string,
  selectionId: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await requirePermission("accounts.manage");
  const account = await getAccountById(accountId);
  if (!account || account.role !== "buyer") return { error: "Ο πελάτης δεν βρέθηκε." };

  const chosen = new Set(formData.getAll("styleIds").map(String));
  const styleIds = (await getStorefrontStyles()).filter((s) => chosen.has(s.id)).map((s) => s.id);
  if (styleIds.length === 0) return { error: "Διάλεξε τουλάχιστον ένα παπούτσι." };
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000);

  let id = selectionId;
  if (id) {
    if (!(await updateSelection(id, accountId, note, styleIds))) return { error: "Η επιλογή δεν υπάρχει πια." };
  } else {
    id = await createSelection(accountId, note, styleIds);
  }
  await logAudit(admin.id, "selection.saved", "account", accountId, `${styleIds.length} παπούτσια`);
  revalidatePath(`/admin/accounts/${accountId}`);
  redirect(`/admin/accounts/${accountId}`);
}

export async function deleteSelectionAction(accountId: string, selectionId: string): Promise<void> {
  const admin = await requirePermission("accounts.manage");
  await deleteSelection(selectionId, accountId);
  await logAudit(admin.id, "selection.deleted", "account", accountId);
  revalidatePath(`/admin/accounts/${accountId}`);
}

/**
 * Called by the page itself once it is on a real screen: WhatsApp fetches every link it is
 * sent to build the preview, and that must not read as "the customer opened it".
 */
export async function recordSelectionOpenedAction(selectionId: unknown): Promise<void> {
  if (typeof selectionId !== "string" || selectionId.length > 64) return;
  const account = await getCurrentAccount();
  if (account?.role === "admin") return;
  await markSelectionOpened(selectionId);
}
