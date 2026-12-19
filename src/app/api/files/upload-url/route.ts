import { checkOrigin, errorResponse, HttpError, requireStaff } from "@/lib/server/supabase";
import { FILE_KEY, presign } from "@/lib/server/r2";

const MAX_BYTES = 3 * 1024 * 1024;

/** Gives the phone a 5-minute link to upload one compressed photo straight to the private bucket. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    await requireStaff(req);
    const { key, contentType, size } = (await req.json()) as { key?: string; contentType?: string; size?: number };
    if (!key || !FILE_KEY.test(key)) throw new HttpError(400, "Nombre de archivo no válido");
    if (contentType !== "image/webp") throw new HttpError(400, "Solo se aceptan fotos");
    if (!size || size > MAX_BYTES) throw new HttpError(400, "La foto es demasiado grande (máximo 3 MB)");
    const url = await presign(key, "PUT", 300, contentType);
    return Response.json({ url });
  } catch (err) {
    return errorResponse(err);
  }
}
