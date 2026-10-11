import { money } from "../format";
import { useDb, uid } from "../store/db";
import { quoteLoan, computeLoanState, type LoanTermsInput } from "../domain/loan-math";
import { todayKey } from "../domain/calendar";
import type { Loan, Payment } from "../domain/types";
import { audit, currentUser, latency, ServiceError } from "./base";

export interface CreateLoanInput extends LoanTermsInput {
  clientId: string;
  notes?: string;
}

function nextLoanCode() {
  const n = useDb.getState().counters.loan + 1;
  useDb.setState((s) => ({ counters: { ...s.counters, loan: n } }));
  return `P-${String(n).padStart(4, "0")}`;
}

function buildLoan(input: CreateLoanInput, routeId: string, extra: Partial<Loan> = {}): Loan {
  const quote = quoteLoan(input);
  return {
    id: uid("loan"),
    code: nextLoanCode(),
    clientId: input.clientId,
    routeId,
    principal: Math.round(input.principal),
    interestRate: input.interestRate,
    frequency: input.frequency,
    installmentsCount: input.installmentsCount,
    startDate: input.startDate,
    skipSundays: input.skipSundays,
    skipHolidays: input.skipHolidays,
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

export const loanService = {
  async create(input: CreateLoanInput): Promise<Loan> {
    await latency(300);
    const state = useDb.getState();
    const client = state.clients.find((c) => c.id === input.clientId);
    if (!client) throw new ServiceError("Cliente no encontrado");
    if (client.blocked) throw new ServiceError("El cliente está bloqueado para nuevos préstamos");
    if (input.principal <= 0) throw new ServiceError("El monto debe ser mayor a cero");
    if (state.loans.some((l) => l.clientId === client.id && l.status === "active")) {
      throw new ServiceError("El cliente ya tiene un préstamo activo. Usa Renovar.");
    }
    const loan = buildLoan(input, client.routeId);
    useDb.setState((s) => ({ loans: [...s.loans, loan] }));
    audit("loan.create", loan.id, `Creó préstamo ${loan.code} por ${money(loan.principal)} a ${client.firstName} ${client.lastName}`);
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
    const receiptNo = state.counters.receipt + 1;
    const closing: Payment | null =
      st.balance > 0
        ? {
            id: uid("pay"), receiptNo, loanId: old.id, clientId: old.clientId, routeId: old.routeId, amount: st.balance,
            kind: "renewal", method: "cash", paidAt: new Date().toISOString(), collectorId: user.id, location: null,
            note: `Saldo cruzado con ${newLoan.code}`, voided: false, voidReason: null, voidedBy: null, voidedAt: null,
          }
        : null;

    useDb.setState((s) => ({
      loans: [
        ...s.loans.map((l) => (l.id === old.id ? { ...l, status: "renewed" as const, renewedToId: newLoan.id, closedAt: new Date().toISOString() } : l)),
        newLoan,
      ],
      payments: closing ? [...s.payments, closing] : s.payments,
      counters: { ...s.counters, receipt: closing ? receiptNo : s.counters.receipt },
    }));
    audit("loan.renew", newLoan.id, `Renovó ${old.code} → ${newLoan.code}. Saldo cruzado ${money(st.balance)}, entregado ${money(newLoan.disbursedAmount)}`);
    return newLoan;
  },

  async cancel(loanId: string, reason: string) {
    await latency();
    const loan = useDb.getState().loans.find((l) => l.id === loanId);
    if (!loan) throw new ServiceError("Préstamo no encontrado");
    if (useDb.getState().payments.some((p) => p.loanId === loanId && !p.voided)) {
      throw new ServiceError("No se puede anular un préstamo con pagos. Anula los pagos primero.");
    }
    useDb.setState((s) => ({
      loans: s.loans.map((l) => (l.id === loanId ? { ...l, status: "cancelled" as const, closedAt: new Date().toISOString(), notes: `${l.notes}\nAnulado: ${reason}`.trim() } : l)),
    }));
    audit("loan.cancel", loanId, `Anuló préstamo ${loan.code}: ${reason}`);
  },
};
