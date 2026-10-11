import { useDb, uid } from "../store/db";
import type { Route, User } from "../domain/types";
import { audit, latency } from "./base";

const PALETTE = ["#10b981", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4", "#ef4444", "#84cc16"];

export const routeService = {
  async save(input: Partial<Route> & { name: string }): Promise<Route> {
    await latency();
    const state = useDb.getState();
    if (input.id) {
      useDb.setState((s) => ({ routes: s.routes.map((r) => (r.id === input.id ? { ...r, ...input } : r)) }));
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
    useDb.setState((s) => ({ routes: [...s.routes, route] }));
    audit("route.update", route.id, `Creó ${route.name}`);
    return route;
  },

  /** Persists a new visiting order for the clients of a route. */
  async reorder(routeId: string, orderedClientIds: string[]) {
    await latency(120);
    const order = new Map(orderedClientIds.map((id, i) => [id, i + 1]));
    useDb.setState((s) => ({
      clients: s.clients.map((c) => (c.routeId === routeId && order.has(c.id) ? { ...c, routeOrder: order.get(c.id)! } : c)),
    }));
    audit("route.update", routeId, `Reordenó la ruta (${orderedClientIds.length} clientes)`);
  },
};

export const userService = {
  async save(input: Partial<User> & { name: string; role: User["role"] }): Promise<User> {
    await latency();
    if (input.id) {
      useDb.setState((s) => ({ users: s.users.map((u) => (u.id === input.id ? { ...u, ...input } : u)) }));
      return useDb.getState().users.find((u) => u.id === input.id)!;
    }
    const user: User = {
      id: uid("usr"),
      name: input.name,
      role: input.role,
      phone: input.phone ?? "",
      avatarColor: input.avatarColor ?? PALETTE[useDb.getState().users.length % PALETTE.length],
      active: true,
    };
    useDb.setState((s) => ({ users: [...s.users, user] }));
    audit("settings.update", user.id, `Creó usuario ${user.name}`);
    return user;
  },
};
