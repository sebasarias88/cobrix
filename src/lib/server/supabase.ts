import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { secret } from "./cf";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** Full-access client. Only for server routes, never sent to the browser. */
export async function adminClient(): Promise<SupabaseClient> {
  const key = await secret("SUPABASE_SECRET_KEY");
  if (!SUPABASE_URL || !key) throw new Error("Falta configurar SUPABASE_SECRET_KEY");
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Client that acts as the signed-in person, so the database rules (RLS) still apply. */
export function userClient(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, PUBLISHABLE, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface Caller {
  id: string;
  role: "owner" | "admin" | "collector";
  token: string;
}

/** Checks the Bearer token and that the person is an active member of this business. */
export async function requireStaff(req: Request, opts: { manager?: boolean } = {}): Promise<Caller> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) throw new HttpError(401, "Inicia sesión de nuevo");
  const admin = await adminClient();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Tu sesión venció. Inicia sesión de nuevo.");
  const { data: profile } = await admin.from("profiles").select("role, active").eq("id", data.user.id).maybeSingle();
  if (!profile?.active) throw new HttpError(403, "Tu usuario no está activo");
  if (opts.manager && profile.role === "collector") throw new HttpError(403, "Solo el dueño o un administrador puede hacer esto");
  return { id: data.user.id, role: profile.role, token };
}

/** Rejects requests that come from another website. */
export function checkOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) throw new HttpError(403, "Origen no permitido");
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) return Response.json({ error: err.message }, { status: err.status });
  console.error(err);
  return Response.json({ error: "Error del servidor. Intenta de nuevo." }, { status: 500 });
}
