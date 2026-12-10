import "server-only";
import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { urlForLocale } from "@/i18n/domains";
import type { Locale } from "@/i18n/config";

/**
 * IndexNow: tells Bing (and through it ChatGPT Search, which reads Bing's index), Yandex,
 * Seznam and Naver that a page changed, instead of waiting weeks for a crawl.
 * Google does not use it; Google reads the sitemap.
 *
 * The key is public by design: anyone can read it at /indexnow-key.txt, and all it
 * proves is that the pings come from whoever controls these domains.
 */
export const INDEXNOW_KEY = "ffe8b1409fba069d40ddfe4e2727cc21";

/** Sends the URLs once the admin's response has gone out. Never throws, never blocks a save. */
function announce(urls: string[]): void {
  // Previews and local dev would announce the live URLs for changes that aren't live.
  if (process.env.VERCEL_ENV !== "production" || urls.length === 0) return;
  after(async () => {
    const byHost = new Map<string, string[]>();
    for (const url of urls) {
      const { host } = new URL(url);
      byHost.set(host, [...(byHost.get(host) ?? []), url]);
    }
    await Promise.all(
      [...byHost].map(async ([host, urlList]) => {
        try {
          const res = await fetch("https://api.indexnow.org/indexnow", {
            method: "POST",
            headers: { "Content-Type": "application/json; charset=utf-8" },
            body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `https://${host}/indexnow-key.txt`, urlList }),
          });
          if (!res.ok && res.status !== 202) console.warn(`IndexNow ${host}: HTTP ${res.status}`);
        } catch (err) {
          console.warn(`IndexNow ${host} failed:`, err);
        }
      }),
    );
  });
}

/** A product's Greek and English pages in every language the domains serve. */
export async function announceProduct(styleId: string): Promise<void> {
  try {
    const { data } = await supabaseAdmin.from("styles").select("slug, status").eq("id", styleId).maybeSingle();
    if (!data?.slug || (data.status ?? "active") !== "active") return;
    const path = `/product/${data.slug}`;
    announce([urlForLocale("el", path), urlForLocale("en", path), urlForLocale("de", path), urlForLocale("fr", path), urlForLocale("el", "/catalogue"), urlForLocale("en", "/catalogue")]);
  } catch (err) {
    console.warn("announceProduct failed:", err);
  }
}

/** A journal article lives at one URL only, in its own language. */
export async function announceJournalPost(postId: string): Promise<void> {
  try {
    const { data } = await supabaseAdmin.from("journal_posts").select("slug, status, locale").eq("id", postId).maybeSingle();
    if (!data?.slug || data.status !== "published") return;
    const locale = ((data.locale as Locale | null) ?? "en") as Locale;
    announce([urlForLocale(locale, `/journal/${data.slug}`), urlForLocale(locale, "/journal")]);
  } catch (err) {
    console.warn("announceJournalPost failed:", err);
  }
}
