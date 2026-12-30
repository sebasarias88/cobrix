"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ListOrdered, Pencil, Plus, UserPlus } from "lucide-react";
import { useData } from "@/lib/hooks";
import { collectorPerformance, portfolioSummary } from "@/lib/domain/analytics";
import { dateKeyOf } from "@/lib/domain/calendar";
import { routeService, userService } from "@/lib/services";
import type { Route } from "@/lib/domain/types";
import { cn, fullName, money, moneyShort, pct, joinParts } from "@/lib/format";
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, PageHeader, Segmented, Select } from "@/components/ui/primitives";
import { Sheet, toast, toastError } from "@/components/ui/overlay";
import { MapView, type MapMarker } from "@/components/map/MapView";

const COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4", "#ef4444", "#84cc16"];
const HEALTH_COLOR = { current: "#7cb518", late: "#f0b54a", default: "#f2705f", none: "#93a4b5" } as const;

export default function RoutesPage() {
  const { t, idx, today } = useData();
  const [mapMode, setMapMode] = useState<"route" | "health" | "today">("route");
  const [editing, setEditing] = useState<Partial<Route> | null>(null);
  const [orderRoute, setOrderRoute] = useState<Route | null>(null);
  const [collectorOpen, setCollectorOpen] = useState(false);

  const monthStart = `${today.slice(0, 8)}01`;
  const performance = useMemo(() => collectorPerformance(t, idx, monthStart, today), [t, idx, monthStart, today]);

  const markers: MapMarker[] = useMemo(() => {
    if (mapMode === "today") {
      return t.payments
        .filter((p) => !p.voided && p.location && dateKeyOf(p.paidAt) === today)
        .map((p) => {
          const c = idx.clientById.get(p.clientId);
          return { id: p.id, position: p.location!, color: idx.routeById.get(p.routeId)?.color ?? "#7cb518", label: `${c ? fullName(c) : ""}: ${money(p.amount)}` };
        });
    }
    return t.clients
      .filter((c) => c.location)
      .map((c) => {
        const loan = idx.activeLoanByClient.get(c.id);
        const st = loan ? idx.loanStates.get(loan.id) : undefined;
        const health = !st ? "none" : st.health === "late" ? "late" : st.health === "default" ? "default" : "current";
        return {
          id: c.id,
          position: c.location!,
          color: mapMode === "route" ? idx.routeById.get(c.routeId)?.color ?? "#999" : HEALTH_COLOR[health],
          label: `${fullName(c)}${st ? `: saldo ${money(st.balance)}` : ""}`,
          popup: (
            <Link href={`/clients/${c.id}`} className="font-semibold">
              {fullName(c)}
            </Link>
          ),
        };
      });
  }, [t, idx, mapMode, today]);

  const collectors = t.users.filter((u) => u.role === "collector");

  return (
    <div>
      <PageHeader
        title="Rutas y cobradores"
        subtitle={`${t.routes.length} rutas, ${collectors.length} cobradores`}
        actions={
          <>
            <Button variant="secondary" icon={<UserPlus className="size-4" />} onClick={() => setCollectorOpen(true)}>Cobrador</Button>
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing({ name: "", description: "", color: COLORS[t.routes.length % COLORS.length], collectorId: null })}>Nueva ruta</Button>
          </>
        }
      />

      <Card className="mb-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <Segmented
            value={mapMode}
            onChange={setMapMode}
            options={[
              { value: "route", label: "Por ruta" },
              { value: "health", label: "Por estado" },
              { value: "today", label: "Cobros de hoy (GPS)" },
            ]}
          />
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {mapMode === "health"
              ? (
                  [
                    ["Al día", HEALTH_COLOR.current],
                    ["Atrasado", HEALTH_COLOR.late],
                    ["En mora", HEALTH_COLOR.default],
                    ["Sin préstamo", HEALTH_COLOR.none],
                  ] as const
                ).map(([l, c]) => (
                  <span key={l} className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full" style={{ background: c }} /> {l}
                  </span>
                ))
              : t.routes.map((r) => (
                  <span key={r.id} className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full" style={{ background: r.color }} /> {r.name}
                  </span>
                ))}
          </div>
        </div>
        <div className="px-3 pb-3">
          <MapView key={mapMode} height={380} markers={markers} />
          {mapMode === "today" && markers.length === 0 && <p className="pt-2 text-center text-sm text-muted">Aún no hay cobros con GPS hoy.</p>}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {t.routes.map((r) => {
          const s = portfolioSummary(t, idx, r.id);
          const collector = r.collectorId ? idx.userById.get(r.collectorId) : undefined;
          return (
            <Card key={r.id} className="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="size-3 rounded-full" style={{ background: r.color }} />
                  <div>
                    <p className="font-display text-lg font-semibold">{r.name}</p>
                    <p className="text-xs text-muted">{r.description}</p>
                  </div>
                </div>
                <button className="rounded-lg p-2 text-muted hover:bg-surface-2" aria-label="Editar ruta" onClick={() => setEditing(r)}>
                  <Pencil className="size-4" />
                </button>
              </div>
              <div className="mt-4 flex items-center gap-2.5">
                {collector ? <Avatar name={collector.name} color={collector.avatarColor} size="sm" /> : null}
                <span className="text-sm">{collector?.name ?? <span className="text-coral">Sin cobrador asignado</span>}</span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-surface-2 p-2">
                  <p className="amount font-bold">{s.totalClients}</p>
                  <p className="text-[11px] text-muted">clientes</p>
                </div>
                <div className="rounded-xl bg-surface-2 p-2">
                  <p className="amount font-bold">{moneyShort(s.capitalOnStreet)}</p>
                  <p className="text-[11px] text-muted">en la calle</p>
                </div>
                <div className="rounded-xl bg-surface-2 p-2">
                  <p className={cn("amount font-bold", s.delinquencyRate > 20 ? "text-coral" : s.delinquencyRate > 10 ? "text-brass" : "text-jade")}>{pct(s.delinquencyRate, 0)}</p>
                  <p className="text-[11px] text-muted">en mora</p>
                </div>
              </div>
              <Button variant="outline" size="sm" className="mt-4 w-full" icon={<ListOrdered className="size-4" />} onClick={() => setOrderRoute(r)}>
                Ordenar visitas
              </Button>
            </Card>
          );
        })}
      </div>

      <Card className="mt-5">
        <CardHeader title="Rendimiento de cobradores" subtitle="Mes en curso" />
        {/* Phones: one card per collector instead of a wide table. */}
        <ul className="stagger divide-y divide-line px-4 pb-2 sm:hidden">
          {performance.map((p) => (
            <li key={p.user.id} className="py-3">
              <div className="flex items-center gap-2">
                <Avatar name={p.user.name} color={p.user.avatarColor} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.user.name}</span>
                  <span className="block text-xs text-muted">{p.route?.name ?? "Sin ruta"}</span>
                </span>
                <Badge tone={p.effectiveness >= 85 ? "success" : p.effectiveness >= 70 ? "warning" : "danger"}>{pct(p.effectiveness, 0)}</Badge>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                <dt className="text-muted">Recaudado</dt>
                <dd className="amount text-right font-semibold">{money(p.collected)}</dd>
                <dt className="text-muted">Pagos · visitas sin pago</dt>
                <dd className="text-right">{p.payments} · {p.visitsWithoutPayment}</dd>
                <dt className="text-muted">Diferencias de caja</dt>
                <dd className={cn("amount text-right font-semibold", p.cashDifference < 0 ? "text-coral" : "text-muted")}>{money(p.cashDifference)}</dd>
              </dl>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto px-4 pb-3 sm:block sm:px-5">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs text-faint">
                <th className="py-2 font-semibold">Cobrador</th>
                <th className="py-2 text-right font-semibold">Recaudado</th>
                <th className="py-2 text-right font-semibold">Pagos</th>
                <th className="py-2 text-right font-semibold">Visitas sin pago</th>
                <th className="py-2 text-right font-semibold">Efectividad</th>
                <th className="py-2 text-right font-semibold">Diferencias caja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {performance.map((p) => (
                <tr key={p.user.id}>
                  <td className="py-2.5">
                    <span className="flex items-center gap-2">
                      <Avatar name={p.user.name} color={p.user.avatarColor} size="sm" />
                      <span>
                        <span className="block font-semibold">{p.user.name}</span>
                        <span className="block text-xs text-muted">{p.route?.name ?? "Sin ruta"}</span>
                      </span>
                    </span>
                  </td>
                  <td className="amount py-2.5 text-right font-semibold">{money(p.collected)}</td>
                  <td className="py-2.5 text-right">{p.payments}</td>
                  <td className="py-2.5 text-right">{p.visitsWithoutPayment}</td>
                  <td className="py-2.5 text-right">
                    <Badge tone={p.effectiveness >= 85 ? "success" : p.effectiveness >= 70 ? "warning" : "danger"}>{pct(p.effectiveness, 0)}</Badge>
                  </td>
                  <td className={cn("amount py-2.5 text-right font-semibold", p.cashDifference < 0 ? "text-coral" : "text-muted")}>{money(p.cashDifference)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <RouteSheet route={editing} onClose={() => setEditing(null)} />
      <OrderSheet route={orderRoute} onClose={() => setOrderRoute(null)} />
      <CollectorSheet open={collectorOpen} onClose={() => setCollectorOpen(false)} />
    </div>
  );
}

function RouteSheet({ route, onClose }: { route: Partial<Route> | null; onClose: () => void }) {
  const { t } = useData();
  const [form, setForm] = useState<Partial<Route>>({});
  const [busy, setBusy] = useState(false);
  const [lastId, setLastId] = useState<string | undefined>("__");
  if (route && (route.id ?? "new") !== lastId) {
    setLastId(route.id ?? "new");
    setForm(route);
  }
  return (
    <Sheet
      open={!!route}
      onClose={() => {
        setLastId("__");
        onClose();
      }}
      title={route?.id ? `Editar ${route.name}` : "Nueva ruta"}
      footer={
        <Button
          size="lg"
          className="w-full"
          loading={busy}
          disabled={!form.name?.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await routeService.save({ ...form, name: form.name!.trim() });
              toast(route?.id ? "Ruta actualizada" : "Ruta creada");
              setLastId("__");
              onClose();
            } catch (e) {
              toastError(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          Guardar ruta
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Nombre">
          <Input value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ruta Oriente" />
        </Field>
        <Field label="Barrios o zona">
          <Input value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <Field label="Cobrador">
          <Select value={form.collectorId ?? ""} onChange={(e) => setForm({ ...form, collectorId: e.target.value || null })}>
            <option value="">Sin asignar</option>
            {t.users.filter((u) => u.role === "collector").map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </Select>
        </Field>
        <div>
          <span className="mb-1.5 block text-sm font-medium text-muted">Color</span>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} onClick={() => setForm({ ...form, color: c })} aria-label={c} className={cn("size-9 rounded-full border-4", form.color === c ? "border-text" : "border-transparent")} style={{ background: c }} />
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function OrderSheet({ route, onClose }: { route: Route | null; onClose: () => void }) {
  const { t } = useData();
  const [ids, setIds] = useState<string[]>([]);
  const [forRoute, setForRoute] = useState<string | null>(null);
  if (route && forRoute !== route.id) {
    setForRoute(route.id);
    setIds(t.clients.filter((c) => c.routeId === route.id).sort((a, b) => a.routeOrder - b.routeOrder).map((c) => c.id));
  }
  const byId = new Map(t.clients.map((c) => [c.id, c]));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    setIds(next);
  };
  const close = () => {
    setForRoute(null);
    onClose();
  };
  return (
    <Sheet
      open={!!route}
      onClose={close}
      title={`Orden de visita, ${route?.name ?? ""}`}
      description="Así aparecen los clientes en el cobro del día."
      footer={
        <Button
          size="lg"
          className="w-full"
          onClick={async () => {
            if (!route) return;
            await routeService.reorder(route.id, ids);
            toast("Orden guardado");
            close();
          }}
        >
          Guardar orden
        </Button>
      }
    >
      <div className="divide-y divide-line">
        {ids.map((id, i) => {
          const c = byId.get(id);
          if (!c) return null;
          return (
            <div key={id} className="flex items-center gap-3 py-2">
              <span className="w-6 text-right text-sm font-bold text-faint">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{fullName(c)}</span>
                <span className="block truncate text-xs text-muted">{joinParts(c.neighborhood, c.address) || "Sin dirección"}</span>
              </span>
              <button className="rounded-lg p-2 text-muted hover:bg-surface-2 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir">
                <ArrowUp className="size-4" />
              </button>
              <button className="rounded-lg p-2 text-muted hover:bg-surface-2 disabled:opacity-30" disabled={i === ids.length - 1} onClick={() => move(i, 1)} aria-label="Bajar">
                <ArrowDown className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function CollectorSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Nuevo cobrador"
      description="Podrá ver solo los clientes de la ruta que le asignes."
      footer={
        <Button
          size="lg"
          className="w-full"
          loading={busy}
          disabled={name.trim().length < 3}
          onClick={async () => {
            setBusy(true);
            await userService.save({ name: name.trim(), phone, role: "collector" });
            setBusy(false);
            setName("");
            setPhone("");
            toast("Cobrador creado. Asígnale una ruta.");
            onClose();
          }}
        >
          Crear cobrador
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Nombre completo">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Celular">
          <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
