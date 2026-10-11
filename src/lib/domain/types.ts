// Core domain types for Cobrix.
// Dates are stored as ISO strings: "YYYY-MM-DD" for calendar days, full ISO for timestamps.

export type ID = string;

export type Role = "owner" | "admin" | "collector";

export type LoanFrequency = "daily" | "weekly" | "biweekly" | "monthly";

export type LoanStatus = "active" | "paid" | "renewed" | "cancelled";

export type PaymentMethod = "cash" | "transfer";

export type PaymentKind = "installment" | "partial" | "renewal";

export type VisitResult = "no_payment" | "not_home" | "promise";

export type ExpenseCategory = "fuel" | "food" | "transport" | "maintenance" | "other";

export type ClientScore = "green" | "yellow" | "red" | "new";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface Organization {
  id: ID;
  name: string;
  ownerName: string;
  phone: string;
  city: string;
  currency: "COP";
  defaultInterestRate: number; // % over the loan term (flat)
  defaultFrequency: LoanFrequency;
  defaultInstallments: number;
  skipSundays: boolean;
  skipHolidays: boolean;
  usuryRateEA: number; // effective annual %, configurable
  showUsuryCheck: boolean;
  lateThresholdInstallments: number; // overdue installments to flag as "en mora"
  receiptFooter: string;
}

export interface User {
  id: ID;
  name: string;
  role: Role;
  phone: string;
  avatarColor: string;
  active: boolean;
}

export interface Route {
  id: ID;
  name: string;
  description: string;
  color: string;
  collectorId: ID | null;
  zoneCenter: GeoPoint;
  active: boolean;
}

export interface Reference {
  name: string;
  phone: string;
  relationship: string;
}

export interface Client {
  id: ID;
  firstName: string;
  lastName: string;
  documentId: string;
  phone: string;
  address: string;
  neighborhood: string;
  city: string;
  location: GeoPoint | null;
  routeId: ID;
  routeOrder: number;
  occupation: string;
  businessName: string;
  reference: Reference | null;
  guarantor: Reference | null;
  notes: string;
  blocked: boolean;
  createdAt: string;
}

export interface Installment {
  number: number;
  dueDate: string; // YYYY-MM-DD
  amount: number;
}

export interface Loan {
  id: ID;
  code: string; // human readable, e.g. P-0042
  clientId: ID;
  routeId: ID;
  principal: number;
  interestRate: number; // flat % over the full term
  frequency: LoanFrequency;
  installmentsCount: number;
  startDate: string; // disbursement date
  skipSundays: boolean;
  skipHolidays: boolean;
  totalAmount: number;
  installmentAmount: number;
  schedule: Installment[];
  status: LoanStatus;
  renewedFromId: ID | null;
  renewedToId: ID | null;
  disbursedAmount: number; // principal minus balance absorbed from a renewed loan
  createdBy: ID;
  createdAt: string;
  closedAt: string | null;
  notes: string;
}

export interface Payment {
  id: ID;
  receiptNo: number;
  loanId: ID;
  clientId: ID;
  routeId: ID;
  amount: number;
  kind: PaymentKind;
  method: PaymentMethod;
  paidAt: string; // ISO timestamp
  collectorId: ID;
  location: GeoPoint | null;
  note: string;
  voided: boolean;
  voidReason: string | null;
  voidedBy: ID | null;
  voidedAt: string | null;
}

export interface Visit {
  id: ID;
  loanId: ID;
  clientId: ID;
  routeId: ID;
  result: VisitResult;
  note: string;
  promiseDate: string | null;
  visitedAt: string;
  collectorId: ID;
  location: GeoPoint | null;
}

export interface Expense {
  id: ID;
  date: string; // YYYY-MM-DD
  routeId: ID;
  collectorId: ID;
  category: ExpenseCategory;
  concept: string;
  amount: number;
  createdAt: string;
}

export interface CashBase {
  id: ID;
  date: string;
  routeId: ID;
  amount: number;
}

export interface CashClosing {
  id: ID;
  date: string;
  routeId: ID;
  collectorId: ID;
  base: number;
  collected: number;
  disbursed: number;
  expenses: number;
  expected: number;
  counted: number;
  difference: number;
  notes: string;
  closedAt: string;
  closedBy: ID;
}

export type AuditAction =
  | "client.create"
  | "client.update"
  | "loan.create"
  | "loan.renew"
  | "loan.cancel"
  | "payment.create"
  | "payment.void"
  | "visit.create"
  | "expense.create"
  | "cash.close"
  | "route.update"
  | "settings.update"
  | "demo.reset";

export interface AuditEntry {
  id: ID;
  at: string;
  userId: ID;
  action: AuditAction;
  entityId: ID | null;
  detail: string;
}

export interface Session {
  userId: ID;
  startedAt: string;
}
