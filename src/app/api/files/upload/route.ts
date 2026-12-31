import { checkOrigin, errorResponse, HttpError, requireStaff } from "@/lib/server/supabase";
import { storeImage } from "@/lib/server/files";

/** Receives one photo already compressed by the phone (WebP) and stores it privately. Returns its key. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    await requireStaff(req);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const folder = form?.get("folder");
    if (!(file instanceof File)) throw new HttpError(400, "Foto no válida");
    if (folder !== "clients" && folder !== "collaterals") throw new HttpError(400, "Carpeta no válida");
    const key = await storeImage(folder, file);
    return Response.json({ key });
  } catch (err) {
    return errorResponse(err);
  }
}
