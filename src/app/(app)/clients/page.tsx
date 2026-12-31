"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Search, UserPlus, Users } from "lucide-react";
import { useCurrentUser, useData, useVisibleRoutes } from "@/lib/hooks";
import { HEALTH_META, SCORE_META } from "@/lib/domain/loan-math";
import { can } from "@/lib/domain/permissions";
import { cn, fullName, money, plural, joinParts } from "@/lib/format";
import { Avatar, Badge, Button, Card, EmptyState, Input, PageHeader, Segmented, Select } from "@/components/ui/primitives";

type Filter = "all" | "current" | "late" | "none" | "blocked";

export default function ClientsPage() {
  const { t, idx } = useData();
  const user = useCurrentUser();
  const routes = useVisibleRoutes();
  const [query, setQuery] = useState("");
  const [routeId, setRouteId] = useState("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<"route" | "name" | "balance" | "arrears">("route");

  const rows = useMemo(() => {
    const allowed = new Set(routes.map((r) => r.id));
    return t.clients
      .filter((c) => allowed.has(c.routeId))
      .map((c) => {
        const loan = idx.activeLoanByClient.get(c.id);
        const state = loan ? idx.loanStates.get(loan.id) : undefined;
        return { client: c, loan, state, score: idx.scores.get(c.id), route: idx.routeById.get(c.routeId) };
      });
  }, [t.clients, idx, routes]);

  const counts = {
    all: rows.length,
    current: rows.filter((r) => r.state?.health === "current").length,
    late: rows.filter((r) => r.state && (r.state.health === "late" || r.state.health === "default")).length,
    none: rows.filter((r) => !r.loan).length,
    blocked: rows.filter((r) => r.client.blocked).length,
  };

  const shown = rows
    .filter((r) => routeId === "all" || r.client.routeId === routeId)
    .filter((r) => {
      if (filter === "current") return r.state?.health === "current";
      if (filter === "late") return r.state && (r.state.health === "late" || r.state.health === "default");
      if (filter === "none") return !r.loan;
      if (filter === "blocked") return r.client.blocked;
      return true;
    })
    .filter((r) => {
      if (!query) return true;
      const q = query.toLowerCase();
      return fullName(r.client).toLowerCase().includes(q) || r.client.documentId.includes(q) || r.client.phone.replace(/\s/g, "").includes(q.replace(/\s/g, "")) || r.client.neighborhood.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (sort === "name") return fullName(a.client).localeCompare(fullName(b.client));
      if (sort === "balance") return (b.state?.balance ?? 0) - (a.state?.balance ?? 0);
      if (sort === "arrears") return (b.state?.arrears ?? 0) - (a.state?.arrears ?? 0);
      return a.client.routeId.localeCompare(b.client.routeId) || a.client.routeOrder - b.client.routeOrder;
    });

  return (
    <div>
      <PageHeader
        title="Clientes"
        subtitle={`${counts.all} clientes, ${rows.filter((r) => r.loan).length} con préstamo activo`}
        actions={
          can(user, "clients.create") && (
            <Link href="/clients/new">
              <Button icon={<UserPlus className="size-4" />}>Nuevo cliente</Button>
            </Link>
          )
        }
      />

      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" />
            <Input className="pl-10" placeholder="Nombre, cédula, teléfono o barrio" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {routes.length > 1 && (
            <Select className="w-auto min-w-40" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
              <option value="all">Todas las rutas</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          )}
          <Select className="w-auto min-w-40" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="route">Orden de ruta</option>
            <option value="name">Nombre</option>
            <option value="balance">Mayor saldo</option>
            <option value="arrears">Mayor atraso</option>
          </Select>
        </div>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={([
            { value: "all", label: `Todos ${counts.all}` },
            { value: "current", label: `Al día ${counts.current}` },
            { value: "late", label: `Atrasados ${counts.late}` },
            { value: "none", label: `Sin préstamo ${counts.none}` },
            { value: "blocked", label: `Bloqueados ${counts.blocked}` },
          ] as { value: Filter; label: string }[]).filter((o) => o.value === filter || (o.value !== "blocked" && o.value !== "none") || counts[o.value as "none" | "blocked"] > 0)}
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={<Users className="size-6" />} title="Sin resultados" description="Prueba con otro nombre o cambia los filtros." />
      ) : (
        <Card className="stagger divide-y divide-line overflow-hidden">
          {shown.map(({ client, loan, state, score, route }) => (
            <Link key={client.id} href={`/clients/${client.id}`} className="pressable flex items-center gap-3 px-4 py-3 hover:bg-surface-2/60">
              <Avatar name={fullName(client)} color={route?.color} className="max-[380px]:hidden" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-semibold leading-snug">
                  <span className="line-clamp-2 break-words">{fullName(client)}</span>
                  {client.blocked && <Badge tone="danger">Bloqueado</Badge>}
                </p>
                <p className="truncate text-sm text-muted">
                  {joinParts(client.neighborhood, routes.length > 1 ? route?.name : undefined) || client.phone || "Sin dirección"}
                </p>
              </div>
              <div className="hidden sm:block">{score && <Badge tone={SCORE_META[score.score].tone} dot>{SCORE_META[score.score].label}</Badge>}</div>
              <div className="shrink-0 text-right sm:w-36">
                {loan && state ? (
                  <>
                    <p className="amount font-bold whitespace-nowrap">{money(state.balance)}</p>
                    <p className={cn("text-xs whitespace-nowrap", state.health === "current" ? "text-faint" : state.health === "late" ? "text-brass" : "text-coral")}>
                      {state.health === "current" ? `${loan.code}, al día` : `${HEALTH_META[state.health].label}, ${plural(state.overdueCount, "cuota", "cuotas")}`}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-faint">Sin préstamo activo</p>
                )}
              </div>
              <ChevronRight className="size-4 shrink-0 text-faint" />
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
