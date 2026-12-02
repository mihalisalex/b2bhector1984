import { INDEXNOW_KEY } from "@/lib/indexNow";

/** The IndexNow ownership file (see src/lib/indexNow.ts). Same key on both domains. */
export function GET(): Response {
  return new Response(INDEXNOW_KEY, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
  });
}
