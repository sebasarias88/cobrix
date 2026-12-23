"use client";

import { CountUp, Fit } from "@/components/ui/motion";
import Link from "next/link";
import { useMemo } from "react";
import { AlertTriangle, ArrowUpRight, Calculator, HandCoins, Landmark, RefreshCcw, UserPlus } from "lucide-react";
import { useCurrentUser, useData } from "@/lib/hooks";
import { useDb } from "@/lib/store/db";
import { addDays, diffDays, dateKeyOf } from "@/lib/domain/calendar";
import { collectionList, isCollectableDay, dailySeries, loansEndingSoon, periodMetrics, portfolioSummary, routesProgress, topDebtors, bucketSeries } from "@/lib/domain/analytics";
import { SCORE_META } from "@/lib/domain/loan-math";
import { demoService } from "@/lib/services";
import { cn, dayLong, fullName, money, moneyShort, pct, plural } from "@/lib/format";
import { Avatar, Badge, Button, Card, CardHeader, Progress } from "@/components/ui/primitives";
import { BarsChart, Legend, type SeriesDef } from "@/components/ui/charts";
import { toast } from "@/components/ui/overlay";
import { RouteRibbon, type StopStatus } from "@/features/collect/RouteRibbon";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

const SERIES: SeriesDef[] = [
  { key: "collected", label: "Recaudado", color: "var(--jade)" },
  { key: "disbursed", label: "Prestado", color: "var(--sky)" },
];

export default function DashboardPage() {
  const { t, idx, today } = useData();
  const user = useCurrentUser();
  const seededAt = useDb((s) => s.seededAt);

  // On Sundays/holidays without collection, show how the last working day ended.
  const refDay = useMemo(() => {
    let d = today;
    for (let i = 0; i < 7 && !isCollectableDay(d, t); i++) d = addDays(d, -1);
    return d;
  }, [today, t]);
  const isToday = refDay === today;

  const data = useMemo(() => {
    const monthStart = `${today.slice(0, 8)}01`;
    const progress = routesProgress(t, idx, refDay).map((p) => ({
      ...p,
      stops: collectionList(t, idx, refDay, p.route.id).map<StopStatus>((i) => (i.status === "paid" ? "paid" : i.status === "partial" ? "partial" : i.status === "missed" ? "missed" : "pending")),
    }));
    return {
      summary: portfolioSummary(t, idx),
      month: periodMetrics(t, idx, monthStart, today),
      todayMetrics: periodMetrics(t, idx, refDay, refDay),
      progress,
      series: bucketSeries(dailySeries(t, idx, addDays(today, -20), today), "day"),
      debtors: topDebtors(t, idx, 5),
      renewals: loansEndingSoon(t, idx, 2).filter((x) => x.score?.score === "green" || x.score?.score === "yellow").slice(0, 5),
    };
  }, [t, idx, today, refDay]);

  const { summary, month, todayMetrics, progress } = data;
  const staleDays = seededAt ? diffDays(today, dateKeyOf(seededAt)) : 0;
  const expectedToday = progress.reduce((s, p) => s + p.expected, 0);
  const collectedToday = progress.reduce((s, p) => s + p.collected, 0);

  return (
    <div className="stagger space-y-5">
      <div>
        <p className="text-sm text-muted">{dayLong(today)}</p>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">
          {greeting()}, {user?.name.split(" ")[0]}
        </h1>
      </div>

      {staleDays >= 2 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-brass/30 bg-brass-soft p-4 text-sm">
          <RefreshCcw className="size-5 text-brass" />
          <p className="flex-1">Los datos del demo se generaron hace {staleDays} días. Actualízalos para que los cobros coincidan con hoy.</p>
          <Button size="sm" variant="outline" onClick={() => { demoService.reset(); toast("Datos del demo actualizados"); }}>
            Actualizar demo
          </Button>
        </div>
      )}

      {/* Routes today: the signature view */}
      <Card className="glow-lime overflow-hidden p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
            <p className="text-sm text-muted">{isToday ? "Recaudo de hoy" : `Hoy no hay cobro. Así cerró el ${dayLong(refDay).toLowerCase()}`}</p>
            <Fit className="amount mt-1 text-4xl font-bold sm:text-5xl">
              <CountUp value={collectedToday} />
            </Fit>
            <p className="mt-1 text-sm text-muted">
              de {money(expectedToday)} programado, {todayMetrics.paymentsCount} pagos recibidos
            </p>
          </div>
          <Link href={isToday ? "/collect" : `/cash?date=${refDay}`}>
            <Button variant="outline" icon={<HandCoins className="size-4" />}>{isToday ? "Ver cobro del día" : "Ver caja de ese día"}</Button>
          </Link>
        </div>
        <div className="mt-6 space-y-5">
          {progress.map((p) => (
            <Link key={p.route.id} href={isToday ? `/collect?route=${p.route.id}` : `/cash?route=${p.route.id}&date=${refDay}`} className="block rounded-xl transition-colors hover:bg-surface-2/50">
              <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.route.color }} />
                  <span className="truncate font-semibold">{p.route.name}</span>
                  <span className="hidden truncate text-muted sm:inline">{p.collector?.name}</span>
                </span>
                <span className="shrink-0 text-muted">
                  <span className="amount font-semibold text-text">{moneyShort(p.collected)}</span> · {p.done}/{p.total}
                </span>
              </div>
              {p.stops.length ? <RouteRibbon stops={p.stops} animate live={isToday} /> : <p className="py-2 text-xs text-faint">Sin cobros programados hoy</p>}
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Capital en la calle" value={moneyShort(summary.capitalOnStreet)} hint={`${summary.activeLoans} préstamos activos`} />
        <Kpi label="Por cobrar" value={moneyShort(summary.portfolioBalance)} hint={`Incluye ${moneyShort(summary.expectedInterest)} de interés`} />
        <Kpi label="Ganancia del mes" value={moneyShort(month.interestEarned)} hint={`Gastos ${moneyShort(month.expenses)}`} tone="success" />
        <Kpi
          label="Cartera en mora"
          value={pct(summary.delinquencyRate)}
          hint={`${summary.lateLoans + summary.defaultLoans} clientes atrasados`}
          tone={summary.delinquencyRate > 20 ? "danger" : summary.delinquencyRate > 10 ? "warning" : "success"}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Recaudado vs. prestado" subtitle="Últimos 21 días" action={<Legend series={SERIES} />} />
          <div className="px-2 pt-3 pb-3 sm:px-4">
            <BarsChart data={data.series} series={SERIES} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Acciones rápidas" />
          <div className="grid grid-cols-2 gap-2 p-4 sm:p-5">
            {[
              { href: "/loans/new", label: "Nuevo préstamo", icon: Landmark },
              { href: "/clients/new", label: "Nuevo cliente", icon: UserPlus },
              { href: "/simulator", label: "Simulador", icon: Calculator },
              { href: "/reports", label: "Reportes", icon: ArrowUpRight },
            ].map((a) => (
              <Link key={a.href} href={a.href} className="flex flex-col gap-3 rounded-xl border border-line p-3.5 text-sm font-semibold transition-colors hover:border-jade">
                <a.icon className="size-5 text-jade" />
                {a.label}
              </Link>
            ))}
          </div>
          <div className="border-t border-line px-4 py-4 sm:px-5">
            <p className="mb-2 text-sm text-muted">Este mes</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="amount text-lg font-bold">{month.newLoans}</p>
                <p className="text-xs text-muted">nuevos</p>
              </div>
              <div>
                <p className="amount text-lg font-bold">{month.renewals}</p>
                <p className="text-xs text-muted">renovaciones</p>
              </div>
              <div>
                <p className="amount text-lg font-bold">{moneyShort(month.disbursed)}</p>
                <p className="text-xs text-muted">prestado</p>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Clientes en mora"
            subtitle="Ordenados por valor atrasado"
            action={<Link href="/reports?tab=portfolio" className="text-sm font-semibold text-jade">Ver todos</Link>}
          />
          <div className="divide-y divide-line px-4 pb-2 sm:px-5">
            {data.debtors.length === 0 && <p className="py-6 text-center text-sm text-muted">Ningún cliente atrasado. Excelente.</p>}
            {data.debtors.map(({ loan, client, state }) => (
              <Link key={loan.id} href={`/loans/${loan.id}`} className="flex items-center gap-3 py-3">
                <span className={cn("flex size-9 items-center justify-center rounded-xl", state.health === "default" ? "bg-coral-soft text-coral" : "bg-brass-soft text-brass")}>
                  <AlertTriangle className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{fullName(client)}</span>
                  <span className="block text-xs text-muted">
                    {plural(state.overdueCount, "cuota", "cuotas")}, {plural(state.daysLate, "día", "días")} de atraso
                  </span>
                </span>
                <span className="amount text-right text-sm font-bold text-coral">{money(state.arrears)}</span>
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Listos para renovar" subtitle="Buenos pagadores a punto de terminar" />
          <div className="divide-y divide-line px-4 pb-2 sm:px-5">
            {data.renewals.length === 0 && <p className="py-6 text-center text-sm text-muted">No hay préstamos por terminar.</p>}
            {data.renewals.map(({ loan, client, state, score }) => (
              <Link key={loan.id} href={`/loans/${loan.id}?renew=1`} className="flex items-center gap-3 py-3">
                <Avatar name={fullName(client)} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-semibold">{fullName(client)}</span>
                    {score && <Badge tone={SCORE_META[score.score].tone}>{SCORE_META[score.score].label}</Badge>}
                  </span>
                  <span className="mt-1.5 flex items-center gap-3">
                    <Progress value={state.progress} className="h-1.5 min-w-0 flex-1" />
                    <span className="shrink-0 text-xs whitespace-nowrap text-muted">Le faltan {money(state.balance)}</span>
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: "success" | "warning" | "danger" }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <Fit className={cn("amount mt-1 text-2xl font-bold sm:text-3xl", tone === "danger" && "text-coral", tone === "warning" && "text-brass", tone === "success" && "text-jade")}>{value}</Fit>
      <p className="mt-1 text-xs text-faint">{hint}</p>
    </Card>
  );
}
