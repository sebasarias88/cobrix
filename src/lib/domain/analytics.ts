import { addDays, dateKeyOf, diffDays, eachDay, isHoliday, isSunday } from "./calendar";
import { computeClientScore, computeLoanState, isCashIn, splitPayment, type LoanState, type ScoreResult } from "./loan-math";
import type { Client, Loan, Payment, Route, User, Visit } from "./types";
import type { DbTables } from "../store/tables";

export interface DataIndex {
  clientById: Map<string, Client>;
  loanById: Map<string, Loan>;
  routeById: Map<string, Route>;
  userById: Map<string, User>;
  paymentsByLoan: Map<string, Payment[]>;
  loansByClient: Map<string, Loan[]>;
  visitsByLoan: Map<string, Visit[]>;
  visitsByClient: Map<string, Visit[]>;
  loanStates: Map<string, LoanState>;
  activeLoanByClient: Map<string, Loan>;
  scores: Map<string, ScoreResult>;
}

function group<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const arr = m.get(k);
    if (arr) arr.push(it);
    else m.set(k, [it]);
  }
  return m;
}

export function buildIndex(t: DbTables, asOf: string): DataIndex {
  const paymentsByLoan = group(t.payments, (p) => p.loanId);
  const loansByClient = group(t.loans, (l) => l.clientId);
  const visitsByLoan = group(t.visits, (v) => v.loanId);
  const visitsByClient = group(t.visits, (v) => v.clientId);
  const loanStates = new Map<string, LoanState>();
  const activeLoanByClient = new Map<string, Loan>();
  const threshold = t.organization.lateThresholdInstallments;

  for (const loan of t.loans) {
    loanStates.set(loan.id, computeLoanState(loan, paymentsByLoan.get(loan.id) ?? [], asOf, threshold));
    if (loan.status === "active") activeLoanByClient.set(loan.clientId, loan);
  }

  const scores = new Map<string, ScoreResult>();
  const recentFrom = addDays(asOf, -60);
  for (const c of t.clients) {
    const noPay = (visitsByClient.get(c.id) ?? []).filter((v) => dateKeyOf(v.visitedAt) >= recentFrom).length;
    scores.set(c.id, computeClientScore(loansByClient.get(c.id) ?? [], paymentsByLoan, asOf, noPay));
  }

  return {
    clientById: new Map(t.clients.map((c) => [c.id, c])),
    loanById: new Map(t.loans.map((l) => [l.id, l])),
    routeById: new Map(t.routes.map((r) => [r.id, r])),
    userById: new Map(t.users.map((u) => [u.id, u])),
    paymentsByLoan,
    loansByClient,
    visitsByLoan,
    visitsByClient,
    loanStates,
    activeLoanByClient,
    scores,
  };
}

// ---------- Portfolio ----------

export interface PortfolioSummary {
  activeLoans: number;
  activeClients: number;
  totalClients: number;
  capitalOnStreet: number;
  portfolioBalance: number;
  expectedInterest: number;
  arrears: number;
  lateLoans: number;
  defaultLoans: number;
  currentLoans: number;
  delinquencyRate: number; // % of balance in late/default loans
  balanceAtRisk: number;
}

export function portfolioSummary(t: DbTables, idx: DataIndex, routeId?: string): PortfolioSummary {
  let capitalOnStreet = 0;
  let portfolioBalance = 0;
  let arrears = 0;
  let late = 0;
  let def = 0;
  let current = 0;
  let atRisk = 0;
  let count = 0;
  const clients = new Set<string>();

  for (const loan of t.loans) {
    if (loan.status !== "active") continue;
    if (routeId && loan.routeId !== routeId) continue;
    const s = idx.loanStates.get(loan.id)!;
    if (s.health === "paid") continue;
    count++;
    clients.add(loan.clientId);
    capitalOnStreet += s.principalOutstanding;
    portfolioBalance += s.balance;
    arrears += s.arrears;
    if (s.health === "late") {
      late++;
      atRisk += s.balance;
    } else if (s.health === "default") {
      def++;
      atRisk += s.balance;
    } else current++;
  }

  return {
    activeLoans: count,
    activeClients: clients.size,
    totalClients: routeId ? t.clients.filter((c) => c.routeId === routeId).length : t.clients.length,
    capitalOnStreet,
    portfolioBalance,
    expectedInterest: portfolioBalance - capitalOnStreet,
    arrears,
    lateLoans: late,
    defaultLoans: def,
    currentLoans: current,
    delinquencyRate: portfolioBalance > 0 ? (atRisk / portfolioBalance) * 100 : 0,
    balanceAtRisk: atRisk,
  };
}

// ---------- Period metrics ----------

export interface PeriodMetrics {
  collected: number;
  collectedCapital: number;
  interestEarned: number;
  disbursed: number;
  newLoans: number;
  renewals: number;
  paymentsCount: number;
  expenses: number;
  netProfit: number;
  visitsWithoutPayment: number;
}

export interface DailyPoint {
  date: string;
  collected: number;
  interest: number;
  disbursed: number;
  expenses: number;
}

export function inRange(dateKey: string, from: string, to: string) {
  return dateKey >= from && dateKey <= to;
}

export function periodMetrics(t: DbTables, idx: DataIndex, from: string, to: string, routeId?: string): PeriodMetrics {
  let collected = 0;
  let collectedCapital = 0;
  let interest = 0;
  let paymentsCount = 0;
  for (const p of t.payments) {
    if (p.voided || (routeId && p.routeId !== routeId)) continue;
    if (!inRange(dateKeyOf(p.paidAt), from, to)) continue;
    const loan = idx.loanById.get(p.loanId);
    if (!loan) continue;
    if (p.kind === "opening") continue;
    const split = splitPayment(loan, p.amount, p.kind);
    interest += split.interest;
    if (isCashIn(p)) {
      collected += p.amount;
      collectedCapital += split.capital;
      paymentsCount++;
    }
  }
  let disbursed = 0;
  let newLoans = 0;
  let renewals = 0;
  for (const l of t.loans) {
    if (l.status === "cancelled" || (routeId && l.routeId !== routeId)) continue;
    if (!inRange(l.startDate, from, to)) continue;
    disbursed += l.disbursedAmount;
    if (l.renewedFromId) renewals++;
    else newLoans++;
  }
  const expenses = t.expenses
    .filter((e) => (!routeId || e.routeId === routeId) && inRange(e.date, from, to))
    .reduce((s, e) => s + e.amount, 0);
  const visitsWithoutPayment = t.visits.filter((v) => (!routeId || v.routeId === routeId) && inRange(dateKeyOf(v.visitedAt), from, to)).length;

  return {
    collected,
    collectedCapital,
    interestEarned: interest,
    disbursed,
    newLoans,
    renewals,
    paymentsCount,
    expenses,
    netProfit: interest - expenses,
    visitsWithoutPayment,
  };
}

export function dailySeries(t: DbTables, idx: DataIndex, from: string, to: string, routeId?: string): DailyPoint[] {
  const map = new Map<string, DailyPoint>(eachDay(from, to).map((d) => [d, { date: d, collected: 0, interest: 0, disbursed: 0, expenses: 0 }]));
  for (const p of t.payments) {
    if (p.voided || (routeId && p.routeId !== routeId)) continue;
    const pt = map.get(dateKeyOf(p.paidAt));
    if (!pt) continue;
    const loan = idx.loanById.get(p.loanId);
    if (!loan) continue;
    if (p.kind === "opening") continue;
    pt.interest += splitPayment(loan, p.amount, p.kind).interest;
    if (isCashIn(p)) pt.collected += p.amount;
  }
  for (const l of t.loans) {
    if (l.status === "cancelled" || (routeId && l.routeId !== routeId)) continue;
    const pt = map.get(l.startDate);
    if (pt) pt.disbursed += l.disbursedAmount;
  }
  for (const e of t.expenses) {
    if (routeId && e.routeId !== routeId) continue;
    const pt = map.get(e.date);
    if (pt) pt.expenses += e.amount;
  }
  return [...map.values()];
}

/** Groups daily points into weeks or months when the range is long. */
export function bucketSeries(points: DailyPoint[], mode: "day" | "week" | "month"): (DailyPoint & { label: string })[] {
  if (mode === "day") return points.map((p) => ({ ...p, label: p.date }));
  const buckets = new Map<string, DailyPoint & { label: string }>();
  for (const p of points) {
    let key: string;
    if (mode === "month") key = p.date.slice(0, 7) + "-01";
    else {
      const d = new Date(p.date + "T12:00:00");
      const dow = (d.getDay() + 6) % 7; // monday = 0
      key = addDays(p.date, -dow);
    }
    const b = buckets.get(key) ?? { date: key, label: key, collected: 0, interest: 0, disbursed: 0, expenses: 0 };
    b.collected += p.collected;
    b.interest += p.interest;
    b.disbursed += p.disbursed;
    b.expenses += p.expenses;
    buckets.set(key, b);
  }
  return [...buckets.values()];
}

// ---------- Daily collection ----------

export interface CollectionItem {
  loan: Loan;
  client: Client;
  state: LoanState;
  expectedToday: number;
  paidToday: number;
  paymentsToday: Payment[];
  visitToday: Visit | null;
  status: "pending" | "paid" | "partial" | "missed";
  score: ScoreResult | undefined;
}

export function isCollectableDay(key: string, t: DbTables) {
  return !(t.organization.skipSundays && isSunday(key)) && !(t.organization.skipHolidays && isHoliday(key));
}

export function collectionList(t: DbTables, idx: DataIndex, asOf: string, routeId?: string): CollectionItem[] {
  const items: CollectionItem[] = [];
  for (const loan of t.loans) {
    if (loan.status !== "active" && !(loan.status === "paid" && loan.closedAt && dateKeyOf(loan.closedAt) === asOf)) continue;
    if (routeId && loan.routeId !== routeId) continue;
    if (loan.startDate >= asOf) continue;
    const client = idx.clientById.get(loan.clientId);
    if (!client) continue;
    const pays = (idx.paymentsByLoan.get(loan.id) ?? []).filter((p) => !p.voided && dateKeyOf(p.paidAt) === asOf);
    const paidToday = pays.reduce((s, p) => s + p.amount, 0);
    // State before today's payments, to know what was expected when the day started.
    const stateStart = computeLoanState(loan, (idx.paymentsByLoan.get(loan.id) ?? []).filter((p) => dateKeyOf(p.paidAt) < asOf), asOf, t.organization.lateThresholdInstallments);
    const expectedToday = stateStart.suggestedCollection;
    const visitToday = (idx.visitsByLoan.get(loan.id) ?? []).filter((v) => dateKeyOf(v.visitedAt) === asOf).at(-1) ?? null;
    if (expectedToday <= 0 && paidToday <= 0) continue;

    let status: CollectionItem["status"] = "pending";
    if (paidToday > 0) status = paidToday >= Math.min(expectedToday, loan.installmentAmount) ? "paid" : "partial";
    else if (visitToday) status = "missed";

    items.push({
      loan,
      client,
      state: idx.loanStates.get(loan.id)!,
      expectedToday,
      paidToday,
      paymentsToday: pays,
      visitToday,
      status,
      score: idx.scores.get(client.id),
    });
  }
  return items.sort((a, b) => a.client.routeOrder - b.client.routeOrder);
}

export interface RouteProgress {
  route: Route;
  collector: User | undefined;
  expected: number;
  collected: number;
  total: number;
  done: number;
  missed: number;
}

export function routesProgress(t: DbTables, idx: DataIndex, asOf: string): RouteProgress[] {
  return t.routes
    .filter((r) => r.active)
    .map((route) => {
      const list = collectionList(t, idx, asOf, route.id);
      return {
        route,
        collector: route.collectorId ? idx.userById.get(route.collectorId) : undefined,
        expected: list.reduce((s, i) => s + Math.min(i.expectedToday, i.loan.installmentAmount * 3), 0),
        collected: t.payments
          .filter((p) => !p.voided && isCashIn(p) && p.routeId === route.id && dateKeyOf(p.paidAt) === asOf)
          .reduce((s, p) => s + p.amount, 0),
        total: list.length,
        done: list.filter((i) => i.status === "paid" || i.status === "partial").length,
        missed: list.filter((i) => i.status === "missed").length,
      };
    });
}

// ---------- Cash ----------

export interface CashSummary {
  date: string;
  routeId: string;
  base: number;
  collected: number;
  transfers: number;
  disbursed: number;
  expenses: number;
  expectedCash: number;
  closed: boolean;
}

export function cashSummary(t: DbTables, date: string, routeId: string): CashSummary {
  const base = t.cashBases.filter((b) => b.date === date && b.routeId === routeId).reduce((s, b) => s + b.amount, 0);
  const pays = t.payments.filter((p) => !p.voided && isCashIn(p) && p.routeId === routeId && dateKeyOf(p.paidAt) === date);
  const collectedCash = pays.filter((p) => p.method === "cash").reduce((s, p) => s + p.amount, 0);
  const transfers = pays.filter((p) => p.method === "transfer").reduce((s, p) => s + p.amount, 0);
  const disbursed = t.loans
    .filter((l) => l.status !== "cancelled" && l.routeId === routeId && l.startDate === date)
    .reduce((s, l) => s + l.disbursedAmount, 0);
  const expenses = t.expenses.filter((e) => e.date === date && e.routeId === routeId).reduce((s, e) => s + e.amount, 0);
  return {
    date,
    routeId,
    base,
    collected: collectedCash,
    transfers,
    disbursed,
    expenses,
    expectedCash: base + collectedCash - disbursed - expenses,
    closed: t.cashClosings.some((c) => c.date === date && c.routeId === routeId),
  };
}

// ---------- Projection ----------

export interface ProjectionPoint {
  date: string;
  expected: number;
  cumulative: number;
}

export function cashflowProjection(t: DbTables, idx: DataIndex, from: string, days: number): ProjectionPoint[] {
  const to = addDays(from, days - 1);
  const map = new Map<string, number>(eachDay(from, to).map((d) => [d, 0]));
  for (const loan of t.loans) {
    if (loan.status !== "active") continue;
    const state = idx.loanStates.get(loan.id)!;
    let remainingPaid = state.paid;
    let arrears = 0;
    for (const inst of loan.schedule) {
      const covered = Math.min(inst.amount, remainingPaid);
      remainingPaid -= covered;
      const rest = inst.amount - covered;
      if (rest <= 0) continue;
      if (inst.dueDate < from) arrears += rest;
      else if (map.has(inst.dueDate)) map.set(inst.dueDate, (map.get(inst.dueDate) ?? 0) + rest);
    }
    // Assume half of the arrears gets recovered over the first week.
    if (arrears > 0) {
      const share = (arrears * 0.5) / 6;
      for (let i = 0; i < 6; i++) {
        const k = addDays(from, i);
        if (map.has(k)) map.set(k, (map.get(k) ?? 0) + share);
      }
    }
  }
  let cum = 0;
  return [...map.entries()].map(([date, expected]) => {
    cum += expected;
    return { date, expected: Math.round(expected), cumulative: Math.round(cum) };
  });
}

// ---------- Rankings ----------

export function topDebtors(t: DbTables, idx: DataIndex, limit = 8, routeId?: string) {
  return t.loans
    .filter((l) => l.status === "active" && (!routeId || l.routeId === routeId))
    .map((l) => ({ loan: l, client: idx.clientById.get(l.clientId)!, state: idx.loanStates.get(l.id)! }))
    .filter((x) => x.client && x.state.overdueCount > 0)
    .sort((a, b) => b.state.arrears - a.state.arrears)
    .slice(0, limit);
}

export function loansEndingSoon(t: DbTables, idx: DataIndex, maxRemainingInstallments = 3) {
  return t.loans
    .filter((l) => l.status === "active")
    .map((l) => ({ loan: l, client: idx.clientById.get(l.clientId)!, state: idx.loanStates.get(l.id)!, score: idx.scores.get(l.clientId) }))
    .filter((x) => x.client && x.loan.installmentsCount - x.state.installmentsCovered <= maxRemainingInstallments && x.state.balance > 0)
    .sort((a, b) => a.state.balance - b.state.balance);
}

export function collectorPerformance(t: DbTables, idx: DataIndex, from: string, to: string) {
  return t.users
    .filter((u) => u.role === "collector")
    .map((u) => {
      const pays = t.payments.filter((p) => !p.voided && isCashIn(p) && p.collectorId === u.id && inRange(dateKeyOf(p.paidAt), from, to));
      const visits = t.visits.filter((v) => v.collectorId === u.id && inRange(dateKeyOf(v.visitedAt), from, to));
      const route = t.routes.find((r) => r.collectorId === u.id);
      const differences = t.cashClosings.filter((c) => c.collectorId === u.id && inRange(c.date, from, to)).reduce((s, c) => s + c.difference, 0);
      const effectiveness = pays.length + visits.length > 0 ? (pays.length / (pays.length + visits.length)) * 100 : 0;
      return {
        user: u,
        route,
        collected: pays.reduce((s, p) => s + p.amount, 0),
        payments: pays.length,
        visitsWithoutPayment: visits.length,
        effectiveness,
        cashDifference: differences,
      };
    });
}

export function daysSince(iso: string | null, asOf: string) {
  return iso ? diffDays(asOf, dateKeyOf(iso)) : null;
}
