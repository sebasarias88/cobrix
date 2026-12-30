import { IS_DEMO } from "../config";
import { emptyTables, useDb } from "../store/db";
import { supabase } from "../supabase/client";
import { latency, ServiceError } from "./base";

export const sessionService = {
  /** Demo only: enter as one of the sample users. */
  async login(userId: string) {
    await latency(350);
    useDb.setState({ session: { userId, startedAt: new Date().toISOString() } });
  },

  async loginWithPassword(email: string, password: string) {
    const { data, error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) {
      throw new ServiceError(error?.message.includes("Invalid") ? "Correo o contraseña incorrectos" : "No se pudo ingresar. Revisa tu conexión.");
    }
    // A different person on this phone must not see the previous person's data.
    const prev = useDb.getState().session?.userId;
    if (prev && prev !== data.user.id) useDb.setState({ ...emptyTables(), outbox: [], syncErrors: [], lastSyncAt: null });
    useDb.setState({ session: { userId: data.user.id, startedAt: new Date().toISOString() } });
    return data.user.id;
  },

  /** The signed-in person changes their own password (Supabase keeps the session open). */
  async changePassword(current: string, next: string) {
    if (IS_DEMO) throw new ServiceError("En el demo no hay contraseñas");
    if (next.length < 8) throw new ServiceError("La nueva contraseña debe tener al menos 8 caracteres");
    const sb = supabase();
    const { data } = await sb.auth.getUser();
    const email = data.user?.email;
    if (!email) throw new ServiceError("Tu sesión venció. Vuelve a ingresar.");
    // Re-checking the current password keeps someone who picks up an open phone from taking over the account.
    const check = await sb.auth.signInWithPassword({ email, password: current });
    if (check.error) throw new ServiceError("La contraseña actual no es correcta");
    const { error } = await sb.auth.updateUser({ password: next });
    if (error) {
      throw new ServiceError(
        error.message.toLowerCase().includes("different") ? "La nueva contraseña debe ser distinta a la actual" : "No se pudo cambiar. Revisa tu conexión.",
      );
    }
  },

  async logout() {
    if (!IS_DEMO) {
      if (useDb.getState().outbox.length > 0) {
        throw new ServiceError("Hay cambios sin subir. Conéctate a internet y espera a que se sincronicen antes de salir.");
      }
      await supabase().auth.signOut().catch(() => undefined);
      useDb.setState({ ...emptyTables(), session: null, outbox: [], syncErrors: [], lastSyncAt: null, readNotifications: [] });
      return;
    }
    useDb.setState({ session: null });
  },

  setTheme(theme: "system" | "dark" | "light") {
    useDb.setState({ theme });
  },
};
