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
