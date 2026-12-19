import { IS_DEMO } from "../config";
import { useDb, uid } from "../store/db";
import { insertRow, updateRow } from "../store/write";
import { accessToken } from "../supabase/client";
import type { Route, User } from "../domain/types";
import { audit, latency, ServiceError } from "./base";

const PALETTE = ["#10b981", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4", "#ef4444", "#84cc16"];

export const routeService = {
  async save(input: Partial<Route> & { name: string }): Promise<Route> {
    await latency();
    const state = useDb.getState();
    if (input.id) {
      const { id, ...patch } = input;
      updateRow("routes", id, patch);
      audit("route.update", input.id, `Actualizó ${input.name}`);
      return useDb.getState().routes.find((r) => r.id === input.id)!;
    }
    const route: Route = {
      id: uid("rt"),
      name: input.name,
      description: input.description ?? "",
      color: input.color ?? PALETTE[state.routes.length % PALETTE.length],
      collectorId: input.collectorId ?? null,
      zoneCenter: input.zoneCenter ?? state.routes[0]?.zoneCenter ?? { lat: 4.5339, lng: -75.6811 },
      active: true,
    };
    insertRow("routes", route);
    audit("route.update", route.id, `Creó ${route.name}`);
    return route;
  },

  /** Persists a new visiting order for the clients of a route. */
  async reorder(routeId: string, orderedClientIds: string[]) {
    await latency(120);
    const clients = useDb.getState().clients;
    orderedClientIds.forEach((id, i) => {
      const c = clients.find((x) => x.id === id);
      if (c && c.routeId === routeId && c.routeOrder !== i + 1) updateRow("clients", id, { routeOrder: i + 1 });
    });
    audit("route.update", routeId, `Reordenó la ruta (${orderedClientIds.length} clientes)`);
  },
};

export const userService = {
  async save(input: Partial<User> & { name: string; role: User["role"]; email?: string; password?: string }): Promise<User> {
    await latency();
    if (input.id) {
      const { id, email: _e, password: _p, ...patch } = input;
      updateRow("users", id, patch);
      return useDb.getState().users.find((u) => u.id === input.id)!;
    }
    if (!IS_DEMO) {
      // New people need a login, so the server creates them (only an owner or admin may).
      if (!input.email || !input.password) throw new ServiceError("Escribe el correo y una contraseña para el nuevo usuario");
      const token = await accessToken();
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: input.name, role: input.role, phone: input.phone ?? "", email: input.email, password: input.password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new ServiceError(body.error ?? "No se pudo crear el usuario");
      const user = body.user as User;
      useDb.setState((s) => ({ users: [...s.users, user] }));
      audit("settings.update", user.id, `Creó usuario ${user.name}`);
      return user;
    }
    const user: User = {
      id: uid("usr"),
      name: input.name,
      role: input.role,
      phone: input.phone ?? "",
      avatarColor: input.avatarColor ?? PALETTE[useDb.getState().users.length % PALETTE.length],
      active: true,
    };
    insertRow("users", user);
    audit("settings.update", user.id, `Creó usuario ${user.name}`);
    return user;
  },
};
