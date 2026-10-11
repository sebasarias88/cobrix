import { addDays, addMonths, dateKeyOf, diffDays, nextCollectableDay } from "./calendar";
import type { ClientScore, Installment, Loan, LoanFrequency, Payment } from "./types";

export const FREQUENCY_LABEL: Record<LoanFrequency, string> = {
  daily: "Diario",
  weekly: "Semanal",
  biweekly: "Quincenal",
  monthly: "Mensual",
};

export const FREQUENCY_UNIT: Record<LoanFrequency, [string, string]> = {
  daily: ["día", "días"],
  weekly: ["semana", "semanas"],
  biweekly: ["quincena", "quincenas"],
  monthly: ["mes", "meses"],
};

export interface LoanTermsInput {
  principal: number;
  interestRate: number;
  frequency: LoanFrequency;
  installmentsCount: number;
  startDate: string;
  skipSundays: boolean;
  skipHolidays: boolean;
}

export interface LoanQuote {
  totalAmount: number;
  interestAmount: number;
  installmentAmount: number;
  schedule: Installment[];
  lastDueDate: string;
  termDays: number;
  effectiveAnnualRate: number; // %
  effectiveMonthlyRate: number; // %
}

function roundTo(value: number, step: number) {
  return Math.round(value / step) * step;
}

export function buildSchedule(input: LoanTermsInput, installmentAmount: number, totalAmount: number): Installment[] {
  const { frequency, installmentsCount: n, startDate, skipSundays, skipHolidays } = input;
  const schedule: Installment[] = [];
  let lastDue = startDate;

  for (let i = 1; i <= n; i++) {
    let base: string;
    switch (frequency) {
      case "daily":
        base = addDays(lastDue, 1);
        break;
      case "weekly":
        base = addDays(startDate, 7 * i);
        break;
      case "biweekly":
        base = addDays(startDate, 15 * i);
        break;
      case "monthly":
        base = addMonths(startDate, i);
        break;
    }
    let due = nextCollectableDay(base, skipSundays, skipHolidays);
    if (due <= lastDue) due = nextCollectableDay(addDays(lastDue, 1), skipSundays, skipHolidays);
    lastDue = due;
    const amount = i === n ? totalAmount - installmentAmount * (n - 1) : installmentAmount;
    schedule.push({ number: i, dueDate: due, amount });
  }
  return schedule;
}

/** Daily internal rate of return solving principal = Σ amount / (1+r)^days. */
function dailyIrr(principal: number, startDate: string, schedule: Installment[]): number {
  if (principal <= 0 || schedule.length === 0) return 0;
  const flows = schedule.map((s) => ({ t: Math.max(1, diffDays(s.dueDate, startDate)), a: s.amount }));
  const npv = (r: number) => flows.reduce((acc, f) => acc + f.a / Math.pow(1 + r, f.t), 0) - principal;
  let lo = 0;
  let hi = 0.5;
  if (npv(lo) <= 0) return 0;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function quoteLoan(input: LoanTermsInput): LoanQuote {
  const principal = Math.max(0, Math.round(input.principal));
  const n = Math.max(1, Math.round(input.installmentsCount));
  const totalAmount = Math.round(principal * (1 + input.interestRate / 100));

  let installmentAmount = roundTo(totalAmount / n, 100);
  const last = totalAmount - installmentAmount * (n - 1);
  if (last <= 0 || last > installmentAmount * 1.5) installmentAmount = Math.floor(totalAmount / n);

  const schedule = buildSchedule({ ...input, principal, installmentsCount: n }, installmentAmount, totalAmount);
  const lastDueDate = schedule[schedule.length - 1]?.dueDate ?? input.startDate;
  const r = dailyIrr(principal, input.startDate, schedule);

  return {
    totalAmount,
    interestAmount: totalAmount - principal,
    installmentAmount,
    schedule,
    lastDueDate,
    termDays: diffDays(lastDueDate, input.startDate),
    effectiveAnnualRate: (Math.pow(1 + r, 365) - 1) * 100,
    effectiveMonthlyRate: (Math.pow(1 + r, 30) - 1) * 100,
  };
}

// ---------- Loan state ----------

export type LoanHealth = "current" | "late" | "default" | "paid" | "renewed" | "cancelled";

export interface LoanState {
  paid: number;
  balance: number;
  progress: number; // 0..1
  installmentsCovered: number;
  overdueCount: number;
  arrears: number; // amount that should have been paid by asOf and wasn't
  daysLate: number;
  dueToday: number; // amount of installments due exactly on asOf still uncovered
  suggestedCollection: number; // arrears including today's installment
  nextDue: { number: number; dueDate: string; remaining: number } | null;
  principalOutstanding: number;
  interestEarned: number;
  capitalRecovered: number;
  health: LoanHealth;
  lastPaymentAt: string | null;
}

export function validPayments(payments: Payment[]) {
  return payments.filter((p) => !p.voided);
}

export function computeLoanState(
  loan: Loan,
  loanPayments: Payment[],
  asOf: string,
  lateThreshold = 3,
): LoanState {
  const pays = validPayments(loanPayments).filter((p) => dateKeyOf(p.paidAt) <= asOf);
  const paid = Math.min(loan.totalAmount, pays.reduce((s, p) => s + p.amount, 0));
  const balance = Math.max(0, loan.totalAmount - paid);

  let cumulative = 0;
  let covered = 0;
  let overdueCount = 0;
  let expectedByNow = 0;
  let dueToday = 0;
  let firstUncovered: Installment | null = null;
  let firstUncoveredRemaining = 0;

  for (const inst of loan.schedule) {
    const before = cumulative;
    cumulative += inst.amount;
    const coveredAmount = Math.max(0, Math.min(inst.amount, paid - before));
    const remaining = inst.amount - coveredAmount;
    if (remaining <= 0) covered++;
    else if (!firstUncovered) {
      firstUncovered = inst;
      firstUncoveredRemaining = remaining;
    }
    if (inst.dueDate <= asOf) expectedByNow += inst.amount;
    if (remaining > 0 && inst.dueDate < asOf) overdueCount++;
    if (inst.dueDate === asOf) dueToday += remaining;
  }

  const arrears = Math.max(0, expectedByNow - paid);
  const daysLate = firstUncovered && firstUncovered.dueDate < asOf ? diffDays(asOf, firstUncovered.dueDate) : 0;
  const ratio = loan.totalAmount > 0 ? loan.principal / loan.totalAmount : 1;

  let health: LoanHealth;
  if (loan.status === "renewed") health = "renewed";
  else if (loan.status === "cancelled") health = "cancelled";
  else if (balance <= 0 || loan.status === "paid") health = "paid";
  else if (overdueCount >= lateThreshold) health = "default";
  else if (overdueCount > 0) health = "late";
  else health = "current";

  const lastPayment = pays.reduce<string | null>((acc, p) => (!acc || p.paidAt > acc ? p.paidAt : acc), null);

  return {
    paid,
    balance,
    progress: loan.totalAmount > 0 ? paid / loan.totalAmount : 0,
    installmentsCovered: covered,
    overdueCount,
    arrears,
    daysLate,
    dueToday,
    suggestedCollection: Math.min(balance, Math.max(arrears, dueToday)),
    nextDue: firstUncovered
      ? { number: firstUncovered.number, dueDate: firstUncovered.dueDate, remaining: firstUncoveredRemaining }
      : null,
    principalOutstanding: Math.round(balance * ratio),
    interestEarned: Math.round(paid * (1 - ratio)),
    capitalRecovered: Math.round(paid * ratio),
    health,
    lastPaymentAt: lastPayment,
  };
}

/** Breakdown of a single payment into capital and interest using the loan's ratio. */
export function splitPayment(loan: Loan, amount: number) {
  const ratio = loan.totalAmount > 0 ? loan.principal / loan.totalAmount : 1;
  const capital = Math.round(amount * ratio);
  return { capital, interest: amount - capital };
}

// ---------- Client score ----------

export interface ScoreResult {
  score: ClientScore;
  points: number; // 0..100
  onTimeRate: number; // 0..1
  avgDaysLate: number;
  evaluatedInstallments: number;
}

export function computeClientScore(
  loans: Loan[],
  paymentsByLoan: Map<string, Payment[]>,
  asOf: string,
  noPaymentVisits: number,
): ScoreResult {
  let evaluated = 0;
  let onTime = 0;
  let lateDaysSum = 0;
  let currentOverdue = 0;

  for (const loan of loans) {
    if (loan.status === "cancelled") continue;
    const pays = validPayments(paymentsByLoan.get(loan.id) ?? []).sort((a, b) => a.paidAt.localeCompare(b.paidAt));
    let target = 0;
    let pIdx = 0;
    let cum = 0;
    for (const inst of loan.schedule) {
      if (inst.dueDate > asOf) break;
      target += inst.amount;
      while (pIdx < pays.length && cum < target) {
        cum += pays[pIdx].amount;
        pIdx++;
      }
      evaluated++;
      if (cum >= target) {
        const payDay = dateKeyOf(pays[Math.max(0, pIdx - 1)].paidAt);
        const late = Math.max(0, diffDays(payDay, inst.dueDate));
        lateDaysSum += late;
        if (late <= 1) onTime++;
      } else {
        const late = Math.max(0, diffDays(asOf, inst.dueDate));
        lateDaysSum += late;
        if (inst.dueDate < asOf) currentOverdue++;
        else onTime++;
      }
    }
  }

  if (evaluated < 4) {
    return { score: "new", points: 60, onTimeRate: evaluated ? onTime / evaluated : 1, avgDaysLate: 0, evaluatedInstallments: evaluated };
  }

  const onTimeRate = onTime / evaluated;
  const avgDaysLate = lateDaysSum / evaluated;
  let points = onTimeRate * 100 - Math.min(30, currentOverdue * 4) - Math.min(15, noPaymentVisits * 1.5);
  points = Math.max(0, Math.min(100, Math.round(points)));

  const score: ClientScore = points >= 75 ? "green" : points >= 50 ? "yellow" : "red";
  return { score, points, onTimeRate, avgDaysLate, evaluatedInstallments: evaluated };
}

export const SCORE_META: Record<ClientScore, { label: string; tone: "success" | "warning" | "danger" | "info"; hint: string }> = {
  green: { label: "Excelente", tone: "success", hint: "Paga puntual. Apto para renovar y subir monto." },
  yellow: { label: "Regular", tone: "warning", hint: "Se atrasa a veces. Renovar con el mismo monto." },
  red: { label: "Riesgoso", tone: "danger", hint: "Atrasos frecuentes. No se recomienda renovar." },
  new: { label: "Nuevo", tone: "info", hint: "Aún no hay historial suficiente." },
};

export const HEALTH_META: Record<LoanHealth, { label: string; tone: "success" | "warning" | "danger" | "info" | "neutral" }> = {
  current: { label: "Al día", tone: "success" },
  late: { label: "Atrasado", tone: "warning" },
  default: { label: "En mora", tone: "danger" },
  paid: { label: "Pagado", tone: "info" },
  renewed: { label: "Renovado", tone: "neutral" },
  cancelled: { label: "Anulado", tone: "neutral" },
};
