import { money } from "../format";
import { addDays, dateKeyOf, diffDays, fromDateKey, isSunday, todayKey } from "../domain/calendar";
import { quoteLoan } from "../domain/loan-math";
import type {
  AuditEntry,
  CashBase,
  CashClosing,
  Client,
  Expense,
  ExpenseCategory,
  GeoPoint,
  Loan,
  LoanFrequency,
  Organization,
  Payment,
  Route,
  User,
  Visit,
  VisitResult,
} from "../domain/types";
import type { DbTables } from "../store/db";

// Deterministic PRNG so every demo reset looks the same (relative to today).
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  "María", "José", "Luz Dary", "Carlos", "Ana Milena", "Jhon Jairo", "Gloria", "Luis Fernando", "Sandra", "Diego",
  "Martha Lucía", "Andrés", "Claudia", "Jorge Iván", "Patricia", "Fabio", "Yolanda", "Hernán", "Liliana", "Óscar",
  "Paola", "Wilson", "Beatriz", "Édgar", "Diana", "Rubén", "Nubia", "Alexander", "Rosa Elena", "Germán",
  "Marisol", "Fredy", "Adriana", "Henry", "Olga", "Mauricio", "Esperanza", "Nelson", "Leidy", "Arley",
  "Dora", "Cristian", "Amparo", "John Fredy", "Viviana", "Gustavo", "Carolina", "Julián",
];
const LAST_NAMES = [
  "García", "Rodríguez", "López", "Martínez", "Gómez", "Hernández", "Ramírez", "Giraldo", "Zapata", "Osorio",
  "Cardona", "Valencia", "Arias", "Ríos", "Castaño", "Quintero", "Londoño", "Marín", "Henao", "Montoya",
  "Salazar", "Restrepo", "Jaramillo", "Ospina", "Gallego", "Toro", "Morales", "Duque", "Bedoya", "Agudelo",
];
const OCCUPATIONS: [string, string][] = [
  ["Tendero", "Tienda"], ["Venta de arepas", "Arepas"], ["Estilista", "Peluquería"], ["Mecánico", "Taller de motos"],
  ["Vendedor ambulante", "Frutas y verduras"], ["Modista", "Arreglos de ropa"], ["Carpintero", "Carpintería"],
  ["Vendedora por catálogo", "Catálogos"], ["Comerciante", "Miscelánea"], ["Panadero", "Panadería"],
  ["Cocinera", "Comidas rápidas"], ["Zapatero", "Remontadora"], ["Comerciante", "Venta de minutos"],
  ["Mototaxista", "Transporte"], ["Manicurista", "Uñas"], ["Comerciante", "Cacharrería"],
];
const STREETS = ["Calle", "Carrera", "Avenida", "Diagonal", "Transversal"];
const RELATIONSHIPS = ["Hermano(a)", "Esposo(a)", "Vecino(a)", "Primo(a)", "Amigo(a)", "Hijo(a)"];

type Profile = "good" | "regular" | "bad";
const PROFILE_BEHAVIOR: Record<Profile, { pPay: number; pCatchUp: number; pPartial: number }> = {
  good: { pPay: 0.95, pCatchUp: 0.9, pPartial: 0.02 },
  regular: { pPay: 0.8, pCatchUp: 0.6, pPartial: 0.1 },
  bad: { pPay: 0.55, pCatchUp: 0.25, pPartial: 0.3 },
};

interface LoanPlan {
  frequency: LoanFrequency;
  installments: number;
  rate: number;
}

const PLANS: { weight: number; plan: LoanPlan }[] = [
  { weight: 62, plan: { frequency: "daily", installments: 24, rate: 20 } },
  { weight: 8, plan: { frequency: "daily", installments: 30, rate: 20 } },
  { weight: 15, plan: { frequency: "weekly", installments: 8, rate: 20 } },
  { weight: 8, plan: { frequency: "biweekly", installments: 4, rate: 20 } },
  { weight: 7, plan: { frequency: "monthly", installments: 3, rate: 30 } },
];

const PRINCIPALS = [200_000, 300_000, 300_000, 400_000, 500_000, 500_000, 600_000, 800_000, 1_000_000, 1_000_000, 1_500_000, 2_000_000];

export function createSeed(): DbTables {
  const rand = mulberry32(20261011);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
  const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  let idCounter = 0;
  const id = (p: string) => `${p}_${(++idCounter).toString(36).padStart(5, "0")}`;

  const today = todayKey();
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const stamp = (dayKey: string, minutes: number) => {
    const d = fromDateKey(dayKey);
    d.setHours(Math.floor(minutes / 60), minutes % 60, between(0, 59), 0);
    return d.toISOString();
  };

  // ---------- Organization & users ----------
  const organization: Organization = {
    id: "org_demo",
    name: "Inversiones El Progreso",
    ownerName: "Carlos Restrepo",
    phone: "310 555 0123",
    city: "Armenia, Quindío",
    currency: "COP",
    defaultInterestType: "flat",
    defaultInterestRate: 20,
    defaultFrequency: "daily",
    defaultInstallments: 24,
    skipSundays: true,
    skipSaturdays: false,
    skipHolidays: false,
    defaultLateFeeMode: "none",
    defaultLateFeeValue: 0,
    defaultGraceDays: 0,
    usuryRateEA: 25.0,
    showUsuryCheck: true,
    lateThresholdInstallments: 3,
    receiptFooter: "Gracias por su pago puntual. Conserve este recibo.",
  };

  const users: User[] = [
    { id: "usr_owner", name: "Carlos Restrepo", role: "owner", phone: "310 555 0123", avatarColor: "#10b981", active: true },
    { id: "usr_admin", name: "Luisa Ocampo", role: "admin", phone: "311 555 0456", avatarColor: "#8b5cf6", active: true },
    { id: "usr_col1", name: "Juan Pablo Ríos", role: "collector", phone: "312 555 0789", avatarColor: "#f59e0b", active: true },
    { id: "usr_col2", name: "Andrés Galeano", role: "collector", phone: "313 555 0147", avatarColor: "#3b82f6", active: true },
    { id: "usr_col3", name: "Yeison Morales", role: "collector", phone: "314 555 0258", avatarColor: "#ec4899", active: true },
  ];

  const routeDefs: { route: Route; neighborhoods: string[]; count: number }[] = [
    {
      route: {
        id: "rt_norte", name: "Ruta Norte", description: "La Castellana, Los Profesionales, La Patria",
        color: "#10b981", collectorId: "usr_col1", zoneCenter: { lat: 4.5555, lng: -75.6625 }, active: true,
      },
      neighborhoods: ["La Castellana", "Los Profesionales", "Villa Liliana", "La Patria", "Nueva Cecilia", "Fundadores"],
      count: 18,
    },
    {
      route: {
        id: "rt_centro", name: "Ruta Centro", description: "Centro, San José, Granada, Uribe",
        color: "#3b82f6", collectorId: "usr_col2", zoneCenter: { lat: 4.5345, lng: -75.6735 }, active: true,
      },
      neighborhoods: ["Centro", "San José", "El Recreo", "Uribe", "Granada", "Santander"],
      count: 16,
    },
    {
      route: {
        id: "rt_sur", name: "Ruta Sur", description: "La Clarita, Santa Rita, El Placer",
        color: "#f59e0b", collectorId: "usr_col3", zoneCenter: { lat: 4.5135, lng: -75.6905 }, active: true,
      },
      neighborhoods: ["La Clarita", "Santa Rita", "La Fachada", "El Placer", "Bosques de Pinares", "Las Colinas"],
      count: 14,
    },
  ];
  const routes = routeDefs.map((r) => r.route);

  const clients: Client[] = [];
  const loans: Loan[] = [];
  const payments: Payment[] = [];
  const visits: Visit[] = [];
  const usedNames = new Set<string>();

  const jitter = (p: GeoPoint, meters: number): GeoPoint => ({
    lat: p.lat + ((rand() - 0.5) * meters) / 111_000,
    lng: p.lng + ((rand() - 0.5) * meters) / 111_000,
  });

  const pickPlan = (): LoanPlan => {
    const total = PLANS.reduce((s, p) => s + p.weight, 0);
    let r = rand() * total;
    for (const p of PLANS) {
      if ((r -= p.weight) <= 0) return p.plan;
    }
    return PLANS[0].plan;
  };

  const roundThousand = (v: number) => Math.max(1000, Math.round(v / 1000) * 1000);

  for (const def of routeDefs) {
    const collectorId = def.route.collectorId!;
    for (let i = 0; i < def.count; i++) {
      let firstName = pick(FIRST_NAMES);
      let lastName = `${pick(LAST_NAMES)} ${pick(LAST_NAMES)}`;
      while (usedNames.has(firstName + lastName)) {
        firstName = pick(FIRST_NAMES);
        lastName = `${pick(LAST_NAMES)} ${pick(LAST_NAMES)}`;
      }
      usedNames.add(firstName + lastName);
      const [occupation, businessName] = pick(OCCUPATIONS);
      const neighborhood = pick(def.neighborhoods);
      const location = jitter(def.route.zoneCenter, 1800);

      const r = rand();
      const profile: Profile = r < 0.58 ? "good" : r < 0.83 ? "regular" : "bad";
      const historyDays = rand() < 0.12 ? between(3, 20) : between(40, 200);
      let clientSince = addDays(today, -historyDays);
      if (isSunday(clientSince)) clientSince = addDays(clientSince, -1);

      const client: Client = {
        id: id("cli"),
        firstName,
        lastName,
        documentId: String(between(4_000_000, 1_120_000_000)),
        phone: `3${between(0, 2)}${between(0, 9)} ${between(100, 999)} ${between(1000, 9999)}`,
        address: `${pick(STREETS)} ${between(1, 50)} # ${between(1, 40)}-${between(2, 99)}`,
        neighborhood,
        city: "Armenia",
        location,
        routeId: def.route.id,
        routeOrder: i + 1,
        occupation,
        businessName,
        reference: { name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`, phone: `3${between(10, 23)} ${between(100, 999)} ${between(1000, 9999)}`, relationship: pick(RELATIONSHIPS) },
        guarantor: rand() < 0.35 ? { name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`, phone: `3${between(10, 23)} ${between(100, 999)} ${between(1000, 9999)}`, relationship: pick(RELATIONSHIPS) } : null,
        notes: profile === "bad" ? "Cobrar temprano, después de las 10 sale del negocio." : "",
        blocked: false,
        dataConsentAt: null,
        createdAt: stamp(clientSince, between(8 * 60, 17 * 60)),
      };
      clients.push(client);

      // ---------- Loan chain ----------
      const behavior = PROFILE_BEHAVIOR[profile];
      let start = clientSince;
      let principal = pick(PRINCIPALS.slice(0, 8));
      let previous: Loan | null = null;
      let pendingRenewalBalance = 0;
      let guard = 0;
      const endChainEarly = rand() < 0.07; // some clients finished and haven't renewed yet

      while (start <= today && guard++ < 12) {
        const plan = pickPlan();
        const quote = quoteLoan({
          principal,
          interestRate: plan.rate,
          frequency: plan.frequency,
          installmentsCount: plan.installments,
          startDate: start,
          interestType: "flat",
          skipSundays: true,
          skipSaturdays: false,
          skipHolidays: false,
        });
        const loan: Loan = {
          id: id("loan"),
          code: "",
          clientId: client.id,
          routeId: def.route.id,
          principal,
          interestRate: plan.rate,
          frequency: plan.frequency,
          installmentsCount: plan.installments,
          startDate: start,
          interestType: "flat",
          skipSundays: true,
          skipSaturdays: false,
          skipHolidays: false,
          lateFeeMode: "none",
          lateFeeValue: 0,
          graceDays: 0,
          totalAmount: quote.totalAmount,
          installmentAmount: quote.installmentAmount,
          schedule: quote.schedule,
          status: "active",
          renewedFromId: previous && previous.status === "renewed" ? previous.id : null,
          renewedToId: null,
          disbursedAmount: principal - pendingRenewalBalance,
          createdBy: rand() < 0.8 ? "usr_owner" : "usr_admin",
          createdAt: stamp(start, between(7 * 60 + 30, 11 * 60)),
          closedAt: null,
          notes: "",
        };
        if (previous && previous.status === "renewed") previous.renewedToId = loan.id;
        loans.push(loan);
        pendingRenewalBalance = 0;

        // Simulate collection day by day.
        let paid = 0;
        let dueCum = 0;
        let instIdx = 0;
        let renewedAt: string | null = null;
        const isDaily = loan.frequency === "daily";
        let cursor = addDays(start, 1);

        const pay = (dayKey: string, amount: number, kind: Payment["kind"] = "installment") => {
          const isToday = dayKey === today;
          const minutes = isToday
            ? between(7 * 60 + 30, Math.max(7 * 60 + 31, Math.min(nowMinutes - 5, 18 * 60)))
            : between(7 * 60 + 30, 17 * 60 + 30);
          payments.push({
            id: id("pay"),
            receiptNo: 0,
            loanId: loan.id,
            clientId: client.id,
            routeId: def.route.id,
            amount,
            kind: kind === "installment" && amount < loan.installmentAmount ? "partial" : kind,
            method: rand() < 0.88 ? "cash" : "transfer",
            paidAt: stamp(dayKey, minutes),
            collectorId,
            location: jitter(location, 40),
            note: "",
            voided: false,
            voidReason: null,
            voidedBy: null,
            voidedAt: null,
          });
          paid += amount;
        };

        const visit = (dayKey: string) => {
          const r2 = rand();
          const result: VisitResult = r2 < 0.55 ? "no_payment" : r2 < 0.85 ? "not_home" : "promise";
          visits.push({
            id: id("vis"),
            loanId: loan.id,
            clientId: client.id,
            routeId: def.route.id,
            result,
            note: result === "promise" ? "Dice que paga doble mañana" : result === "not_home" ? "Local cerrado" : "No tiene dinero hoy",
            promiseDate: result === "promise" ? addDays(dayKey, 1) : null,
            visitedAt: stamp(dayKey, between(8 * 60, 17 * 60)),
            collectorId,
            location: jitter(location, 40),
          });
        };

        const todayDoneChance = 0.45;
        let safety = 0;
        while (cursor <= today && paid < loan.totalAmount && safety++ < 400) {
          // Collect today only partially, and only for hours that have passed.
          if (cursor === today && (nowMinutes < 7 * 60 + 40 || rand() > todayDoneChance)) break;

          let dueNow = false;
          while (instIdx < loan.schedule.length && loan.schedule[instIdx].dueDate <= cursor) {
            dueCum += loan.schedule[instIdx].amount;
            instIdx++;
            dueNow = true;
          }
          const scheduleOver = instIdx >= loan.schedule.length;
          const collectableDay = !isSunday(cursor);
          const shouldVisit = dueNow || (collectableDay && dueCum > paid && (isDaily || scheduleOver || rand() < 0.3));

          if (shouldVisit && collectableDay) {
            const owed = Math.min(loan.totalAmount - paid, dueCum - paid);
            if (owed > 0) {
              if (rand() < behavior.pPay) {
                let amount = loan.installmentAmount;
                if (owed > loan.installmentAmount && rand() < behavior.pCatchUp) amount = owed;
                if (rand() < behavior.pPartial) amount = roundThousand(loan.installmentAmount / 2);
                amount = Math.min(amount, loan.totalAmount - paid);
                pay(cursor, amount);
              } else {
                visit(cursor);
              }
            }
          }

          // Renewal opportunity: good/regular payers often renew once ~75% is paid.
          const progress = paid / loan.totalAmount;
          if (
            !renewedAt &&
            !endChainEarly &&
            profile !== "bad" &&
            progress >= 0.72 &&
            progress < 1 &&
            cursor < today &&
            !isSunday(cursor) &&
            rand() < 0.08
          ) {
            renewedAt = cursor;
            break;
          }
          cursor = addDays(cursor, 1);
        }

        if (renewedAt) {
          const balance = loan.totalAmount - paid;
          pay(renewedAt, balance, "renewal");
          loan.status = "renewed";
          loan.closedAt = stamp(renewedAt, 17 * 60);
          pendingRenewalBalance = balance;
          previous = loan;
          start = renewedAt;
          principal = Math.min(3_000_000, principal + (profile === "good" ? pick([100_000, 200_000, 300_000]) : 0));
          if (start >= today) break;
          continue;
        }

        if (paid >= loan.totalAmount) {
          const lastPay = payments.filter((p) => p.loanId === loan.id).at(-1);
          loan.status = "paid";
          loan.closedAt = lastPay?.paidAt ?? stamp(cursor, 17 * 60);
          previous = loan;
          if (endChainEarly) break;
          const lastDay = lastPay ? dateKeyOf(lastPay.paidAt) : cursor;
          start = addDays(lastDay, between(0, 6));
          if (isSunday(start)) start = addDays(start, 1);
          principal = Math.min(3_000_000, principal + (profile === "good" ? pick([0, 100_000, 200_000]) : 0));
          if (start > today) break;
          continue;
        }
        break; // loan still active → end of chain
      }

      if (profile === "bad" && client.routeOrder === 7) client.blocked = true;
    }
  }

  // Two disbursements today so the cash closing has movement.
  const todayCandidates = clients.filter((c) => !loans.some((l) => l.clientId === c.id && l.status === "active")).slice(0, 2);
  for (const c of todayCandidates) {
    const quote = quoteLoan({ principal: 500_000, interestRate: 20, frequency: "daily", installmentsCount: 24, startDate: today, interestType: "flat", skipSundays: true, skipSaturdays: false, skipHolidays: false });
    loans.push({
      id: id("loan"), code: "", clientId: c.id, routeId: c.routeId, principal: 500_000, interestRate: 20, frequency: "daily",
      installmentsCount: 24, startDate: today, interestType: "flat", skipSundays: true, skipSaturdays: false, skipHolidays: false,
      lateFeeMode: "none", lateFeeValue: 0, graceDays: 0, totalAmount: quote.totalAmount,
      installmentAmount: quote.installmentAmount, schedule: quote.schedule, status: "active", renewedFromId: null, renewedToId: null,
      disbursedAmount: 500_000, createdBy: "usr_owner", createdAt: stamp(today, Math.min(nowMinutes, 8 * 60 + 15)), closedAt: null, notes: "",
    });
  }

  // Codes & receipt numbers in chronological order.
  loans.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  loans.forEach((l, i) => (l.code = `P-${String(i + 1).padStart(4, "0")}`));
  payments.sort((a, b) => a.paidAt.localeCompare(b.paidAt));
  payments.forEach((p, i) => (p.receiptNo = 1000 + i + 1));

  // Two voided payments to showcase the immutable audit trail.
  const audit: AuditEntry[] = [];
  const recent = payments.filter((p) => diffDays(today, dateKeyOf(p.paidAt)) <= 6 && diffDays(today, dateKeyOf(p.paidAt)) >= 2);
  const voidReasons = ["Pago registrado al cliente equivocado", "Cobrador digitó mal el valor"];
  for (let i = 0; i < 2 && recent.length; i++) {
    const original = recent[Math.floor(rand() * recent.length)];
    const dup: Payment = {
      ...original,
      id: id("pay"),
      receiptNo: payments.length + 1001 + i,
      paidAt: new Date(new Date(original.paidAt).getTime() + 4 * 60_000).toISOString(),
      voided: true,
      voidReason: voidReasons[i],
      voidedBy: "usr_owner",
      voidedAt: new Date(new Date(original.paidAt).getTime() + 3 * 3_600_000).toISOString(),
    };
    payments.push(dup);
    audit.push({ id: id("aud"), at: dup.paidAt, userId: dup.collectorId, action: "payment.create", entityId: dup.id, detail: `Pago recibo #${dup.receiptNo} por ${money(dup.amount)}` });
    audit.push({ id: id("aud"), at: dup.voidedAt!, userId: "usr_owner", action: "payment.void", entityId: dup.id, detail: `Anuló recibo #${dup.receiptNo}: ${dup.voidReason}` });
  }

  // ---------- Cash: bases, expenses and closings ----------
  const cashBases: CashBase[] = [];
  const expenses: Expense[] = [];
  const cashClosings: CashClosing[] = [];
  const expenseTemplates: [ExpenseCategory, string, number, number][] = [
    ["fuel", "Gasolina moto", 12_000, 18_000],
    ["food", "Almuerzo", 13_000, 16_000],
    ["transport", "Parqueadero", 2_000, 4_000],
    ["maintenance", "Despinche", 8_000, 12_000],
  ];

  for (let back = 30; back >= 0; back--) {
    const dayKey = addDays(today, -back);
    if (isSunday(dayKey)) continue;
    for (const route of routes) {
      const dayDisbursed = loans.filter((l) => l.routeId === route.id && l.startDate === dayKey).reduce((sum, l) => sum + l.disbursedAmount, 0);
      const base = Math.ceil(dayDisbursed / 100_000) * 100_000 + pick([200_000, 300_000, 300_000, 400_000]);
      cashBases.push({ id: id("base"), date: dayKey, routeId: route.id, amount: base });
      const dayExpenses: Expense[] = [];
      const fuel = expenseTemplates[0];
      dayExpenses.push({ id: id("exp"), date: dayKey, routeId: route.id, collectorId: route.collectorId!, category: fuel[0], concept: fuel[1], amount: roundThousand(between(fuel[2], fuel[3])), createdAt: stamp(dayKey, between(7 * 60, 8 * 60)) });
      if (back > 0 || nowMinutes > 13 * 60) {
        const lunch = expenseTemplates[1];
        dayExpenses.push({ id: id("exp"), date: dayKey, routeId: route.id, collectorId: route.collectorId!, category: lunch[0], concept: lunch[1], amount: roundThousand(between(lunch[2], lunch[3])), createdAt: stamp(dayKey, between(12 * 60, 13 * 60)) });
      }
      if (rand() < 0.15) {
        const extra = pick(expenseTemplates.slice(2));
        dayExpenses.push({ id: id("exp"), date: dayKey, routeId: route.id, collectorId: route.collectorId!, category: extra[0], concept: extra[1], amount: roundThousand(between(extra[2], extra[3])), createdAt: stamp(dayKey, between(9 * 60, 16 * 60)) });
      }
      expenses.push(...dayExpenses);

      // Leave today open, and yesterday open for Ruta Sur to show a pending closing alert.
      const isYesterdayLike = back === 1 || (back === 2 && isSunday(addDays(today, -1)));
      if (back === 0 || (isYesterdayLike && route.id === "rt_sur")) continue;

      const collected = payments
        .filter((p) => !p.voided && p.routeId === route.id && p.kind !== "renewal" && dateKeyOf(p.paidAt) === dayKey)
        .reduce((s, p) => s + p.amount, 0);
      const disbursed = loans
        .filter((l) => l.routeId === route.id && l.startDate === dayKey)
        .reduce((s, l) => s + l.disbursedAmount, 0);
      const exp = dayExpenses.reduce((s, e) => s + e.amount, 0);
      const expected = base + collected - disbursed - exp;
      const diff = rand() < 0.12 ? -pick([2_000, 5_000, 10_000]) : 0;
      cashClosings.push({
        id: id("cls"),
        date: dayKey,
        routeId: route.id,
        collectorId: route.collectorId!,
        base,
        collected,
        disbursed,
        expenses: exp,
        expected,
        counted: expected + diff,
        difference: diff,
        notes: diff < 0 ? "Faltante, se descuenta del día" : "",
        closedAt: stamp(dayKey, between(18 * 60, 19 * 60)),
        closedBy: "usr_owner",
      });
    }
  }

  // Audit entries for recent loans and closings.
  for (const l of loans.filter((l) => diffDays(today, l.startDate) <= 5)) {
    audit.push({ id: id("aud"), at: l.createdAt, userId: l.createdBy, action: l.renewedFromId ? "loan.renew" : "loan.create", entityId: l.id, detail: `${l.renewedFromId ? "Renovó" : "Creó"} préstamo ${l.code} por ${money(l.principal)}` });
  }
  for (const c of cashClosings.filter((c) => diffDays(today, c.date) <= 5)) {
    audit.push({ id: id("aud"), at: c.closedAt, userId: c.closedBy, action: "cash.close", entityId: c.id, detail: `Cerró caja ${routes.find((r) => r.id === c.routeId)?.name} con diferencia ${money(c.difference)}` });
  }
  audit.sort((a, b) => b.at.localeCompare(a.at));

  return {
    organization,
    users,
    routes,
    clients,
    loans,
    payments,
    visits,
    expenses,
    cashBases,
    cashClosings,
    audit,
    collaterals: loans
      .filter((l) => l.status === "active")
      .sort((a, b) => b.principal - a.principal)
      .slice(0, 2)
      .map((l, i) => ({
        id: id("col"), loanId: l.id, clientId: l.clientId,
        description: i === 0 ? "Moto Honda CB 125, papeles originales" : "Celular Samsung A54 con caja",
        estimatedValue: i === 0 ? 4_500_000 : 900_000, status: "held" as const, photos: [], notes: "",
        createdAt: l.createdAt, updatedAt: l.createdAt,
      })),
    clientFiles: [],
    capitalMovements: [{ id: id("cap"), date: addDays(today, -200), kind: "injection" as const, amount: 30_000_000, note: "Capital inicial", createdBy: "usr_owner", createdAt: stamp(addDays(today, -200), 9 * 60) }],
    counters: { loan: loans.length, receipt: 1000 + payments.length + 2 },
  };
}
