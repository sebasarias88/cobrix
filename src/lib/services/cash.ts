import { day, money } from "../format";
import { useDb, uid } from "../store/db";
import { insertRow, updateRow } from "../store/write";
import { cashSummary } from "../domain/analytics";
import type { CashClosing, Expense, ExpenseCategory } from "../domain/types";
import { audit, currentUser, latency, ServiceError } from "./base";

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  fuel: "Gasolina",
  food: "Alimentación",
  transport: "Transporte",
  maintenance: "Mantenimiento",
  other: "Otro",
};

export const cashService = {
  async setBase(date: string, routeId: string, amount: number) {
    await latency();
    const existing = useDb.getState().cashBases.find((b) => b.date === date && b.routeId === routeId);
    if (existing) updateRow("cashBases", existing.id, { amount });
    else insertRow("cashBases", { id: uid("base"), date, routeId, amount });
  },

  async addExpense(input: { date: string; routeId: string; category: ExpenseCategory; concept: string; amount: number }): Promise<Expense> {
    await latency();
    if (input.amount <= 0) throw new ServiceError("El valor debe ser mayor a cero");
    const user = currentUser();
    const route = useDb.getState().routes.find((r) => r.id === input.routeId);
    const expense: Expense = {
      id: uid("exp"),
      ...input,
      collectorId: route?.collectorId ?? user.id,
      createdAt: new Date().toISOString(),
    };
    insertRow("expenses", expense);
    audit("expense.create", expense.id, `Registró gasto "${input.concept}" por ${money(input.amount)}`);
    return expense;
  },

  async close(date: string, routeId: string, counted: number, notes: string): Promise<CashClosing> {
    await latency(300);
    const state = useDb.getState();
    if (state.cashClosings.some((c) => c.date === date && c.routeId === routeId)) {
      throw new ServiceError("Esta caja ya fue cerrada");
    }
    const user = currentUser();
    const route = state.routes.find((r) => r.id === routeId);
    const sum = cashSummary(state, date, routeId);
    const closing: CashClosing = {
      id: uid("cls"),
      date,
      routeId,
      collectorId: route?.collectorId ?? user.id,
      base: sum.base,
      collected: sum.collected,
      disbursed: sum.disbursed,
      expenses: sum.expenses,
      expected: sum.expectedCash,
      counted,
      difference: counted - sum.expectedCash,
      notes,
      closedAt: new Date().toISOString(),
      closedBy: user.id,
    };
    insertRow("cashClosings", closing);
    audit("cash.close", closing.id, `Cerró caja ${route?.name} del ${day(date)} con diferencia ${money(closing.difference)}`);
    return closing;
  },
};
