"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { IS_DEMO } from "../config";
import type { Session } from "../domain/types";
import { emptyTables, type DbTables, type OutboxOp, type SyncError } from "./tables";

export * from "./tables";

export interface DbState extends DbTables {
  schemaVersion: number;
  seededAt: string | null;
  session: Session | null;
  readNotifications: string[];
  theme: "system" | "dark" | "light";
  hydrated: boolean;
  outbox: OutboxOp[];
  syncErrors: SyncError[];
  lastSyncAt: string | null;
  syncing: boolean;
  online: boolean;
}

export const SCHEMA_VERSION = 2;

export const useDb = create<DbState>()(
  persist(
    (): DbState => ({
      ...emptyTables(),
      schemaVersion: SCHEMA_VERSION,
      seededAt: null,
      session: null,
      readNotifications: [],
      theme: "system",
      hydrated: false,
      outbox: [],
      syncErrors: [],
      lastSyncAt: null,
      syncing: false,
      online: true,
    }),
    {
      name: IS_DEMO ? "cobrix-demo" : "cobrix-data",
      version: SCHEMA_VERSION,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      // Older demo data is regenerated rather than migrated.
      migrate: () => ({}) as DbState,
      partialize: ({ hydrated: _h, syncing: _s, online: _o, ...rest }) => rest,
    },
  ),
);

/** Row ids are UUIDs created on the phone, so a record can be saved offline and synced later. */
export function uid(_prefix = ""): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16),
  );
}
