"use client";

import { useI18n } from "@/i18n/I18nProvider";
import { Button } from "@/components/ui/Button";

export function PrintButton() {
  const { dict } = useI18n();
  return (
    <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
      {dict.orderDetail.printProforma}
    </Button>
  );
}
