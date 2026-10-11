import type { DbTables } from "../store/db";
import type { DataIndex } from "../domain/analytics";
import { FREQUENCY_LABEL, HEALTH_META, SCORE_META } from "../domain/loan-math";
import { dateKeyOf } from "../domain/calendar";
import { EXPENSE_CATEGORY_LABEL } from "../services/cash";
import { VISIT_RESULT_LABEL } from "../services/payments";
import { ROLE_LABEL } from "../domain/permissions";
import { fullName, time } from "../format";
import type { SheetSpec } from "./excel";

/** Every table of the business, ready to be written as an Excel workbook. */
export function buildFullExport(t: DbTables, idx: DataIndex): SheetSpec[] {
  const route = (id: string) => idx.routeById.get(id)?.name ?? "";
  const user = (id: string) => idx.userById.get(id)?.name ?? "";
  const client = (id: string) => {
    const c = idx.clientById.get(id);
    return c ? fullName(c) : "";
  };

  return [
    {
      name: "Clientes",
      columns: [
        { header: "Cédula", key: "doc", width: 14 },
        { header: "Nombre", key: "name", width: 28 },
        { header: "Celular", key: "phone", width: 15 },
        { header: "Dirección", key: "address", width: 26 },
        { header: "Barrio", key: "neighborhood", width: 18 },
        { header: "Ciudad", key: "city", width: 12 },
        { header: "Ruta", key: "route", width: 14 },
        { header: "Orden", key: "order", type: "number", width: 8 },
        { header: "Ocupación", key: "occupation", width: 18 },
        { header: "Puntaje", key: "score", width: 11 },
        { header: "Referencia", key: "ref", width: 24 },
        { header: "Tel. referencia", key: "refPhone", width: 15 },
        { header: "Fiador", key: "guar", width: 24 },
        { header: "Latitud", key: "lat", width: 11 },
        { header: "Longitud", key: "lng", width: 11 },
        { header: "Bloqueado", key: "blocked", width: 10 },
        { header: "Creado", key: "created", width: 12 },
      ],
      rows: t.clients.map((c) => ({
        doc: c.documentId, name: fullName(c), phone: c.phone, address: c.address, neighborhood: c.neighborhood, city: c.city,
        route: route(c.routeId), order: c.routeOrder, occupation: c.occupation,
        score: SCORE_META[idx.scores.get(c.id)?.score ?? "new"].label, ref: c.reference?.name, refPhone: c.reference?.phone,
        guar: c.guarantor?.name, lat: c.location?.lat, lng: c.location?.lng, blocked: c.blocked ? "Sí" : "No", created: dateKeyOf(c.createdAt),
      })),
    },
    {
      name: "Préstamos",
      columns: [
        { header: "Código", key: "code", width: 9 },
        { header: "Cliente", key: "client", width: 28 },
        { header: "Ruta", key: "route", width: 14 },
        { header: "Desembolso", key: "start", width: 12 },
        { header: "Prestado", key: "principal", type: "money", width: 13 },
        { header: "Entregado en efectivo", key: "disbursed", type: "money", width: 14 },
        { header: "Interés %", key: "rate", type: "number", width: 9 },
        { header: "Frecuencia", key: "freq", width: 11 },
        { header: "Cuotas", key: "n", type: "number", width: 8 },
        { header: "Valor cuota", key: "inst", type: "money", width: 12 },
        { header: "Total a pagar", key: "total", type: "money", width: 13 },
        { header: "Pagado", key: "paid", type: "money", width: 13 },
        { header: "Saldo", key: "balance", type: "money", width: 13 },
        { header: "Cuotas vencidas", key: "overdue", type: "number", width: 10 },
        { header: "Estado", key: "status", width: 11 },
        { header: "Cerrado", key: "closed", width: 12 },
      ],
      rows: t.loans.map((l) => {
        const s = idx.loanStates.get(l.id)!;
        return {
          code: l.code, client: client(l.clientId), route: route(l.routeId), start: l.startDate, principal: l.principal, disbursed: l.disbursedAmount,
          rate: l.interestRate, freq: FREQUENCY_LABEL[l.frequency], n: l.installmentsCount, inst: l.installmentAmount, total: l.totalAmount,
          paid: s.paid, balance: s.balance, overdue: s.overdueCount, status: HEALTH_META[s.health].label, closed: l.closedAt ? dateKeyOf(l.closedAt) : "",
        };
      }),
    },
    {
      name: "Pagos",
      columns: [
        { header: "Recibo", key: "receipt", type: "number", width: 9 },
        { header: "Fecha", key: "date", width: 12 },
        { header: "Hora", key: "time", width: 9 },
        { header: "Préstamo", key: "loan", width: 9 },
        { header: "Cliente", key: "client", width: 28 },
        { header: "Ruta", key: "route", width: 14 },
        { header: "Valor", key: "amount", type: "money", width: 12 },
        { header: "Tipo", key: "kind", width: 11 },
        { header: "Medio", key: "method", width: 13 },
        { header: "Cobrador", key: "collector", width: 20 },
        { header: "GPS", key: "gps", width: 22 },
        { header: "Anulado", key: "voided", width: 9 },
        { header: "Motivo anulación", key: "reason", width: 30 },
      ],
      rows: [...t.payments].sort((a, b) => a.paidAt.localeCompare(b.paidAt)).map((p) => ({
        receipt: p.receiptNo, date: dateKeyOf(p.paidAt), time: time(p.paidAt), loan: idx.loanById.get(p.loanId)?.code, client: client(p.clientId),
        route: route(p.routeId), amount: p.amount, kind: p.kind === "renewal" ? "Renovación" : p.kind === "partial" ? "Abono" : "Cuota",
        method: p.method === "cash" ? "Efectivo" : "Transferencia", collector: user(p.collectorId),
        gps: p.location ? `${p.location.lat.toFixed(5)}, ${p.location.lng.toFixed(5)}` : "", voided: p.voided ? "Sí" : "No", reason: p.voidReason ?? "",
      })),
    },
    {
      name: "Plan de cuotas",
      columns: [
        { header: "Préstamo", key: "loan", width: 9 },
        { header: "Cliente", key: "client", width: 28 },
        { header: "Cuota #", key: "n", type: "number", width: 8 },
        { header: "Vence", key: "due", width: 12 },
        { header: "Valor", key: "amount", type: "money", width: 12 },
      ],
      rows: t.loans.filter((l) => l.status === "active").flatMap((l) =>
        l.schedule.map((s) => ({ loan: l.code, client: client(l.clientId), n: s.number, due: s.dueDate, amount: s.amount })),
      ),
    },
    {
      name: "Visitas sin pago",
      columns: [
        { header: "Fecha", key: "date", width: 12 },
        { header: "Cliente", key: "client", width: 28 },
        { header: "Resultado", key: "result", width: 16 },
        { header: "Nota", key: "note", width: 34 },
        { header: "Promesa", key: "promise", width: 12 },
        { header: "Cobrador", key: "collector", width: 20 },
      ],
      rows: t.visits.map((v) => ({
        date: dateKeyOf(v.visitedAt), client: client(v.clientId), result: VISIT_RESULT_LABEL[v.result], note: v.note, promise: v.promiseDate ?? "", collector: user(v.collectorId),
      })),
    },
    {
      name: "Gastos",
      columns: [
        { header: "Fecha", key: "date", width: 12 },
        { header: "Ruta", key: "route", width: 14 },
        { header: "Tipo", key: "cat", width: 14 },
        { header: "Concepto", key: "concept", width: 24 },
        { header: "Valor", key: "amount", type: "money", width: 12 },
        { header: "Cobrador", key: "collector", width: 20 },
      ],
      rows: t.expenses.map((e) => ({ date: e.date, route: route(e.routeId), cat: EXPENSE_CATEGORY_LABEL[e.category], concept: e.concept, amount: e.amount, collector: user(e.collectorId) })),
    },
    {
      name: "Cuadres de caja",
      columns: [
        { header: "Fecha", key: "date", width: 12 },
        { header: "Ruta", key: "route", width: 14 },
        { header: "Cobrador", key: "collector", width: 20 },
        { header: "Base", key: "base", type: "money", width: 12 },
        { header: "Recaudo efectivo", key: "collected", type: "money", width: 14 },
        { header: "Préstamos", key: "disbursed", type: "money", width: 12 },
        { header: "Gastos", key: "expenses", type: "money", width: 12 },
        { header: "Esperado", key: "expected", type: "money", width: 12 },
        { header: "Contado", key: "counted", type: "money", width: 12 },
        { header: "Diferencia", key: "diff", type: "money", width: 12 },
        { header: "Notas", key: "notes", width: 26 },
      ],
      rows: t.cashClosings.map((c) => ({
        date: c.date, route: route(c.routeId), collector: user(c.collectorId), base: c.base, collected: c.collected, disbursed: c.disbursed,
        expenses: c.expenses, expected: c.expected, counted: c.counted, diff: c.difference, notes: c.notes,
      })),
    },
    {
      name: "Usuarios y rutas",
      columns: [
        { header: "Usuario", key: "name", width: 22 },
        { header: "Rol", key: "role", width: 14 },
        { header: "Teléfono", key: "phone", width: 15 },
        { header: "Ruta asignada", key: "route", width: 16 },
      ],
      rows: t.users.map((u) => ({ name: u.name, role: ROLE_LABEL[u.role], phone: u.phone, route: t.routes.filter((r) => r.collectorId === u.id).map((r) => r.name).join(", ") })),
    },
  ];
}
