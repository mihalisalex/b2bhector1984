import "server-only";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/server";
import { slugify } from "@/lib/slug";

/**
 * Shrinks a photo the admin has just uploaded and gives it a readable file name.
 *
 * WHY: photos are served exactly as stored. Supabase's free plan has no resizer and
 * Vercel's ran out (see src/lib/imageLoader.ts), so whatever the admin uploads is what
 * every visitor downloads. Found 2026-12-02: the homepage photo was a 2.2 MB PNG, the
 * largest thing on the page and what Google times as its main content (LCP).
 * A 2000px JPEG at quality 80 looks the same on screen at a tenth of the size.
 *
 * The file name is what Google Images and AI search read about a photo, so it is built
 * from what the photo shows ("chuk1-taba-leather-formal-shoes-3f9a.jpg") rather than
 * kept as uploaded ("ChatGPT Image Oct 13, 2026 at 12_14_44 PM.png").
 *
 * The browser uploads the original straight to Storage; this runs once, when the
 * upload is finalized. The original is removed afterwards because nothing points at
 * it yet. Returns the path of the new file.
 */
export async function optimizeUploadedImage(
  bucket: string,
  path: string,
  options: { name: string; maxWidth?: number },
): Promise<{ path: string; focusY: number | null }> {
  const { data, error } = await supabaseAdmin.storage.from(bucket).download(path);
  if (error || !data) throw new Error(`storage download: ${error?.message ?? "no data"}`);

  const jpeg = await sharp(Buffer.from(await data.arrayBuffer()))
    .rotate()
    .resize({ width: options.maxWidth ?? 2000, withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();

  const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
  const base = slugify(options.name).slice(0, 80) || "hector-footwear";
  const newPath = `${folder}${base}-${crypto.randomUUID().slice(0, 8)}.jpg`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(bucket)
    .upload(newPath, jpeg, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
  if (uploadError) throw new Error(`storage upload: ${uploadError.message}`);

  // Best effort: a leftover original costs a little storage and breaks nothing.
  await supabaseAdmin.storage.from(bucket).remove([path]);
  return { path: newPath, focusY: await measureFocusY(jpeg) };
}

/**
 * Where the shoe sits in a studio photo: the middle of everything that isn't background, as a
 * percentage of the height. Cards crop photos to a square, and this keeps the shoe in the
 * middle of it, level with its neighbours. Null when the subject fills most of the frame (a
 * shoe seen from the front, a photo on a street), where there is nothing to line up.
 */
async function measureFocusY(jpeg: Buffer): Promise<number | null> {
  const { data, info } = await sharp(jpeg).resize({ width: 300 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const differs = (i: number) => Math.max(...[0, 1, 2].map((c) => Math.abs(data[i + c] - data[c]))) > 28;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!differs((y * width + x) * channels)) continue;
      top = Math.min(top, y);
      bottom = y;
      break;
    }
  }
  if (bottom < 0 || (bottom - top) / height > 0.6) return null;
  return Math.round(((top + bottom) / 2 / height) * 100);
}
