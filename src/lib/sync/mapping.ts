import type { Organization } from "../domain/types";
import type { RowTableKey } from "../store/tables";

/** Database table behind each store key. */
export const TABLE_NAME: Record<RowTableKey, string> = {
  users: "profiles",
  routes: "routes",
  clients: "clients",
  loans: "loans",
  payments: "payments",
  visits: "visits",
  expenses: "expenses",
  cashBases: "cash_bases",
  cashClosings: "cash_closings",
  audit: "audit_log",
  collaterals: "collaterals",
  clientFiles: "client_files",
  capitalMovements: "capital_movements",
};

/** Pull order: parents before children so the UI never shows a loan without its client. */
export const PULL_ORDER: RowTableKey[] = [
  "users", "routes", "clients", "loans", "payments", "visits", "expenses", "cashBases", "cashClosings",
  "collaterals", "clientFiles", "capitalMovements", "audit",
];

const toSnakeKey = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamelKey = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const ISO_TS = /^\d{4}-\d{2}-\d{2}T/;

/** Columns that exist only in the database (or only in the app) and are not copied across. */
const SKIP_TO_DB = new Set(["created_at_local"]);
const SKIP_FROM_DB = new Set(["updated_at_db"]);

export function toRow(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = toSnakeKey(k);
    if (SKIP_TO_DB.has(key) || v === undefined) continue;
    out[key] = v;
  }
  return out;
}

export function fromRow<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (SKIP_FROM_DB.has(k)) continue;
    // Postgres returns "+00:00"; the app compares ISO strings, so normalise them to the "Z" form.
    out[toCamelKey(k)] = typeof v === "string" && ISO_TS.test(v) ? new Date(v).toISOString() : v;
  }
  return out as T;
}

// ---------- Settings row ↔ Organization ----------

export function settingsToOrganization(row: Record<string, unknown>): Organization {
  const o = fromRow<Record<string, unknown>>(row);
  return {
    id: "settings",
    name: String(o.businessName ?? ""),
    ownerName: String(o.ownerName ?? ""),
    phone: String(o.phone ?? ""),
    city: String(o.city ?? ""),
    currency: "COP",
    defaultInterestType: (o.defaultInterestType as Organization["defaultInterestType"]) ?? "flat",
    defaultInterestRate: Number(o.defaultInterestRate ?? 20),
    defaultFrequency: (o.defaultFrequency as Organization["defaultFrequency"]) ?? "weekly",
    defaultInstallments: Number(o.defaultInstallments ?? 4),
    skipSundays: Boolean(o.skipSundays),
    skipSaturdays: Boolean(o.skipSaturdays),
    skipHolidays: Boolean(o.skipHolidays),
    defaultLateFeeMode: (o.defaultLateFeeMode as Organization["defaultLateFeeMode"]) ?? "none",
    defaultLateFeeValue: Number(o.defaultLateFeeValue ?? 0),
    defaultGraceDays: Number(o.defaultGraceDays ?? 0),
    usuryRateEA: Number(o.usuryRateEa ?? 25),
    showUsuryCheck: Boolean(o.showUsuryCheck),
    lateThresholdInstallments: Number(o.lateThresholdInstallments ?? 3),
    receiptFooter: String(o.receiptFooter ?? ""),
  };
}

export function organizationToSettings(patch: Partial<Organization>): Record<string, unknown> {
  const { id: _id, name, currency: _c, usuryRateEA, ...rest } = patch;
  const row = toRow(rest as Record<string, unknown>);
  if (name !== undefined) row.business_name = name;
  if (usuryRateEA !== undefined) row.usury_rate_ea = usuryRateEA;
  row.updated_at = new Date().toISOString();
  return row;
}
