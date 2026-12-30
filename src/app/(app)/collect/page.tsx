"use client";

import { CountUp, Fit } from "@/components/ui/motion";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Check, Navigation, Phone, Search, MapPinned, CalendarOff, Save, X } from "lucide-react";
import { useCurrentUser, useData, useVisibleRoutes } from "@/lib/hooks";
import { collectionList, isCollectableDay, type CollectionItem } from "@/lib/domain/analytics";
import { dateKeyOf, holidayOn, isSunday } from "@/lib/domain/calendar";
import { HEALTH_META } from "@/lib/domain/loan-math";
import { currentPosition, paymentService, routeService } from "@/lib/services";
import type { Loan, Payment, GeoPoint } from "@/lib/domain/types";
import { cn, dayLong, fullName, money, phoneForWhatsApp, time, joinParts } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Input, Segmented } from "@/components/ui/primitives";
import { toast, toastError } from "@/components/ui/overlay";
import { RouteRibbon, type StopStatus } from "@/features/collect/RouteRibbon";
import { PaymentSheet, ReceiptSheet, VisitSheet, WhatsAppIcon } from "@/features/collect/PaymentSheets";
import { VISIT_RESULT_LABEL } from "@/lib/services/payments";

type Filter = "pending" | "visited" | "all";

function distance(a: GeoPoint, b: GeoPoint) {
  const dx = (a.lng - b.lng) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  const dy = a.lat - b.lat;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Greedy nearest-neighbour ordering starting from the collector's position. */
function optimizeOrder(items: CollectionItem[], start: GeoPoint): CollectionItem[] {
  const rest = [...items];
  const out: CollectionItem[] = [];
  let cur = start;
  while (rest.length) {
    let best = 0;
    let bestD = Infinity;
    rest.forEach((it, i) => {
      const d = it.client.location ? distance(cur, it.client.location) : 1e9;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    const [next] = rest.splice(best, 1);
    out.push(next);
    if (next.client.location) cur = next.client.location;
  }
  return out;
}

function CollectPageInner() {
  const { t, idx, today } = useData();
  const user = useCurrentUser();
  const routes = useVisibleRoutes();
  const params = useSearchParams();
  const router = useRouter();
  const routeId = params.get("route") && routes.some((r) => r.id === params.get("route")) ? params.get("route")! : routes[0]?.id;
  const route = routes.find((r) => r.id === routeId);

  const [filter, setFilter] = useState<Filter>("pending");
  const [query, setQuery] = useState("");
  const [customOrder, setCustomOrder] = useState<string[] | null>(null);
  const [payLoan, setPayLoan] = useState<Loan | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [visitLoan, setVisitLoan] = useState<Loan | null>(null);
  const [visitOpen, setVisitOpen] = useState(false);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [quickBusy, setQuickBusy] = useState<string | null>(null);
  const [optimizing, setOptimizing] = useState(false);

  const list = useMemo(() => (routeId ? collectionList(t, idx, today, routeId) : []), [t, idx, today, routeId]);
  const ordered = useMemo(() => {
    if (!customOrder) return list;
    const pos = new Map(customOrder.map((id, i) => [id, i]));
    return [...list].sort((a, b) => (pos.get(a.loan.id) ?? 999) - (pos.get(b.loan.id) ?? 999));
  }, [list, customOrder]);

  const visited = ordered.filter((i) => i.status !== "pending");
  const pending = ordered.filter((i) => i.status === "pending");
  const collected = t.payments
    .filter((p) => !p.voided && p.kind !== "renewal" && p.routeId === routeId && dateKeyOf(p.paidAt) === today)
    .reduce((s, p) => s + p.amount, 0);
  const expected = list.reduce((s, i) => s + Math.min(i.expectedToday, i.loan.installmentAmount * 3), 0);

  const shown = (filter === "pending" ? pending : filter === "visited" ? visited : ordered).filter((i) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return fullName(i.client).toLowerCase().includes(q) || i.client.neighborhood.toLowerCase().includes(q) || i.client.address.toLowerCase().includes(q);
  });

  const stops: StopStatus[] = ordered.map((i) => (i.status === "paid" ? "paid" : i.status === "partial" ? "partial" : i.status === "missed" ? "missed" : "pending"));
  const noCollection = !isCollectableDay(today, t);
  const holiday = holidayOn(today);

  const quickPay = async (item: CollectionItem) => {
    setQuickBusy(item.loan.id);
    try {
      const location = await currentPosition(2000);
      const amount = Math.min(item.loan.installmentAmount, item.state.balance);
      const p = await paymentService.register({ loanId: item.loan.id, amount, method: "cash", location });
      toast(`${fullName(item.client)} pagó ${money(amount)}`);
      setReceipt(p);
      setReceiptOpen(true);
    } catch (e) {
      toastError(e);
    } finally {
      setQuickBusy(null);
    }
  };

  const optimize = async () => {
    setOptimizing(true);
    const pos = (await currentPosition(3000)) ?? route?.zoneCenter ?? { lat: 4.53, lng: -75.68 };
    const pendingSorted = optimizeOrder(pending, pos);
    setCustomOrder([...visited.map((i) => i.loan.id), ...pendingSorted.map((i) => i.loan.id)]);
    setOptimizing(false);
    toast("Ruta ordenada por cercanía", "info");
  };

  if (!route) {
    return <EmptyState title="No tienes rutas asignadas" description="Pide al administrador que te asigne una ruta de cobro." />;
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{dayLong(today)}</p>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Cobro del día</h1>
        </div>
        {routes.length > 1 && (
          <Segmented
            value={routeId!}
            onChange={(v) => {
              setCustomOrder(null);
              router.replace(`/collect?route=${v}`);
            }}
            options={routes.map((r) => ({ value: r.id, label: r.name.replace("Ruta ", "") }))}
          />
        )}
      </div>

      {noCollection && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-brass/30 bg-brass-soft p-4 text-sm">
          <CalendarOff className="mt-0.5 size-5 shrink-0 text-brass" />
          <p>
            <span className="font-semibold">Hoy es {holiday ? `festivo (${holiday.name})` : isSunday(today) ? "domingo" : "día sin cobro"}.</span> No hay cuotas programadas, pero puedes recibir pagos de clientes atrasados.
          </p>
        </div>
      )}

      <Card className="mb-4 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-muted">
              {route.name}, {idx.userById.get(route.collectorId ?? "")?.name ?? "sin cobrador"}
            </p>
            <Fit className="amount mt-1 text-3xl font-bold">
              <CountUp value={collected} />
            </Fit>
            <p className="amount text-sm font-semibold text-faint">de {money(expected)}</p>
          </div>
          <div className="text-right">
            <p className="amount text-2xl font-bold">
              {visited.length}
              <span className="text-faint">/{list.length}</span>
            </p>
            <p className="text-xs text-muted">visitados</p>
          </div>
        </div>
        <RouteRibbon className="mt-4" stops={stops} labels={ordered.map((i) => fullName(i.client))} />
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-jade" /> Pagó</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-brass" /> Abonó</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-coral" /> No pagó</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-line" /> Pendiente</span>
        </div>
      </Card>

      <div className="sticky top-14 z-10 -mx-4 mb-3 flex flex-wrap items-center gap-2 bg-bg/90 px-4 py-2 backdrop-blur-md lg:-mx-8 lg:px-8">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "pending", label: `Pendientes ${pending.length}` },
            { value: "visited", label: `Visitados ${visited.length}` },
            { value: "all", label: "Todos" },
          ]}
        />
        <Button variant="outline" size="md" icon={<Navigation className="size-4" />} loading={optimizing} onClick={optimize} aria-label="Ordenar por cercanía" className="sm:order-last">
          <span className="hidden sm:inline">Ordenar por cercanía</span>
        </Button>
        <div className="relative w-full sm:w-auto sm:min-w-40 sm:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <Input className="h-10 pl-9 text-sm" placeholder="Buscar cliente o barrio" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {customOrder && user?.role !== "collector" && (
          <Button
            variant="ghost"
            size="md"
            icon={<Save className="size-4" />}
            onClick={async () => {
              await routeService.reorder(route.id, ordered.map((i) => i.client.id));
              setCustomOrder(null);
              toast("Orden de la ruta guardado");
            }}
          >
            Guardar orden
          </Button>
        )}
        {customOrder && (
          <Button variant="ghost" size="md" icon={<X className="size-4" />} onClick={() => setCustomOrder(null)}>
            Quitar orden
          </Button>
        )}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<Check className="size-6" />}
          title={filter === "pending" && list.length > 0 ? "Ruta completa" : "Nada por aquí"}
          description={filter === "pending" && list.length > 0 ? "Visitaste a todos los clientes programados para hoy." : "No hay clientes que coincidan con este filtro."}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <AnimatePresence mode="popLayout">
            {shown.map((item, i) => (
              <motion.div
                key={item.loan.id}
                layout
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 8) * 0.035, duration: 0.4, ease: [0.16, 1, 0.3, 1] } }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
              >
                <CollectionCard
                  item={item}
                  position={ordered.indexOf(item) + 1}
                  busy={quickBusy === item.loan.id}
                  onQuickPay={() => quickPay(item)}
                  onPay={() => {
                    setPayLoan(item.loan);
                    setPayOpen(true);
                  }}
                  onMiss={() => {
                    setVisitLoan(item.loan);
                    setVisitOpen(true);
                  }}
                  onReceipt={(p) => {
                    setReceipt(p);
                    setReceiptOpen(true);
                  }}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <PaymentSheet
        loan={payLoan}
        open={payOpen}
        onClose={() => setPayOpen(false)}
        onDone={(p) => {
          setReceipt(p);
          setReceiptOpen(true);
        }}
      />
      <VisitSheet loan={visitLoan} open={visitOpen} onClose={() => setVisitOpen(false)} />
      <ReceiptSheet payment={receipt} open={receiptOpen} onClose={() => setReceiptOpen(false)} />
    </div>
  );
}

function CollectionCard({
  item,
  position,
  busy,
  onQuickPay,
  onPay,
  onMiss,
  onReceipt,
}: {
  item: CollectionItem;
  position: number;
  busy: boolean;
  onQuickPay: () => void;
  onPay: () => void;
  onMiss: () => void;
  onReceipt: (p: Payment) => void;
}) {
  const { client, loan, state, status } = item;
  const health = HEALTH_META[state.health];
  const mapsUrl = client.location
    ? `https://www.google.com/maps/dir/?api=1&destination=${client.location.lat},${client.location.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(joinParts(client.address, client.neighborhood, client.city))}`;
  const quickAmount = Math.min(loan.installmentAmount, state.balance);
  const visitedTone = status === "paid" ? "border-jade/40" : status === "partial" ? "border-brass/40" : status === "missed" ? "border-coral/40" : "";

  return (
    <Card className={cn("overflow-hidden", visitedTone)}>
      <div className="flex items-start gap-3 p-4">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold",
            status === "paid" ? "bg-lime text-on-lime" : status === "partial" ? "bg-brass text-white" : status === "missed" ? "bg-coral-soft text-coral" : "bg-surface-2 text-muted",
          )}
        >
          {status === "paid" ? <Check className="size-5" /> : position}
        </span>
        <div className="min-w-0 flex-1">
          <Link href={`/clients/${client.id}`} className="line-clamp-2 block font-semibold leading-snug break-words hover:underline">
            {fullName(client)}
          </Link>
          {joinParts(client.neighborhood, client.address) && <p className="truncate text-sm text-muted">{joinParts(client.neighborhood, client.address)}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {state.health !== "current" && state.health !== "paid" && (
              <Badge tone={health.tone} dot>
                {state.overdueCount} {state.overdueCount === 1 ? "cuota atrasada" : "cuotas atrasadas"}
              </Badge>
            )}
            {item.score && item.score.score === "red" && <Badge tone="danger">Riesgoso</Badge>}
            {client.notes && <Badge tone="info">Nota</Badge>}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs text-muted">Cobrar</p>
          <p className="amount text-lg font-bold whitespace-nowrap">{money(Math.min(item.expectedToday, state.balance + item.paidToday) || quickAmount)}</p>
          <p className="text-xs whitespace-nowrap text-faint">Saldo {money(state.balance)}</p>
        </div>
      </div>

      {client.notes && status === "pending" && <p className="mx-4 -mt-1 mb-3 rounded-lg bg-sky-soft px-3 py-2 text-xs text-sky">{client.notes}</p>}

      {status === "pending" ? (
        <div className="grid grid-cols-[1.5fr_1fr_1fr] gap-2 border-t border-line p-3">
          <Button size="lg" className="px-2" loading={busy} onClick={onQuickPay} icon={<Check className="size-5" />} aria-label={`Pagó la cuota de ${money(quickAmount)}`}>
            <span className="sm:hidden">{money(quickAmount)}</span>
            <span className="hidden sm:inline">Pagó {money(quickAmount)}</span>
          </Button>
          <Button variant="secondary" size="lg" className="px-2" onClick={onPay}>
            Abono
          </Button>
          <Button variant="secondary" size="lg" className="px-2 text-coral" onClick={onMiss}>
            No pagó
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-sm">
          {item.paymentsToday.length > 0 ? (
            item.paymentsToday.map((p) => (
              <button key={p.id} onClick={() => onReceipt(p)} className="font-semibold text-jade hover:underline">
                Recibo #{p.receiptNo}: {money(p.amount)} a las {time(p.paidAt)}
              </button>
            ))
          ) : (
            <span className="text-coral">
              {item.visitToday ? VISIT_RESULT_LABEL[item.visitToday.result] : "Sin pago"}
              {item.visitToday?.note ? `: ${item.visitToday.note}` : ""}
            </span>
          )}
          <span className="flex-1" />
          {status !== "paid" && state.balance > 0 && (
            <Button variant="ghost" size="sm" onClick={onPay}>
              Registrar pago
            </Button>
          )}
        </div>
      )}

      <div className="flex border-t border-line text-sm">
        {client.phone.trim() && (
          <>
            <a href={`tel:${client.phone.replace(/\s/g, "")}`} className="flex flex-1 items-center justify-center gap-1.5 py-2.5 text-muted hover:text-text">
              <Phone className="size-4" /> Llamar
            </a>
            <a href={`https://wa.me/${phoneForWhatsApp(client.phone)}`} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-1.5 border-x border-line py-2.5 text-muted hover:text-text">
              <WhatsAppIcon className="size-4" /> WhatsApp
            </a>
          </>
        )}
        <a href={mapsUrl} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-1.5 py-2.5 text-muted hover:text-text">
          <MapPinned className="size-4" /> Cómo llegar
        </a>
      </div>
    </Card>
  );
}

export default function CollectPage() {
  return (
    <Suspense>
      <CollectPageInner />
    </Suspense>
  );
}
