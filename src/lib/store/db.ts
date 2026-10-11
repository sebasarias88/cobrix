"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  AuditEntry,
  CashBase,
  CashClosing,
  Client,
  Expense,
  Loan,
  Organization,
  Payment,
  Route,
  Session,
  User,
  Visit,
} from "../domain/types";

/**
 * Local "database" for the front-end demo.
 * Components must not mutate this store directly: they go through `lib/services/*`,
 * which is the seam that will be swapped for Supabase in the real product.
 */
export interface DbTables {
  organization: Organization;
  users: User[];
  routes: Route[];
  clients: Client[];
  loans: Loan[];
  payments: Payment[];
  visits: Visit[];
  expenses: Expense[];
  cashBases: CashBase[];
  cashClosings: CashClosing[];
  audit: AuditEntry[];
  counters: { loan: number; receipt: number };
}

export interface DbState extends DbTables {
  schemaVersion: number;
  seededAt: string | null;
  session: Session | null;
  readNotifications: string[];
  theme: "dark" | "light";
  hydrated: boolean;
}

export const SCHEMA_VERSION = 1;

const emptyOrganization: Organization = {
  id: "",
  name: "",
  ownerName: "",
  phone: "",
  city: "",
  currency: "COP",
  defaultInterestRate: 20,
  defaultFrequency: "daily",
  defaultInstallments: 24,
  skipSundays: true,
  skipHolidays: true,
  usuryRateEA: 25,
  showUsuryCheck: true,
  lateThresholdInstallments: 3,
  receiptFooter: "",
};

export const emptyTables = (): DbTables => ({
  organization: emptyOrganization,
  users: [],
  routes: [],
  clients: [],
  loans: [],
  payments: [],
  visits: [],
  expenses: [],
  cashBases: [],
  cashClosings: [],
  audit: [],
  counters: { loan: 0, receipt: 0 },
});

export const useDb = create<DbState>()(
  persist(
    (): DbState => ({
      ...emptyTables(),
      schemaVersion: SCHEMA_VERSION,
      seededAt: null,
      session: null,
      readNotifications: [],
      theme: "dark",
      hydrated: false,
    }),
    {
      name: "cobrix-demo",
      version: SCHEMA_VERSION,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: ({ hydrated: _h, ...rest }) => rest,
    },
  ),
);

export function uid(prefix = ""): string {
  const raw =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return prefix ? `${prefix}_${raw}` : raw;
}
