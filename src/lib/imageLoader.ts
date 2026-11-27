"use client";

/**
 * Serves product photos exactly as stored, with no resizing service in between.
 *
 * WHY: both resizers we have used stopped working on the free plans, and each failure broke
 * photos on the live site:
 *  - Vercel's optimizer returned 402 once the Hobby plan ran out of image transformations.
 *  - Supabase's transformer (/storage/v1/render/image) returns 403 FeatureNotEnabled on the
 *    free plan; found on 2026-11-27 with every catalogue photo broken.
 *
 * The stored photos are already compressed JPEGs of roughly 60-300 KB, so serving them
 * directly costs some bandwidth but cannot fail because of a plan limit. If resizing comes
 * back (a paid plan, or resizing once at upload time), this is the one place to change.
 *
 * A custom loader is still needed: without one, next/image would route through Vercel's
 * optimizer again. Returning `src` keeps every image a plain URL.
 */
export default function originalImageLoader({ src }: { src: string; width: number; quality?: number }): string {
  return src;
}
