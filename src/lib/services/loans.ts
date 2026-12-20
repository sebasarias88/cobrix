import { money } from "../format";
import { useDb, uid } from "../store/db";
import { insertRow, updateRow } from "../store/write";
import { quoteLoan, computeLoanState, type LoanTermsInput } from "../domain/loan-math";
import { todayKey } from "../domain/calendar";
import type { LateFeeMode, Loan, Payment } from "../domain/types";
import { audit, currentUser, latency, ServiceError } from "./base";

export interface LateFeeTerms {
  lateFeeMode: LateFeeMode;
  lateFeeValue: number;
  graceDays: number;
}

export interface CreateLoanInput extends LoanTermsInput, Partial<LateFeeTerms> {
  clientId: string;
  notes?: string;
}

function nextLoanCode() {
  const n = useDb.getState().counters.loan + 1;
  useDb.setState((s) => ({ counters: { ...s.counters, loan: n } }));
  // Provisional on the phone; the server assigns the final number when it syncs.
  return `P-${String(n).padStart(4, "0")}`;
}

function nextReceipt() {
  const n = useDb.getState().counters.receipt + 1;
  useDb.setState((s) => ({ counters: { ...s.counters, receipt: n } }));
  return n;
}

function buildLoan(input: CreateLoanInput, routeId: string, extra: Partial<Loan> = {}): Loan {
  const quote = quoteLoan(input);
  const org = useDb.getState().organization;
  return {
    id: uid("loan"),
    code: nextLoanCode(),
    clientId: input.clientId,
    routeId,
    principal: Math.round(input.principal),
    interestType: input.interestType ?? "flat",
    interestRate: input.interestRate,
    frequency: input.frequency,
    installmentsCount: input.installmentsCount,
    startDate: input.startDate,
    skipSundays: input.skipSundays,
    skipSaturdays: input.skipSaturdays ?? false,
    skipHolidays: input.skipHolidays,
    lateFeeMode: input.lateFeeMode ?? org.defaultLateFeeMode ?? "none",
    lateFeeValue: input.lateFeeValue ?? org.defaultLateFeeValue ?? 0,
    graceDays: input.graceDays ?? org.defaultGraceDays ?? 0,
    totalAmount: quote.totalAmount,
    installmentAmount: quote.installmentAmount,
    schedule: quote.schedule,
    status: "active",
    renewedFromId: null,
    renewedToId: null,
    disbursedAmount: Math.round(input.principal),
    createdBy: currentUser().id,
    createdAt: new Date().toISOString(),
    closedAt: null,
    notes: input.notes ?? "",
    ...extra,
  };
}

function guardClient(clientId: string) {
  const state = useDb.getState();
  const client = state.clients.find((c) => c.id === clientId);
  if (!client) throw new ServiceError("Cliente no encontrado");
  if (client.blocked) throw new ServiceError("El cliente está bloqueado para nuevos préstamos");
  return client;
}

export const loanService = {
  async create(input: CreateLoanInput): Promise<Loan> {
    await latency(300);
    const client = guardClient(input.clientId);
    if (input.principal <= 0) throw new ServiceError("El monto debe ser mayor a cero");
    if (useDb.getState().loans.some((l) => l.clientId === client.id && l.status === "active")) {
      throw new ServiceError("El cliente ya tiene un préstamo activo. Usa Renovar.");
    }
    const loan = buildLoan(input, client.routeId);
    insertRow("loans", loan);
    audit("loan.create", loan.id, `Creó préstamo ${loan.code} por ${money(loan.principal)} a ${client.firstName} ${client.lastName}`);
    return loan;
  },

  /**
   * Moves a loan that started on paper into Cobrix: same terms and dates, plus one "opening" payment
   * with what the client had already paid. That amount is not counted as cash collected today.
   */
  async createExisting(input: CreateLoanInput & { alreadyPaid: number; paidUntil?: string }): Promise<Loan> {
    await latency(150);
    const client = guardClient(input.clientId);
    if (input.principal <= 0) throw new ServiceError("El monto debe ser mayor a cero");
    const loan = buildLoan(input, client.routeId);
    const paid = Math.max(0, Math.min(Math.round(input.alreadyPaid), loan.totalAmount));
    if (paid >= loan.totalAmount) {
      loan.status = "paid";
      loan.closedAt = new Date().toISOString();
    }
    insertRow("loans", loan);
    if (paid > 0) {
      const opening: Payment = {
        id: uid("pay"), receiptNo: nextReceipt(), loanId: loan.id, clientId: loan.clientId, routeId: loan.routeId, amount: paid,
        kind: "opening", method: "cash", paidAt: new Date(`${input.paidUntil ?? todayKey()}T12:00:00`).toISOString(),
        collectorId: currentUser().id, location: null, note: "Pagado antes de pasar a Cobrix (libreta)",
        voided: false, voidReason: null, voidedBy: null, voidedAt: null,
      };
      insertRow("payments", opening);
    }
    audit("import.run", loan.id, `Pasó a Cobrix el préstamo ${loan.code} de ${client.firstName} ${client.lastName} (ya pagado ${money(paid)})`);
    return loan;
  },

  /** Renews an active loan: the pending balance is absorbed by the new loan and discounted from the cash disbursed. */
  async renew(loanId: string, input: Omit<CreateLoanInput, "clientId">): Promise<Loan> {
    await latency(300);
    const state = useDb.getState();
    const old = state.loans.find((l) => l.id === loanId);
    if (!old || old.status !== "active") throw new ServiceError("Solo se pueden renovar préstamos activos");
    const pays = state.payments.filter((p) => p.loanId === old.id);
    const st = computeLoanState(old, pays, todayKey());
    if (input.principal < st.balance) throw new ServiceError("El nuevo monto debe cubrir el saldo pendiente");

    const user = currentUser();
    const newLoan = buildLoan({ ...input, clientId: old.clientId }, old.routeId, {
      renewedFromId: old.id,
      disbursedAmount: Math.round(input.principal - st.balance),
    });
    insertRow("loans", newLoan);
    if (st.balance > 0) {
      insertRow("payments", {
        id: uid("pay"), receiptNo: nextReceipt(), loanId: old.id, clientId: old.clientId, routeId: old.routeId, amount: st.balance,
        kind: "renewal", method: "cash", paidAt: new Date().toISOString(), collectorId: user.id, location: null,
        note: `Saldo cruzado con ${newLoan.code}`, voided: false, voidReason: null, voidedBy: null, voidedAt: null,
      });
    }
    updateRow("loans", old.id, { status: "renewed", renewedToId: newLoan.id, closedAt: new Date().toISOString() });
    audit("loan.renew", newLoan.id, `Renovó ${old.code} → ${newLoan.code}. Saldo cruzado ${money(st.balance)}, entregado ${money(newLoan.disbursedAmount)}`);
    return newLoan;
  },

  async cancel(loanId: string, reason: string) {
    await latency();
    const loan = useDb.getState().loans.find((l) => l.id === loanId);
    if (!loan) throw new ServiceError("Préstamo no encontrado");
    if (useDb.getState().payments.some((p) => p.loanId === loanId && !p.voided && p.kind !== "opening")) {
      throw new ServiceError("No se puede anular un préstamo con pagos. Anula los pagos primero.");
    }
    updateRow("loans", loanId, { status: "cancelled", closedAt: new Date().toISOString(), notes: `${loan.notes}\nAnulado: ${reason}`.trim() });
    audit("loan.cancel", loanId, `Anuló préstamo ${loan.code}: ${reason}`);
  },

  /** Gives a loan up as lost: it leaves the portfolio and its pending capital is reported as a loss. */
  async writeOff(loanId: string, reason: string) {
    await latency();
    if (!reason.trim()) throw new ServiceError("Escribe el motivo");
    const loan = useDb.getState().loans.find((l) => l.id === loanId);
    if (!loan || loan.status !== "active") throw new ServiceError("Solo se pueden dar por perdidos préstamos activos");
    updateRow("loans", loanId, { status: "written_off", closedAt: new Date().toISOString(), notes: `${loan.notes}\nPerdido: ${reason}`.trim() });
    audit("loan.write_off", loanId, `Dio por perdido el préstamo ${loan.code}: ${reason}`);
  },
};
