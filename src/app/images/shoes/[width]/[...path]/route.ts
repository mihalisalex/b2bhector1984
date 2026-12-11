import sharp from "sharp";
import { isStyleImagePath } from "@/lib/campaignEmail";
import { PHOTO_WIDTHS } from "@/lib/photoWidths";

/**
 * A product photo at the size a screen needs. See src/lib/imageLoader.ts for why it exists.
 *
 * Open on purpose, like /api/img: it only reads the public `style-images` bucket, at a fixed
 * set of widths. It lives under /images because /api is blocked in robots.txt, which would take
 * the photos out of Google Images. Stored photos never change in place (every upload gets a new
 * name), so the CDN can keep the result for a year.
 */
const SOURCE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/style-images/`;

export async function GET(_request: Request, { params }: { params: Promise<{ width: string; path: string[] }> }) {
  const { width: rawWidth, path: segments } = await params;
  const width = Number(rawWidth);
  let path: string;
  try {
    path = segments.map(decodeURIComponent).join("/");
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (!isStyleImagePath(path) || !(PHOTO_WIDTHS as readonly number[]).includes(width)) {
    return new Response("Bad request", { status: 400 });
  }

  const original = SOURCE + path.split("/").map(encodeURIComponent).join("/");
  try {
    const stored = await fetch(original, { signal: AbortSignal.timeout(8000) });
    if (stored.status === 400 || stored.status === 404) return new Response("Not found", { status: 404 });
    if (!stored.ok) throw new Error(`storage ${stored.status}`);
    const webp = await sharp(Buffer.from(await stored.arrayBuffer()))
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    return new Response(new Uint8Array(webp), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      },
    });
  } catch (err) {
    console.error(`[photo] could not resize ${path}:`, err);
    // Not cached, so the next visitor tries again.
    return new Response(null, { status: 302, headers: { Location: original, "Cache-Control": "no-store" } });
  }
}
