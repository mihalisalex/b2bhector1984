"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Account } from "@/lib/types";
import { cn } from "@/lib/cn";
import { LockIcon } from "@/components/layout/icons";
import { LinkButton } from "@/components/ui/Button";
import { Logo } from "@/components/layout/Logo";
import { SUPPORT_EMAIL, SUPPORT_EMAIL_HREF, WHATSAPP_NUMBER, whatsappHref } from "@/lib/contact";
import { useFocusTrap } from "@/lib/useFocusTrap";
import { useI18n } from "@/i18n/I18nProvider";
import { stripLocale, withLocale } from "@/i18n/paths";
import { isGatedPath } from "@/lib/seoRoutes";

export function MainNav({ account }: { account: Account | null }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const { locale, dict } = useI18n();

  /** Where a buyer goes to place an order — the drawer's main menu.
   *
   * The padlock is derived from `isGatedPath`, not hand-maintained here. It used to be a
   * `locked: true` flag per link, and when /catalogue became publicly readable the flag
   * stayed behind — signed-out visitors were shown a padlock and "account required" on the
   * one page that had just been opened up specifically so they would find it. That is the
   * drift this file's own source of truth exists to prevent, so it now asks that source
   * directly and there is no second list to forget.
   *
   * It only ever renders for signed-out visitors, and only in this drawer: a padlock next to
   * a link a buyer can already open would be noise. */
  const LINKS = useMemo(
    () => [
      { href: "/", label: dict.nav.home },
      { href: "/collections", label: dict.nav.collections },
      { href: "/quick-order", label: dict.nav.quickOrder },
      { href: "/catalogue", label: dict.nav.catalogue },
    ],
    [dict],
  );

  /** The always-visible desktop row — deliberately shorter than the mobile drawer's full
   * list. The logo already routes home, and the company/reference pages below live in the
   * footer on every page, so the header stays a few confident words wide instead of packing
   * in every route it's possible to reach from here. */
  const DESKTOP_LINKS = useMemo(
    () => [
      { href: "/quick-order", label: dict.nav.quickOrder },
      { href: "/catalogue", label: dict.nav.catalogue },
      { href: "/contact", label: dict.nav.contact },
    ],
    [dict],
  );

  /** Company/reference pages. Same typographic treatment, set apart at the foot of the
   * drawer so they don't compete with the ordering routes above. */
  const SECONDARY_LINKS = useMemo(
    () => [
      { href: "/brand-story", label: dict.nav.theBrand },
      { href: "/journal", label: dict.nav.journal },
      { href: "/faq", label: dict.nav.faq },
      { href: "/contact", label: dict.nav.contact },
    ],
    [dict],
  );

  const activePath = stripLocale(pathname).path;

  useFocusTrap(dialogRef, open);

  // Portal target isn't available during SSR; the drawer renders after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);

  // Close the drawer on navigation.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      {/* Desktop: a normal, visible text nav — no drawer involved. Understated weight and
          wide tracking keep it quiet next to the centered logo. */}
      <nav className="hidden items-center gap-5 lg:flex xl:gap-9" aria-label="Primary">
        {DESKTOP_LINKS.map((item) => (
          <Link
            key={item.href}
            href={withLocale(locale, item.href)}
            aria-current={activePath === item.href ? "page" : undefined}
            className={cn(
              "text-[13px] font-medium uppercase tracking-[0.08em] transition-colors",
              activePath === item.href ? "text-ink" : "text-ink-soft hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {/* Mobile/tablet: unchanged hamburger + drawer, just scoped below the desktop nav's
          breakpoint instead of showing at every width. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={dict.nav.openMenu}
        aria-expanded={open}
        className="group relative flex h-9 w-9 shrink-0 flex-col items-center justify-center gap-[6px] lg:hidden after:absolute after:left-1/2 after:top-1/2 after:h-11 after:w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"
      >
        <span className="h-[1.5px] w-5 bg-ink transition-colors group-hover:bg-signal" aria-hidden />
        <span className="h-[1.5px] w-5 bg-ink transition-colors group-hover:bg-signal" aria-hidden />
        <span className="h-[1.5px] w-5 bg-ink transition-colors group-hover:bg-signal" aria-hidden />
      </button>

      {mounted &&
        createPortal(
          <>
            {/* A `fixed` element inside an ancestor with backdrop-blur/filter is clipped to
                that ancestor's box (it becomes the containing block) — portal to <body> so
                the drawer is positioned against the viewport instead. */}
            <div
              className={cn(
                "fixed inset-0 z-50 bg-ink/40 transition-opacity",
                open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
              )}
              onClick={() => setOpen(false)}
              aria-hidden={!open}
            />

            {/* Corporate drawer (2026-09-25, owner: the old one "looked like kids' work"):
                the logo instead of a spaced-out "MENU" label, two labelled groups, normal-case
                text at a calm size, one background, a thin bar for the current page, and the
                ways to reach the company pinned at the foot. */}
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={dict.nav.mainMenu}
              className={cn(
                "fixed inset-y-0 left-0 z-50 flex w-[320px] max-w-[88vw] flex-col bg-white transition-transform duration-300 ease-out",
                open ? "translate-x-0 shadow-[8px_0_32px_rgba(26,29,34,0.12)]" : "-translate-x-full",
              )}
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-stone-200 px-6">
                <Link href={withLocale(locale, "/")} aria-label={dict.nav.homeAriaLabel} onClick={() => setOpen(false)}>
                  <Logo />
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={dict.nav.closeMenu}
                  className="-mr-2 flex h-10 w-10 items-center justify-center text-ink-soft transition-colors hover:text-ink"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden>
                    <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-6">
                <DrawerGroup title={dict.nav.groupShop}>
                  {LINKS.map((item) => (
                    <DrawerLink
                      key={item.href}
                      item={item}
                      locale={locale}
                      active={activePath === item.href}
                      locked={!account && isGatedPath(item.href)}
                      lockedLabel={dict.nav.accountRequired}
                    />
                  ))}
                </DrawerGroup>
                <DrawerGroup title={dict.nav.groupCompany} className="mt-8">
                  {SECONDARY_LINKS.map((item) => (
                    <DrawerLink key={item.href} item={item} locale={locale} active={activePath === item.href} />
                  ))}
                </DrawerGroup>
              </div>

              <div className="shrink-0 border-t border-stone-200 px-6 pb-6 pt-5" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
                {!account && (
                  <div className="mb-5 grid gap-2">
                    <LinkButton href={withLocale(locale, "/apply")} className="w-full justify-center">
                      {dict.nav.applyForAccess}
                    </LinkButton>
                    <LinkButton href={withLocale(locale, "/login")} variant="secondary" className="w-full justify-center">
                      {dict.nav.buyerLogin}
                    </LinkButton>
                  </div>
                )}
                <dl className="grid gap-1 text-xs text-ink-soft">
                  <div className="flex justify-between gap-3">
                    <dt>WhatsApp</dt>
                    <dd>
                      <a href={whatsappHref(dict.contact.whatsappMessage)} target="_blank" rel="noopener noreferrer" className="text-ink hover:underline">
                        {WHATSAPP_NUMBER}
                      </a>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Email</dt>
                    <dd>
                      <a href={SUPPORT_EMAIL_HREF} className="text-ink hover:underline">
                        {SUPPORT_EMAIL}
                      </a>
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}

function DrawerGroup({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={className}>
      <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-soft">{title}</h2>
      <nav className="flex flex-col border-t border-stone-200" aria-label={title}>
        {children}
      </nav>
    </section>
  );
}

/** One drawer row — the same treatment in both groups. */
function DrawerLink({
  item,
  active,
  locale,
  locked = false,
  lockedLabel,
}: {
  item: { href: string; label: string };
  active: boolean;
  locale: Parameters<typeof withLocale>[0];
  /** Signed-out visitor + a gated route. Still a real link — following it lands on /login
   * with a `next` param, which is a better introduction than an unclickable row. */
  locked?: boolean;
  lockedLabel?: string;
}) {
  return (
    <Link
      href={withLocale(locale, item.href)}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center justify-between border-b border-stone-200 py-3.5 pl-3 text-[15px] transition-colors duration-150",
        active ? "font-semibold text-ink" : "font-medium text-ink/85 hover:text-ink",
      )}
    >
      {/* Current page: a thin bar at the left edge, not a coloured dot. */}
      <span aria-hidden className={cn("absolute inset-y-2 left-0 w-0.5 rounded-full", active ? "bg-ink" : "bg-transparent group-hover:bg-stone-300")} />
      <span className="flex items-center gap-2">
        {item.label}
        {locked && (
          // A quiet annotation, not part of the label: screen readers get the words,
          // everyone else a small padlock.
          <span className="inline-flex items-center text-ink-soft/60" title={lockedLabel}>
            <LockIcon className="h-3 w-3" />
            <span className="sr-only">{lockedLabel}</span>
          </span>
        )}
      </span>
      <svg viewBox="0 0 24 24" className="h-4 w-4 text-stone-400 transition-colors group-hover:text-ink" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 6l6 6-6 6" />
      </svg>
    </Link>
  );
}
