import { errorResponse, HttpError, requireStaff, userClient } from "@/lib/server/supabase";
import { FILE_KEY, presign } from "@/lib/server/r2";

/**
 * A 10-minute link to see one private photo. The file must belong to a client this person can see
 * (checked with their own permissions), so a collector cannot open another route's documents.
 */
export async function GET(req: Request) {
  try {
    const caller = await requireStaff(req);
    const key = new URL(req.url).searchParams.get("key") ?? "";
    if (!FILE_KEY.test(key)) throw new HttpError(400, "Archivo no válido");
    const db = userClient(caller.token);
    const [files, collaterals] = await Promise.all([
      db.from("client_files").select("id").eq("file_key", key).limit(1),
      db.from("collaterals").select("id").contains("photos", [key]).limit(1),
    ]);
    if (!files.data?.length && !collaterals.data?.length) throw new HttpError(404, "Archivo no encontrado");
    const url = await presign(key, "GET", 600);
    return Response.json({ url }, { headers: { "cache-control": "private, no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
