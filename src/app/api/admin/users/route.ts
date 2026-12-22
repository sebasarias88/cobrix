import { adminClient, checkOrigin, errorResponse, HttpError, requireStaff } from "@/lib/server/supabase";

const COLORS = ["#c6ff3d", "#7db4ff", "#f5b83d", "#ff6b57", "#b48cff", "#5fd4c4"];

/** Owners and admins create the logins of their collectors here (public sign-up stays disabled). */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const caller = await requireStaff(req, { manager: true });
    const body = (await req.json()) as { name?: string; role?: string; phone?: string; email?: string; password?: string };
    const name = body.name?.trim() ?? "";
    const email = body.email?.trim().toLowerCase() ?? "";
    const role = body.role === "admin" ? "admin" : "collector";
    if (!name) throw new HttpError(400, "Escribe el nombre");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Correo no válido");
    if ((body.password ?? "").length < 8) throw new HttpError(400, "La contraseña debe tener al menos 8 caracteres");
    if (role === "admin" && caller.role !== "owner") throw new HttpError(403, "Solo el dueño puede crear administradores");

    const admin = await adminClient();
    const created = await admin.auth.admin.createUser({ email, password: body.password, email_confirm: true, user_metadata: { name } });
    if (created.error || !created.data.user) {
      throw new HttpError(400, created.error?.message.includes("already") ? "Ya existe un usuario con ese correo" : "No se pudo crear el usuario");
    }
    const id = created.data.user.id;
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true });
    const avatarColor = COLORS[(count ?? 0) % COLORS.length];
    // The database trigger already created the profile; set the chosen role and details.
    const { data: profile, error } = await admin
      .from("profiles")
      .update({ name, role, phone: body.phone ?? "", avatar_color: avatarColor, active: true })
      .eq("id", id)
      .select("id, name, role, phone, avatar_color, active")
      .single();
    if (error) throw error;
    return Response.json({
      user: { id: profile.id, name: profile.name, role: profile.role, phone: profile.phone, avatarColor: profile.avatar_color, active: profile.active },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
