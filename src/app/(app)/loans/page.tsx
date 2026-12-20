"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Landmark, Plus, Search } from "lucide-react";
import { useData, useVisibleRoutes } from "@/lib/hooks";
import { FREQUENCY_LABEL, HEALTH_META, type LoanHealth } from "@/lib/domain/loan-math";
import { cn, day, fullName, money, moneyShort } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Progress, Segmented, Select } from "@/components/ui/primitives";

type Filter = "active" | "late" | "default" | "closed" | "all";

export default function LoansPage() {
  const { t, idx } = useData();
  const routes = useVisibleRoutes();
  const [filter, setFilter] = useState<Filter>("active");
  const [routeId, setRouteId] = useState("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(
    () =>
      t.loans
        .map((loan) => ({ loan, state: idx.loanStates.get(loan.id)!, client: idx.clientById.get(loan.clientId)! }))
        .filter((r) => r.client)
        .sort((a, b) => b.loan.createdAt.localeCompare(a.loan.createdAt)),
    [t.loans, idx],
  );

  const match = (h: LoanHealth, f: Filter) =>
    f === "all" ||
    (f === "active" && (h === "current" || h === "late" || h === "default")) ||
    (f === "late" && h === "late") ||
    (f === "default" && h === "default") ||
    (f === "closed" && (h === "paid" || h === "renewed" || h === "cancelled"));

  const base = rows.filter((r) => routeId === "all" || r.loan.routeId === routeId);
  const count = (f: Filter) => base.filter((r) => match(r.state.health, f)).length;
  const shown = base
    .filter((r) => match(r.state.health, filter))
    .filter((r) => !query || fullName(r.client).toLowerCase().includes(query.toLowerCase()) || r.loan.code.toLowerCase().includes(query.toLowerCase()));
  const totalBalance = shown.reduce((s, r) => s + (r.loan.status === "active" ? r.state.balance : 0), 0);

  return (
    <div>
      <PageHeader
        title="Préstamos"
        subtitle={`${shown.length} préstamos${totalBalance ? `, ${moneyShort(totalBalance)} por cobrar` : ""}`}
        actions={
          <Link href="/loans/new">
            <Button icon={<Plus className="size-4" />}>Nuevo préstamo</Button>
          </Link>
        }
      />
      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" />
            <Input className="pl-10" placeholder="Cliente o código (P-0001)" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Select className="w-auto min-w-40" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
            <option value="all">Todas las rutas</option>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </Select>
        </div>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "active", label: `Activos ${count("active")}` },
            { value: "late", label: `Atrasados ${count("late")}` },
            { value: "default", label: `En mora ${count("default")}` },
            { value: "closed", label: `Cerrados ${count("closed")}` },
            { value: "all", label: "Todos" },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={<Landmark className="size-6" />} title="Sin préstamos en esta vista" description="Cambia el filtro o crea un préstamo nuevo." />
      ) : (
        <Card className="stagger divide-y divide-line overflow-hidden">
          <div className="hidden grid-cols-[90px_1.4fr_1fr_1fr_1.2fr_110px_20px] gap-3 px-4 py-2.5 text-xs font-semibold text-faint md:grid">
            <span>Código</span>
            <span>Cliente</span>
            <span>Prestado</span>
            <span>Cuota</span>
            <span>Progreso</span>
            <span className="text-right">Saldo</span>
            <span />
          </div>
          {shown.slice(0, 200).map(({ loan, state, client }) => {
            const meta = HEALTH_META[state.health];
            return (
              <Link
                key={loan.id}
                href={`/loans/${loan.id}`}
                className="pressable grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-surface-2/60 md:grid-cols-[90px_1.4fr_1fr_1fr_1.2fr_110px_20px]"
              >
                <span className="hidden text-sm font-semibold text-muted md:block">{loan.code}</span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{fullName(client)}</span>
                  <span className="block truncate text-xs text-muted">
                    <span className="md:hidden">{loan.code}, </span>
                    {day(loan.startDate)}
                  </span>
                </span>
                <span className="hidden text-sm md:block">{money(loan.principal)}</span>
                <span className="hidden text-sm md:block">
                  {money(loan.installmentAmount)} <span className="text-xs text-faint">{FREQUENCY_LABEL[loan.frequency].toLowerCase()}</span>
                </span>
                <span className="col-span-2 row-start-2 flex items-center gap-2 md:col-span-1 md:row-start-auto">
                  <Progress value={state.progress} className="h-1.5 flex-1" tone={meta.tone === "neutral" || meta.tone === "info" ? "info" : meta.tone} />
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                </span>
                <span className={cn("amount text-right font-bold", state.balance === 0 && "text-faint")}>{money(state.balance)}</span>
                <ChevronRight className="hidden size-4 text-faint md:block" />
              </Link>
            );
          })}
        </Card>
      )}
    </div>
  );
}
