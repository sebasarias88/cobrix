"use client";

import { CountUp, Fit } from "@/components/ui/motion";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Database, FileSpreadsheet, FileText, Sheet as SheetIcon } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { useData } from "@/lib/hooks";
import { addDays, diffDays } from "@/lib/domain/calendar";
import { bucketSeries, cashflowProjection, collectorPerformance, dailySeries, periodMetrics, portfolioSummary, topDebtors } from "@/lib/domain/analytics";
import { cn, day, fullName, money, moneyShort, pct, plural } from "@/lib/format";
import { Badge, Button, Card, CardHeader, Input, PageHeader, Segmented, Select, DateField } from "@/components/ui/primitives";
import { AreaTrend, BarsChart, Donut, Legend, type SeriesDef } from "@/components/ui/charts";
import { toast, toastError } from "@/components/ui/overlay";

type Tab = "summary" | "portfolio" | "projection" | "export";
type Period = "today" | "7d" | "month" | "prev" | "90d" | "year" | "custom";

const FLOW: SeriesDef[] = [
  { key: "collected", label: "Recaudado", color: "var(--jade)" },
  { key: "disbursed", label: "Prestado", color: "var(--sky)" },
];
const PROFIT: SeriesDef[] = [{ key: "interest", label: "Interés ganado", color: "var(--jade)" }];
const PROJECTION: SeriesDef[] = [{ key: "cumulative", label: "Acumulado esperado", color: "var(--jade)" }];

function periodRange(p: Period, today: string, custom: { from: string; to: string }) {
  const monthStart = `${today.slice(0, 8)}01`;
  switch (p) {
    case "today":
      return { from: today, to: today, label: "Hoy" };
    case "7d":
      return { from: addDays(today, -6), to: today, label: "Últimos 7 días" };
    case "month":
      return { from: monthStart, to: today, label: "Este mes" };
    case "prev": {
      const end = addDays(monthStart, -1);
      return { from: `${end.slice(0, 8)}01`, to: end, label: "Mes anterior" };
    }
    case "90d":
      return { from: addDays(today, -89), to: today, label: "Últimos 90 días" };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today, label: "Este año" };
    case "custom":
      return { ...custom, label: `${day(custom.from)} a ${day(custom.to)}` };
  }
}

function ReportsInner() {
  const params = useSearchParams();
  const { t, idx, today } = useData();
  const org = useDb((s) => s.organization);
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "summary");
  const [period, setPeriod] = useState<Period>("month");
  const [custom, setCustom] = useState({ from: addDays(today, -30), to: today });
  const [routeId, setRouteId] = useState("all");
  const [busy, setBusy] = useState<string | null>(null);

  const range = periodRange(period, today, custom);
  const rid = routeId === "all" ? undefined : routeId;
  const days = diffDays(range.to, range.from) + 1;
  const bucket = days <= 35 ? "day" : days <= 140 ? "week" : "month";

  const r = useMemo(() => {
    const metrics = periodMetrics(t, idx, range.from, range.to, rid);
    const series = bucketSeries(dailySeries(t, idx, range.from, range.to, rid), bucket);
    const summary = portfolioSummary(t, idx, rid);
    const byRoute = t.routes.map((route) => ({ route, m: periodMetrics(t, idx, range.from, range.to, route.id), s: portfolioSummary(t, idx, route.id) }));
    const debtors = topDebtors(t, idx, 100, rid);
    const projection = cashflowProjection(t, idx, today, 30);
    const collectors = collectorPerformance(t, idx, range.from, range.to);
    // Arrears aging buckets.
    const aging = [
      { label: "1 a 7 días", min: 1, max: 7, amount: 0, count: 0 },
      { label: "8 a 15 días", min: 8, max: 15, amount: 0, count: 0 },
      { label: "16 a 30 días", min: 16, max: 30, amount: 0, count: 0 },
      { label: "Más de 30 días", min: 31, max: 99999, amount: 0, count: 0 },
    ];
    for (const d of debtors) {
      const b = aging.find((a) => d.state.daysLate >= a.min && d.state.daysLate <= a.max);
      if (b) {
        b.amount += d.state.balance;
        b.count++;
      }
    }
    return { metrics, series, summary, byRoute, debtors, projection, collectors, aging };
  }, [t, idx, range.from, range.to, rid, bucket, today]);

  const { metrics, summary } = r;
  const tickFormat = bucket === "month" ? (l: string) => day(l, "MMM") : bucket === "week" ? (l: string) => day(l, "d MMM") : (l: string) => day(l, "d");
  const labelFormat = bucket === "month" ? (l: string) => day(l, "MMMM yyyy") : bucket === "week" ? (l: string) => `Semana del ${day(l, "d MMM")}` : (l: string) => day(l, "EEE d MMM");
  const routeName = rid ? idx.routeById.get(rid)?.name : "Todas las rutas";
  const stamp = `${range.from}_a_${range.to}`;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      toast("Archivo descargado");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  };

  const exportPeriodExcel = () =>
    run("xlsx-period", async () => {
      const { downloadWorkbook } = await import("@/lib/export/excel");
      await downloadWorkbook(
        `cobrix-reporte-${stamp}.xlsx`,
        [
          {
            name: "Resumen",
            columns: [{ header: "Indicador", key: "k", width: 32 }, { header: "Valor", key: "v", width: 18, type: "money" }],
            rows: [
              { k: "Recaudado", v: metrics.collected },
              { k: "Capital recuperado", v: metrics.collectedCapital },
              { k: "Interés ganado", v: metrics.interestEarned },
              { k: "Dinero prestado (efectivo)", v: metrics.disbursed },
              { k: "Gastos de ruta", v: metrics.expenses },
              { k: "Utilidad neta", v: metrics.netProfit },
              { k: "Capital en la calle (hoy)", v: summary.capitalOnStreet },
              { k: "Cartera por cobrar (hoy)", v: summary.portfolioBalance },
              { k: "Cartera en riesgo (hoy)", v: summary.balanceAtRisk },
            ],
          },
          {
            name: "Por día",
            columns: [
              { header: "Fecha", key: "date", width: 12 },
              { header: "Recaudado", key: "collected", type: "money", width: 14 },
              { header: "Interés", key: "interest", type: "money", width: 14 },
              { header: "Prestado", key: "disbursed", type: "money", width: 14 },
              { header: "Gastos", key: "expenses", type: "money", width: 14 },
            ],
            rows: dailySeries(t, idx, range.from, range.to, rid).map((d) => ({ ...d })),
          },
          {
            name: "Por ruta",
            columns: [
              { header: "Ruta", key: "route", width: 16 },
              { header: "Recaudado", key: "collected", type: "money", width: 14 },
              { header: "Interés", key: "interest", type: "money", width: 14 },
              { header: "Prestado", key: "disbursed", type: "money", width: 14 },
              { header: "Gastos", key: "expenses", type: "money", width: 14 },
              { header: "Capital en la calle", key: "street", type: "money", width: 16 },
              { header: "Mora", key: "mora", type: "percent", width: 10 },
            ],
            rows: r.byRoute.map((x) => ({ route: x.route.name, collected: x.m.collected, interest: x.m.interestEarned, disbursed: x.m.disbursed, expenses: x.m.expenses, street: x.s.capitalOnStreet, mora: x.s.delinquencyRate / 100 })),
          },
          {
            name: "Clientes en mora",
            columns: [
              { header: "Cliente", key: "client", width: 28 },
              { header: "Préstamo", key: "code", width: 10 },
              { header: "Cuotas vencidas", key: "n", type: "number", width: 10 },
              { header: "Días de atraso", key: "days", type: "number", width: 10 },
              { header: "Valor atrasado", key: "arrears", type: "money", width: 14 },
              { header: "Saldo", key: "balance", type: "money", width: 14 },
            ],
            rows: r.debtors.map((d) => ({ client: fullName(d.client), code: d.loan.code, n: d.state.overdueCount, days: d.state.daysLate, arrears: d.state.arrears, balance: d.state.balance })),
          },
        ],
        { title: `${org.name}: reporte ${range.label}`, subtitle: `${routeName}. Generado con Cobrix.` },
      );
    });

  const exportPeriodPdf = () =>
    run("pdf", async () => {
      const { downloadReportPdf } = await import("@/lib/export/pdf");
      await downloadReportPdf({
        org,
        title: `Reporte: ${range.label}`,
        subtitle: `${day(range.from)} a ${day(range.to)}, ${routeName}`,
        filename: `cobrix-reporte-${stamp}.pdf`,
        kpis: [
          ["Recaudado", money(metrics.collected)],
          ["Interés ganado", money(metrics.interestEarned)],
          ["Dinero prestado", money(metrics.disbursed)],
          ["Gastos de ruta", money(metrics.expenses)],
          ["Utilidad neta", money(metrics.netProfit)],
          ["Préstamos nuevos / renovaciones", `${metrics.newLoans} / ${metrics.renewals}`],
          ["Capital en la calle", money(summary.capitalOnStreet)],
          ["Cartera en mora", pct(summary.delinquencyRate)],
        ],
        tables: [
          {
            title: "Resultados por ruta",
            head: ["Ruta", "Recaudado", "Interés", "Prestado", "Gastos", "En la calle", "Mora"],
            body: r.byRoute.map((x) => [x.route.name, money(x.m.collected), money(x.m.interestEarned), money(x.m.disbursed), money(x.m.expenses), money(x.s.capitalOnStreet), pct(x.s.delinquencyRate)]),
            alignRight: [1, 2, 3, 4, 5, 6],
          },
          {
            title: "Clientes en mora",
            head: ["Cliente", "Préstamo", "Cuotas", "Días", "Atrasado", "Saldo"],
            body: r.debtors.slice(0, 40).map((d) => [fullName(d.client), d.loan.code, d.state.overdueCount, d.state.daysLate, money(d.state.arrears), money(d.state.balance)]),
            alignRight: [2, 3, 4, 5],
          },
        ],
      });
    });

  const exportAll = () =>
    run("xlsx-all", async () => {
      const [{ downloadWorkbook }, { buildFullExport }] = await Promise.all([import("@/lib/export/excel"), import("@/lib/export/full-export")]);
      await downloadWorkbook(`cobrix-datos-completos-${today}.xlsx`, buildFullExport(t, idx));
    });

  const exportCsv = () =>
    run("csv", async () => {
      const [{ downloadCsv }, { buildFullExport }] = await Promise.all([import("@/lib/export/excel"), import("@/lib/export/full-export")]);
      const pays = buildFullExport(t, idx).find((s) => s.name === "Pagos")!;
      downloadCsv(`cobrix-pagos-${today}.csv`, pays);
    });

  return (
    <div>
      <PageHeader title="Reportes" subtitle={`${range.label}, ${routeName?.toLowerCase()}`} />

      <div className="mb-5 space-y-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "summary", label: "Resultados" },
            { value: "portfolio", label: "Cartera y mora" },
            { value: "projection", label: "Proyección" },
            { value: "export", label: "Exportar" },
          ]}
        />
        {(tab === "summary" || tab === "export") && (
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              size="sm"
              value={period}
              onChange={setPeriod}
              options={[
                { value: "today", label: "Hoy" },
                { value: "7d", label: "7 días" },
                { value: "month", label: "Este mes" },
                { value: "prev", label: "Mes anterior" },
                { value: "90d", label: "90 días" },
                { value: "year", label: "Año" },
                { value: "custom", label: "Fechas" },
              ]}
            />
            {period === "custom" && (
              <span className="flex items-center gap-2">
                <DateField size="sm" className="w-auto" aria-label="Desde" value={custom.from} max={custom.to} onChange={(v) => setCustom({ ...custom, from: v })} />
                <span className="text-sm text-muted">a</span>
                <DateField size="sm" className="w-auto" aria-label="Hasta" value={custom.to} min={custom.from} max={today} onChange={(v) => setCustom({ ...custom, to: v })} />
              </span>
            )}
            <Select className="h-9 w-auto min-w-36 text-sm" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
              <option value="all">Todas las rutas</option>
              {t.routes.map((x) => (
                <option key={x.id} value={x.id}>{x.name}</option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {tab === "summary" && (
        <div className="stagger space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Recaudado" value={money(metrics.collected)} hint={`${metrics.paymentsCount} pagos`} />
            <Stat label="Interés ganado" value={money(metrics.interestEarned)} hint={`Capital recuperado ${moneyShort(metrics.collectedCapital)}`} tone="jade" />
            <Stat label="Dinero prestado" value={money(metrics.disbursed)} hint={`${metrics.newLoans} nuevos, ${metrics.renewals} renovaciones`} />
            <Stat label="Utilidad neta" value={money(metrics.netProfit)} hint={`Gastos ${money(metrics.expenses)}`} tone={metrics.netProfit >= 0 ? "jade" : "coral"} />
          </div>

          <Card>
            <CardHeader title="Recaudado vs. prestado" subtitle={bucket === "day" ? "Por día" : bucket === "week" ? "Por semana" : "Por mes"} action={<Legend series={FLOW} />} />
            <div className="px-2 py-3 sm:px-4">
              <BarsChart data={r.series} series={FLOW} height={260} tickFormat={tickFormat} labelFormat={labelFormat} />
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Interés ganado" subtitle="Parte de cada pago que corresponde a ganancia" />
              <div className="px-2 py-3 sm:px-4">
                <AreaTrend data={r.series} series={PROFIT} tickFormat={tickFormat} labelFormat={labelFormat} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Resultados por ruta" />
              <ul className="divide-y divide-line px-4 pb-1 sm:hidden">
                {r.byRoute.map((x) => (
                  <li key={x.route.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: x.route.color }} />
                        <span className="truncate">{x.route.name}</span>
                      </span>
                      <Badge tone={x.s.delinquencyRate > 20 ? "danger" : x.s.delinquencyRate > 10 ? "warning" : "success"}>{pct(x.s.delinquencyRate, 0)} en mora</Badge>
                    </div>
                    <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <dt className="text-faint">Recaudado</dt>
                        <dd className="amount mt-0.5 text-sm font-semibold">{moneyShort(x.m.collected)}</dd>
                      </div>
                      <div>
                        <dt className="text-faint">Interés</dt>
                        <dd className="amount mt-0.5 text-sm font-semibold text-jade">{moneyShort(x.m.interestEarned)}</dd>
                      </div>
                      <div>
                        <dt className="text-faint">Gastos</dt>
                        <dd className="amount mt-0.5 text-sm font-semibold">{moneyShort(x.m.expenses)}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto px-4 pb-3 sm:block sm:px-5">
                <table className="w-full min-w-[420px] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-faint">
                      <th className="py-2 font-semibold">Ruta</th>
                      <th className="py-2 text-right font-semibold">Recaudado</th>
                      <th className="py-2 text-right font-semibold">Interés</th>
                      <th className="py-2 text-right font-semibold">Gastos</th>
                      <th className="py-2 text-right font-semibold">Mora</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {r.byRoute.map((x) => (
                      <tr key={x.route.id}>
                        <td className="py-2.5">
                          <span className="flex items-center gap-2 font-semibold">
                            <span className="size-2.5 rounded-full" style={{ background: x.route.color }} /> {x.route.name}
                          </span>
                        </td>
                        <td className="amount py-2.5 text-right">{moneyShort(x.m.collected)}</td>
                        <td className="amount py-2.5 text-right text-jade">{moneyShort(x.m.interestEarned)}</td>
                        <td className="amount py-2.5 text-right">{moneyShort(x.m.expenses)}</td>
                        <td className="py-2.5 text-right">
                          <Badge tone={x.s.delinquencyRate > 20 ? "danger" : x.s.delinquencyRate > 10 ? "warning" : "success"}>{pct(x.s.delinquencyRate, 0)}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-line px-4 py-3 sm:px-5">
                <p className="mb-2 text-sm font-semibold">Cobradores</p>
                {r.collectors.map((c) => (
                  <div key={c.user.id} className="flex items-center justify-between py-1.5 text-sm">
                    <span>{c.user.name}</span>
                    <span className="text-muted">
                      <span className="amount font-semibold text-text">{moneyShort(c.collected)}</span>, efectividad {pct(c.effectiveness, 0)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === "portfolio" && (
        <div className="stagger space-y-5">
          <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
            <Card className="p-4 sm:p-5">
              <h2 className="font-display font-semibold">Estado de la cartera</h2>
              <div className="mt-4 flex flex-wrap items-center gap-6">
                <Donut
                  size={170}
                  centerValue={moneyShort(summary.portfolioBalance)}
                  centerLabel="por cobrar"
                  data={[
                    { name: "Al día", value: summary.portfolioBalance - summary.balanceAtRisk, color: "var(--jade)" },
                    { name: "Atrasada y en mora", value: summary.balanceAtRisk, color: "var(--coral)" },
                  ]}
                />
                <div className="min-w-40 flex-1 space-y-3 text-sm">
                  <Row color="var(--jade)" label={`Al día (${summary.currentLoans})`} value={money(summary.portfolioBalance - summary.balanceAtRisk)} />
                  <Row color="var(--coral)" label={`Atrasada (${summary.lateLoans + summary.defaultLoans})`} value={money(summary.balanceAtRisk)} />
                  <div className="border-t border-line pt-3">
                    <p className="text-muted">Índice de mora</p>
                    <p className={cn("amount text-2xl font-bold", summary.delinquencyRate > 15 ? "text-coral" : "text-jade")}>{pct(summary.delinquencyRate)}</p>
                  </div>
                </div>
              </div>
            </Card>
            <Card className="p-4 sm:p-5">
              <h2 className="font-display font-semibold">Edad de la mora</h2>
              <p className="text-sm text-muted">Saldo de los préstamos según los días de atraso</p>
              <div className="mt-5 space-y-4">
                {r.aging.map((a) => {
                  const max = Math.max(1, ...r.aging.map((x) => x.amount));
                  return (
                    <div key={a.label}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>{a.label} <span className="text-muted">({a.count})</span></span>
                        <span className="amount font-semibold">{money(a.amount)}</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-surface-2">
                        <div className="h-full rounded-full bg-coral" style={{ width: `${(a.amount / max) * 100}%`, opacity: 0.45 + 0.15 * r.aging.indexOf(a) }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
          <Card>
            <CardHeader title="Clientes atrasados" subtitle={`${plural(r.debtors.length, "préstamo", "préstamos")} con cuotas vencidas`} />
            <ul className="divide-y divide-line px-4 pb-1 sm:hidden">
              {r.debtors.map((d) => (
                <li key={d.loan.id}>
                  <Link href={`/loans/${d.loan.id}`} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{fullName(d.client)}</span>
                      <span className="block text-xs text-muted">
                        {d.loan.code} · {idx.routeById.get(d.loan.routeId)?.name} · {plural(d.state.overdueCount, "cuota", "cuotas")}, {plural(d.state.daysLate, "día", "días")}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="amount block text-sm font-semibold text-coral">{money(d.state.arrears)}</span>
                      <span className="amount block text-xs text-muted">Saldo {money(d.state.balance)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto px-4 pb-3 sm:block sm:px-5">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-faint">
                    <th className="py-2 font-semibold">Cliente</th>
                    <th className="py-2 font-semibold">Ruta</th>
                    <th className="py-2 text-right font-semibold">Cuotas</th>
                    <th className="py-2 text-right font-semibold">Días</th>
                    <th className="py-2 text-right font-semibold">Atrasado</th>
                    <th className="py-2 text-right font-semibold">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {r.debtors.map((d) => (
                    <tr key={d.loan.id}>
                      <td className="py-2.5">
                        <Link href={`/loans/${d.loan.id}`} className="font-semibold hover:underline">{fullName(d.client)}</Link>
                        <span className="block text-xs text-muted">{d.loan.code}</span>
                      </td>
                      <td className="py-2.5 text-muted">{idx.routeById.get(d.loan.routeId)?.name}</td>
                      <td className="py-2.5 text-right">{d.state.overdueCount}</td>
                      <td className="py-2.5 text-right">
                        <Badge tone={d.state.health === "default" ? "danger" : "warning"}>{d.state.daysLate}</Badge>
                      </td>
                      <td className="amount py-2.5 text-right font-semibold text-coral">{money(d.state.arrears)}</td>
                      <td className="amount py-2.5 text-right">{money(d.state.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === "projection" && (
        <div className="stagger space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Próximos 7 días" value={money(r.projection[6]?.cumulative ?? 0)} hint="Cuotas programadas" tone="jade" />
            <Stat label="Próximos 15 días" value={money(r.projection[14]?.cumulative ?? 0)} hint="Cuotas programadas" />
            <Stat label="Próximos 30 días" value={money(r.projection[29]?.cumulative ?? 0)} hint="Cuotas programadas" />
            <Stat label="Capital en la calle" value={money(summary.capitalOnStreet)} hint="Hoy" />
          </div>
          <Card>
            <CardHeader title="Dinero que debería entrar" subtitle="Acumulado de los próximos 30 días según el plan de pagos, más la mitad de lo atrasado en la primera semana" />
            <div className="px-2 py-3 sm:px-4">
              <AreaTrend data={r.projection.map((p) => ({ ...p, label: p.date }))} series={PROJECTION} height={280} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Por día" />
            <div className="px-2 py-3 sm:px-4">
              <BarsChart
                data={r.projection.map((p) => ({ ...p, label: p.date }))}
                series={[{ key: "expected", label: "Esperado", color: "var(--jade)" }]}
                labelFormat={(l) => day(l, "EEE d MMM")}
              />
            </div>
          </Card>
        </div>
      )}

      {tab === "export" && (
        <div className="grid gap-4 md:grid-cols-2">
          <ExportCard icon={FileSpreadsheet} title="Reporte del periodo en Excel" description={`Resumen, movimiento por día, resultados por ruta y clientes en mora. ${range.label}.`} action="Descargar Excel" busy={busy === "xlsx-period"} onClick={exportPeriodExcel} />
          <ExportCard icon={FileText} title="Reporte del periodo en PDF" description="Listo para imprimir o enviar por WhatsApp a tu socio o contador." action="Descargar PDF" busy={busy === "pdf"} onClick={exportPeriodPdf} />
          <ExportCard icon={Database} title="Todos los datos en Excel" description="Clientes, préstamos, pagos, plan de cuotas, visitas, gastos, cuadres y usuarios. Tus datos son tuyos." action="Exportar todo" busy={busy === "xlsx-all"} onClick={exportAll} />
          <ExportCard icon={SheetIcon} title="Pagos en CSV" description="Todos los recibos con fecha, hora, cobrador y GPS, para usar en cualquier programa." action="Descargar CSV" busy={busy === "csv"} onClick={exportCsv} />
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: "jade" | "coral" }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <Fit className={cn("amount mt-1 text-xl font-bold sm:text-2xl", tone === "jade" && "text-jade", tone === "coral" && "text-coral")}>{value}</Fit>
      <p className="mt-1 text-xs text-faint">{hint}</p>
    </Card>
  );
}

function Row({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2 text-muted">
        <span className="size-2.5 rounded-sm" style={{ background: color }} /> {label}
      </span>
      <span className="amount font-semibold">{value}</span>
    </div>
  );
}

function ExportCard({ icon: Icon, title, description, action, busy, onClick }: { icon: typeof FileText; title: string; description: string; action: string; busy: boolean; onClick: () => void }) {
  return (
    <Card className="flex flex-col p-5">
      <span className="flex size-11 items-center justify-center rounded-xl bg-jade-soft text-jade-strong">
        <Icon className="size-5" />
      </span>
      <p className="mt-4 font-display text-lg font-semibold">{title}</p>
      <p className="mt-1 flex-1 text-sm text-muted">{description}</p>
      <Button className="mt-4 self-start" variant="outline" loading={busy} onClick={onClick}>
        {action}
      </Button>
    </Card>
  );
}

export default function ReportsPage() {
  return (
    <Suspense>
      <ReportsInner />
    </Suspense>
  );
}
