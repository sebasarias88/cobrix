import { useDb, uid } from "../store/db";
import type { Client } from "../domain/types";
import { audit, latency, ServiceError } from "./base";

export type ClientInput = Omit<Client, "id" | "createdAt" | "routeOrder" | "blocked">;

export const clientService = {
  async create(input: ClientInput): Promise<Client> {
    await latency();
    const state = useDb.getState();
    if (state.clients.some((c) => c.documentId === input.documentId)) {
      throw new ServiceError("Ya existe un cliente con esa cédula");
    }
    const routeOrder = state.clients.filter((c) => c.routeId === input.routeId).length + 1;
    const client: Client = { ...input, id: uid("cli"), routeOrder, blocked: false, createdAt: new Date().toISOString() };
    useDb.setState((s) => ({ clients: [...s.clients, client] }));
    audit("client.create", client.id, `Creó cliente ${client.firstName} ${client.lastName}`);
    return client;
  },

  async update(id: string, patch: Partial<ClientInput> & { blocked?: boolean }): Promise<void> {
    await latency();
    const state = useDb.getState();
    if (patch.documentId && state.clients.some((c) => c.id !== id && c.documentId === patch.documentId)) {
      throw new ServiceError("Ya existe un cliente con esa cédula");
    }
    useDb.setState((s) => ({ clients: s.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
    const c = useDb.getState().clients.find((x) => x.id === id);
    audit("client.update", id, `Actualizó cliente ${c?.firstName} ${c?.lastName}${patch.blocked !== undefined ? (patch.blocked ? " (bloqueado)" : " (desbloqueado)") : ""}`);
  },
};
