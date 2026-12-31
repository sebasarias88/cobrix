import { addDays, dateKeyOf, diffDays } from "./calendar";
import { collectionList, isCollectableDay, type DataIndex } from "./analytics";
import type { User } from "./types";
import type { DbTables } from "../store/tables";

const plural = (n: number, one: string, many: string) => `${n}\u00a0${n === 1 ? one : many}`;

export type NotificationKind = "due_today" | "overdue" | "promise" | "renewal" | "cash_pending" | "cash_difference" | "voided";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
  tone: "info" | "warning" | "danger" | "success";
  at: string;
}

const fmt = (v: number) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(v);

export function buildNotifications(t: DbTables, idx: DataIndex, asOf: string, user: User | null): AppNotification[] {
  if (!user) return [];
  const isCollector = user.role === "collector";
  const myRoutes = t.routes.filter((r) => r.active && (!isCollector || r.collectorId === user.id));
  const routeIds = new Set(myRoutes.map((r) => r.id));
  const out: AppNotification[] = [];
  const morning = new Date(`${asOf}T07:00:00`).toISOString();

  // Collections due today, per route.
  if (isCollectableDay(asOf, t)) {
    for (const route of myRoutes) {
      const list = collectionList(t, idx, asOf, route.id);
      const pending = list.filter((i) => i.status === "pending");
      if (!list.length) continue;
      const amount = pending.reduce((s, i) => s + Math.min(i.expectedToday, i.loan.installmentAmount * 3), 0);
      out.push({
        id: `due-${asOf}-${route.id}`,
        kind: "due_today",
        title: `${plural(pending.length, "cobro pendiente", "cobros pendientes")} hoy en ${route.name}`,
        body: pending.length ? `Por recaudar ${fmt(amount)} de ${plural(list.length, "cliente programado", "clientes programados")}.` : `¡Ruta completa! Se visitaron los ${list.length} clientes.`,
        href: `/collect?route=${route.id}`,
        tone: pending.length ? "info" : "success",
        at: morning,
      });
    }
  }

  // Promises of payment for today.
  for (const v of t.visits) {
    if (v.promiseDate !== asOf || !routeIds.has(v.routeId)) continue;
    const c = idx.clientById.get(v.clientId);
    if (!c) continue;
    out.push({
      id: `promise-${v.id}`,
      kind: "promise",
      title: `${c.firstName} ${c.lastName} prometió pagar hoy`,
      body: v.note || "Promesa registrada en la última visita.",
      href: `/clients/${c.id}`,
      tone: "info",
      at: morning,
    });
  }

  // Loans in default.
  const threshold = t.organization.lateThresholdInstallments;
  for (const loan of t.loans) {
    if (loan.status !== "active" || !routeIds.has(loan.routeId)) continue;
    const s = idx.loanStates.get(loan.id);
    if (!s || s.overdueCount < threshold) continue;
    const c = idx.clientById.get(loan.clientId);
    if (!c) continue;
    out.push({
      id: `overdue-${loan.id}-${s.overdueCount}`,
      kind: "overdue",
      title: `${c.firstName} ${c.lastName} lleva ${plural(s.overdueCount, "cuota atrasada", "cuotas atrasadas")}`,
      body: `Debe ${fmt(s.arrears)} en mora (${plural(s.daysLate, "día", "días")}). Saldo total ${fmt(s.balance)}.`,
      href: `/loans/${loan.id}`,
      tone: "danger",
      at: morning,
    });
  }

  // Renewal opportunities for good payers.
  if (!isCollector) {
    for (const loan of t.loans) {
      if (loan.status !== "active") continue;
      const s = idx.loanStates.get(loan.id);
      const score = idx.scores.get(loan.clientId);
      if (!s || !score || (score.score !== "green" && score.score !== "yellow")) continue;
      if (loan.installmentsCount - s.installmentsCovered > 2) continue;
      const c = idx.clientById.get(loan.clientId);
      if (!c) continue;
      out.push({
        id: `renewal-${loan.id}`,
        kind: "renewal",
        title: `Oportunidad de renovación: ${c.firstName} ${c.lastName}`,
        body: `Le faltan ${fmt(s.balance)} para terminar ${loan.code.replace("-", "\u2011")}. Cliente ${score.score === "green" ? "excelente" : "regular"}.`,
        href: `/loans/${loan.id}`,
        tone: "success",
        at: morning,
      });
    }
  }

  // Pending cash closings (previous collectable days, last 7 days).
  for (let back = 1; back <= 7; back++) {
    const dayKey = addDays(asOf, -back);
    if (!isCollectableDay(dayKey, t)) continue;
    for (const route of myRoutes) {
      const hasMovement = t.payments.some((p) => p.routeId === route.id && dateKeyOf(p.paidAt) === dayKey);
      const closed = t.cashClosings.some((c) => c.routeId === route.id && c.date === dayKey);
      if (hasMovement && !closed) {
        const collector = route.collectorId ? idx.userById.get(route.collectorId) : undefined;
        out.push({
          id: `cash-${dayKey}-${route.id}`,
          kind: "cash_pending",
          title: `Cuadre de caja pendiente en ${route.name}`,
          body: `${collector?.name ?? "El cobrador"} no ha cerrado la caja del ${dayKey.split("-").reverse().join("/")}.`,
          href: `/cash?route=${route.id}&date=${dayKey}`,
          tone: "warning",
          at: new Date(`${dayKey}T19:30:00`).toISOString(),
        });
      }
    }
  }

  // Cash differences and voided payments (owner/admin only).
  if (!isCollector) {
    for (const c of t.cashClosings) {
      if (c.difference >= 0 || diffDays(asOf, c.date) > 5) continue;
      const route = idx.routeById.get(c.routeId);
      out.push({
        id: `diff-${c.id}`,
        kind: "cash_difference",
        title: `Faltante de ${fmt(Math.abs(c.difference))} en ${route?.name ?? "ruta"}`,
        body: `Cuadre del ${c.date.split("-").reverse().join("/")} por ${idx.userById.get(c.collectorId)?.name ?? "cobrador"}.`,
        href: `/cash?route=${c.routeId}&date=${c.date}`,
        tone: "warning",
        at: c.closedAt,
      });
    }
    for (const p of t.payments) {
      if (!p.voided || !p.voidedAt || diffDays(asOf, dateKeyOf(p.voidedAt)) > 7) continue;
      const c = idx.clientById.get(p.clientId);
      out.push({
        id: `void-${p.id}`,
        kind: "voided",
        title: `Recibo #${p.receiptNo} anulado`,
        body: `${fmt(p.amount)} de ${c ? `${c.firstName} ${c.lastName}` : "cliente"}. Motivo: ${p.voidReason}`,
        href: `/audit`,
        tone: "danger",
        at: p.voidedAt,
      });
    }
  }

  const order: Record<NotificationKind, number> = { due_today: 0, cash_pending: 1, promise: 2, overdue: 3, cash_difference: 4, voided: 5, renewal: 6 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || b.at.localeCompare(a.at));
}
