"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";
import { withLocale } from "@/i18n/paths";
import { LinkButton } from "@/components/ui/Button";

export default function NotFound() {
  const { dict, locale } = useI18n();
  const e = dict.errorPage;
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center bg-stone-50 px-6 text-center">
      <span className="font-mono-tab text-xs uppercase tracking-[0.2em] text-ink-soft">404</span>
      <h1 className="font-display mt-3 text-3xl font-bold uppercase tracking-tight text-ink">
        {e.notFoundHeading}
      </h1>
      <p className="mt-2 max-w-sm text-sm text-ink-soft">
        {e.notFoundBody}
      </p>
      <div className="mt-6 flex gap-3">
        <LinkButton href={withLocale(locale, "/")}>{dict.catalog.home}</LinkButton>
        <Link href={withLocale(locale, "/catalogue")} className="flex items-center text-sm font-medium text-signal hover:underline">
          {dict.nav.catalogue}
        </Link>
      </div>
    </div>
  );
}
