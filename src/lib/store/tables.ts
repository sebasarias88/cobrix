import type {
  AuditEntry,
  CapitalMovement,
  CashBase,
  CashClosing,
  Client,
  ClientFile,
  Collateral,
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
  collaterals: Collateral[];
  clientFiles: ClientFile[];
  capitalMovements: CapitalMovement[];
  counters: { loan: number; receipt: number };
}

/** Store keys that are synced row by row with a database table. */
export type RowTableKey =
  | "users" | "routes" | "clients" | "loans" | "payments" | "visits" | "expenses" | "cashBases" | "cashClosings"
  | "audit" | "collaterals" | "clientFiles" | "capitalMovements";

/** A change made on this phone that still has to reach the server (kept across reloads and offline). */
export interface OutboxOp {
  id: string;
  table: RowTableKey | "organization";
  kind: "insert" | "update";
  rowId: string;
  data: Record<string, unknown>;
  createdAt: string;
}

export interface SyncError {
  at: string;
  table: string;
  message: string;
}

const emptyOrganization: Organization = {
  id: "",
  name: "",
  ownerName: "",
  phone: "",
  city: "",
  currency: "COP",
  defaultInterestType: "flat",
  defaultInterestRate: 20,
  defaultFrequency: "weekly",
  defaultInstallments: 4,
  skipSundays: true,
  skipSaturdays: false,
  skipHolidays: true,
  defaultLateFeeMode: "none",
  defaultLateFeeValue: 0,
  defaultGraceDays: 0,
  usuryRateEA: 25,
  showUsuryCheck: false,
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
  collaterals: [],
  clientFiles: [],
  capitalMovements: [],
  counters: { loan: 0, receipt: 0 },
});

