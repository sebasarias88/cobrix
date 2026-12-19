import { useDb, emptyTables, SCHEMA_VERSION, type DbTables } from "../store/db";
import { updateOrganization } from "../store/write";
import { createSeed } from "../seed/seed";
import type { Organization } from "../domain/types";
import { audit, latency, ServiceError } from "./base";

export const settingsService = {
  async updateOrganization(patch: Partial<Organization>) {
    await latency();
    updateOrganization(patch);
    audit("settings.update", null, `Actualizó la configuración del negocio`);
  },
};

const TABLE_KEYS: (keyof DbTables)[] = [
  "organization", "users", "routes", "clients", "loans", "payments", "visits", "expenses", "cashBases", "cashClosings", "audit",
  "collaterals", "clientFiles", "capitalMovements", "counters",
];

export const demoService = {
  /** Restores the demo data set, keeping the current session. */
  reset() {
    const session = useDb.getState().session;
    useDb.setState({ ...emptyTables(), ...createSeed(), seededAt: new Date().toISOString(), readNotifications: [] });
    if (session) {
      try {
        audit("demo.reset", null, "Reinició los datos del demo");
      } catch {
        /* no session */
      }
    }
  },

  exportBackup(): string {
    const s = useDb.getState();
    const data: Record<string, unknown> = { app: "cobrix", schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString() };
    for (const k of TABLE_KEYS) data[k] = s[k];
    return JSON.stringify(data, null, 2);
  },

  async importBackup(json: string) {
    await latency(300);
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new ServiceError("El archivo no es un respaldo válido");
    }
    if (parsed.app !== "cobrix") throw new ServiceError("El archivo no es un respaldo de Cobrix");
    const patch: Partial<DbTables> = {};
    for (const k of TABLE_KEYS) {
      if (parsed[k] === undefined) {
        if (k === "collaterals" || k === "clientFiles" || k === "capitalMovements") parsed[k] = [];
        else throw new ServiceError(`Falta la sección "${k}" en el respaldo`);
      }
      (patch as Record<string, unknown>)[k] = parsed[k];
    }
    useDb.setState({ ...patch, readNotifications: [] });
  },
};
