"use client";

import { PHOTO_WIDTHS } from "@/lib/photoWidths";

const STYLE_IMAGES = "/storage/v1/object/public/style-images/";

/**
 * Product photos go through our own /images/shoes route, which shrinks them to the size the
 * screen asked for. Everything else (site content, season photos) is served as stored.
 *
 * WHY not a resizing service: both we have used stopped working on the free plans, and each
 * failure broke photos on the live site (Vercel's optimizer: 402 once the Hobby allowance ran
 * out; Supabase's transformer: 403 FeatureNotEnabled). Our route falls back to the stored
 * photo whenever it can't resize one, so the worst case is a photo that is merely large.
 *
 * A custom loader is needed either way: without one, next/image uses Vercel's optimizer.
 */
export default function photoLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  const at = src.indexOf(STYLE_IMAGES);
  if (at < 0) return src;
  const fit = PHOTO_WIDTHS.find((w) => w >= width);
  return fit ? `/images/shoes/${fit}/${src.slice(at + STYLE_IMAGES.length)}` : src;
}
