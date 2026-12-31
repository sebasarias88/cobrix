import { contentTypeOf, readImage, verifySignature } from "@/lib/server/files";

/** Serves a private photo only with a valid, unexpired signed link from /api/files/view-url. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const key = url.searchParams.get("key") ?? "";
  const ok = await verifySignature(key, url.searchParams.get("exp") ?? "", url.searchParams.get("sig") ?? "").catch(() => false);
  if (!ok) return new Response("Enlace vencido o no válido", { status: 403 });
  const data = await readImage(key);
  if (!data) return new Response("No encontrado", { status: 404 });
  return new Response(data, {
    headers: {
      "content-type": contentTypeOf(key),
      // Only this phone may keep it, and only while the link lasts.
      "cache-control": "private, max-age=600",
      "x-content-type-options": "nosniff",
    },
  });
}
