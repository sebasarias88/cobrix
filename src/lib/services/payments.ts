import { money } from "../format";
import { useDb, uid } from "../store/db";
import { computeLoanState } from "../domain/loan-math";
import { todayKey } from "../domain/calendar";
import type { GeoPoint, Payment, PaymentMethod, Visit, VisitResult } from "../domain/types";
import { audit, currentUser, latency, ServiceError } from "./base";

export interface RegisterPaymentInput {
  loanId: string;
  amount: number;
  method: PaymentMethod;
  note?: string;
  location?: GeoPoint | null;
}

export const paymentService = {
  async register(input: RegisterPaymentInput): Promise<Payment> {
    await latency(250);
    const state = useDb.getState();
    const loan = state.loans.find((l) => l.id === input.loanId);
    if (!loan || loan.status !== "active") throw new ServiceError("El préstamo no está activo");
    const st = computeLoanState(loan, state.payments.filter((p) => p.loanId === loan.id), todayKey());
    const amount = Math.round(input.amount);
    if (amount <= 0) throw new ServiceError("El valor debe ser mayor a cero");
    if (amount > st.balance) throw new ServiceError(`El valor supera el saldo pendiente`);

    const user = currentUser();
    const receiptNo = state.counters.receipt + 1;
    const payment: Payment = {
      id: uid("pay"),
      receiptNo,
      loanId: loan.id,
      clientId: loan.clientId,
      routeId: loan.routeId,
      amount,
      kind: amount < loan.installmentAmount && amount < st.balance ? "partial" : "installment",
      method: input.method,
      paidAt: new Date().toISOString(),
      collectorId: user.id,
      location: input.location ?? null,
      note: input.note ?? "",
      voided: false,
      voidReason: null,
      voidedBy: null,
      voidedAt: null,
    };
    const finished = amount >= st.balance;
    useDb.setState((s) => ({
      payments: [...s.payments, payment],
      counters: { ...s.counters, receipt: receiptNo },
      loans: finished ? s.loans.map((l) => (l.id === loan.id ? { ...l, status: "paid" as const, closedAt: payment.paidAt } : l)) : s.loans,
    }));
    audit("payment.create", payment.id, `Registró pago recibo #${receiptNo} por ${money(amount)} (${loan.code})${finished ? ", préstamo pagado en su totalidad" : ""}`);
    return payment;
  },

  /** Payments are never deleted: they are voided with a reason and stay in the audit trail. */
  async void(paymentId: string, reason: string) {
    await latency();
    if (!reason.trim()) throw new ServiceError("Debes indicar el motivo de la anulación");
    const user = currentUser();
    const p = useDb.getState().payments.find((x) => x.id === paymentId);
    if (!p || p.voided) throw new ServiceError("Pago no válido");
    useDb.setState((s) => ({
      payments: s.payments.map((x) => (x.id === paymentId ? { ...x, voided: true, voidReason: reason, voidedBy: user.id, voidedAt: new Date().toISOString() } : x)),
      // A paid loan becomes active again if one of its payments is voided.
      loans: s.loans.map((l) => (l.id === p.loanId && l.status === "paid" ? { ...l, status: "active" as const, closedAt: null } : l)),
    }));
    audit("payment.void", paymentId, `Anuló recibo #${p.receiptNo} por ${money(p.amount)}: ${reason}`);
  },
};

export interface RegisterVisitInput {
  loanId: string;
  result: VisitResult;
  note?: string;
  promiseDate?: string | null;
  location?: GeoPoint | null;
}

export const visitService = {
  async register(input: RegisterVisitInput): Promise<Visit> {
    await latency();
    const loan = useDb.getState().loans.find((l) => l.id === input.loanId);
    if (!loan) throw new ServiceError("Préstamo no encontrado");
    const visit: Visit = {
      id: uid("vis"),
      loanId: loan.id,
      clientId: loan.clientId,
      routeId: loan.routeId,
      result: input.result,
      note: input.note ?? "",
      promiseDate: input.promiseDate ?? null,
      visitedAt: new Date().toISOString(),
      collectorId: currentUser().id,
      location: input.location ?? null,
    };
    useDb.setState((s) => ({ visits: [...s.visits, visit] }));
    audit("visit.create", visit.id, `Visita sin pago (${VISIT_RESULT_LABEL[input.result].toLowerCase()}) a préstamo ${loan.code}`);
    return visit;
  },
};

export const VISIT_RESULT_LABEL: Record<VisitResult, string> = {
  no_payment: "No pagó",
  not_home: "No estaba",
  promise: "Promesa de pago",
};
