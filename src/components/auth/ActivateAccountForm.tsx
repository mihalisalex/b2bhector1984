"use client";

import { useActionState } from "react";
import { keepFields } from "@/lib/keepFields";
import { activateAccount } from "@/lib/actions";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwordPolicy";
import { useI18n } from "@/i18n/I18nProvider";
import { t } from "@/i18n/format";
import { Button } from "@/components/ui/Button";
import { TextField, FormMessage } from "@/components/ui/FormField";
import type { FormState } from "@/lib/actions";

const initialState: FormState = {};

/** The "Approved" step of /apply/pending — the buyer sets their own login password
 * here rather than one being assigned for them (see activateAccount() in actions.ts).
 * `applicationId` travels as a hidden field rather than relying only on the
 * `hector_application` cookie, so this still works when the page was reached via the
 * "activate now" email link on a different browser/device than the one that applied. */
export function ActivateAccountForm({ applicationId }: { applicationId: string }) {
  const [state, formAction, pending] = useActionState(activateAccount, initialState);
  const a = useI18n().dict.auth;

  return (
    <form action={formAction} onSubmit={keepFields(formAction)} className="mt-4 flex flex-col gap-4 sm:max-w-sm">
      <input type="hidden" name="applicationId" value={applicationId} />
      <TextField
        label={a.newPassword}
        name="password"
        type="password"
        required
        minLength={MIN_PASSWORD_LENGTH}
        hint={t(a.passwordMinLength, { min: MIN_PASSWORD_LENGTH })}
      />
      <TextField
        label={a.confirmPassword}
        name="confirmPassword"
        type="password"
        required
        minLength={MIN_PASSWORD_LENGTH}
      />

      {state.error && <FormMessage variant="error">{state.error}</FormMessage>}

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? a.saving : a.activateAccount}
      </Button>
    </form>
  );
}
