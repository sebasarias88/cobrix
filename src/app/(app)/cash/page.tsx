"use client";

import { CountUp, Fit } from "@/components/ui/motion";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Plus, CheckCircle2, AlertTriangle, Pencil } from "lucide-react";
import { useCurrentUser, useData, useVisibleRoutes } from "@/lib/hooks";
import { cashSummary } from "@/lib/domain/analytics";
import { dateKeyOf } from "@/lib/domain/calendar";
import { can } from "@/lib/domain/permissions";
import { cashService, EXPENSE_CATEGORY_LABEL } from "@/lib/services";
import { cn, day, dayLong, fullName, money, time } from "@/lib/format";
import { Badge, Button, Card, CardHeader, Field, Input, PageHeader, Segmented, Textarea } from "@/components/ui/primitives";
import { MoneyInput, QuickAmounts, Sheet, toast, toastError } from "@/components/ui/overlay";
import { ExpenseSheet } from "@/features/cash/ExpenseSheet";

function CashInner() {
  const { t, idx, today } = useData();
  const user = useCurrentUser();
  const routes = useVisibleRoutes();
  const params = useSearchParams();
  const router = useRouter();
  const routeId = routes.some((r) => r.id === params.get("route")) ? params.get("route")! : routes[0]?.id;
  const date = params.get("date") && params.get("date")! <= today ? params.get("date")! : today;
  const route = routes.find((r) => r.id === routeId);

  const [expenseOpen, setExpenseOpen] = useState(false);
  const [baseOpen, setBaseOpen] = useState(false);
  const [baseValue, setBaseValue] = useState(0);
  const [counted, setCounted] = useState(0);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const nav = (r: string, d: string) => router.replace(`/cash?route=${r}&date=${d}`);

  const summary = useMemo(() => (routeId ? cashSummary(t, date, routeId) : null), [t, date, routeId]);
  const closing = t.cashClosings.find((c) => c.date === date && c.routeId === routeId);
  const expenses = t.expenses.filter((e) => e.date === date && e.routeId === routeId);
  const payments = t.payments.filter((p) => !p.voided && p.kind !== "renewal" && p.routeId === routeId && dateKeyOf(p.paidAt) === date).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const disbursements = t.loans.filter((l) => l.status !== "cancelled" && l.routeId === routeId && l.startDate === date);
  const history = t.cashClosings.filter((c) => c.routeId === routeId).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);

  useEffect(() => {
    setCounted(0);
    setNotes("");
  }, [routeId, date]);

  if (!route || !summary) return null;
  const diff = counted - summary.expectedCash;

  const formula: [string, number, string][] = [
    ["Base entregada", summary.base, ""],
    ["Recaudo en efectivo", summary.collected, "+"],
    ["Préstamos entregados", summary.disbursed, "−"],
    ["Gastos de ruta", summary.expenses, "−"],
  ];

  return (
    <div>
      <PageHeader
        title="Caja y cuadre"
        subtitle={`${dayLong(date)}, ${route.name}`}
        actions={
          <>
            <Input type="date" className="h-10 w-auto text-sm" value={date} max={today} onChange={(e) => e.target.value && nav(route.id, e.target.value)} />
            {routes.length > 1 && (
              <Segmented size="sm" value={route.id} onChange={(v) => nav(v, date)} options={routes.map((r) => ({ value: r.id, label: r.name.replace("Ruta ", "") }))} />
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="stagger space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="space-y-2.5">
              {formula.map(([label, value, sign]) => (
                <div key={label} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted">
                    <span className="w-3 text-center font-bold text-faint">{sign}</span>
                    {label}
                    {label === "Base entregada" && can(user, "cash.manageBase") && !closing && (
                      <button className="text-jade" aria-label="Editar base" onClick={() => { setBaseValue(summary.base); setBaseOpen(true); }}>
                        <Pencil className="size-3.5" />
                      </button>
                    )}
                  </span>
                  <span className="amount font-semibold">{money(value)}</span>
                </div>
              ))}
              <div className="border-t border-line pt-3">
                <span className="text-sm font-semibold text-muted">Efectivo que debe entregar</span>
                <Fit className="amount mt-0.5 text-4xl font-bold">
                  <CountUp value={summary.expectedCash} />
                </Fit>
              </div>
              {summary.transfers > 0 && (
                <p className="text-xs text-muted">Además recibió {money(summary.transfers)} por transferencia (no entra al efectivo).</p>
              )}
            </div>
          </Card>

          {closing ? (
            <Card className={cn("p-4 sm:p-5", closing.difference < 0 ? "border-coral/40" : "border-jade/40")}>
              <div className="flex items-start gap-3">
                {closing.difference < 0 ? <AlertTriangle className="size-6 text-coral" /> : <CheckCircle2 className="size-6 text-jade" />}
                <div className="flex-1">
                  <p className="font-semibold">Caja cerrada a las {time(closing.closedAt)} por {idx.userById.get(closing.closedBy)?.name}</p>
                  <p className="mt-1 text-sm text-muted">
                    Contó {money(closing.counted)} de {money(closing.expected)} esperado.
                  </p>
                  <p className={cn("amount mt-2 text-2xl font-bold", closing.difference < 0 ? "text-coral" : closing.difference > 0 ? "text-sky" : "text-jade")}>
                    {closing.difference === 0 ? "Cuadre exacto" : closing.difference < 0 ? `Faltan ${money(-closing.difference)}` : `Sobran ${money(closing.difference)}`}
                  </p>
                  {closing.notes && <p className="mt-2 text-sm text-muted">{closing.notes}</p>}
                </div>
                <Lock className="size-4 text-faint" />
              </div>
            </Card>
          ) : (
            can(user, "cash.close") && (
              <Card className="p-4 sm:p-5">
                <h2 className="font-display font-semibold">Cerrar caja</h2>
                <p className="mb-4 text-sm text-muted">Cuenta el efectivo que entrega el cobrador. Después de cerrar no se puede modificar.</p>
                <Field label="Efectivo contado">
                  <MoneyInput value={counted} onChange={setCounted} large />
                  <QuickAmounts amounts={[{ label: `Exacto ${money(summary.expectedCash)}`, value: summary.expectedCash }]} onPick={setCounted} />
                </Field>
                {counted > 0 && (
                  <p className={cn("mt-3 rounded-xl p-3 text-sm font-semibold", diff === 0 ? "bg-jade-soft text-jade-strong" : diff < 0 ? "bg-coral-soft text-coral" : "bg-sky-soft text-sky")}>
                    {diff === 0 ? "Cuadre exacto" : diff < 0 ? `Faltante de ${money(-diff)}` : `Sobrante de ${money(diff)}`}
                  </p>
                )}
                <Field label="Observaciones" className="mt-4">
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej: el faltante se descuenta mañana" />
                </Field>
                <Button
                  size="lg"
                  className="mt-4 w-full"
                  disabled={!counted}
                  loading={busy}
                  icon={<Lock className="size-4" />}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await cashService.close(date, route.id, counted, notes);
                      toast("Caja cerrada");
                    } catch (e) {
                      toastError(e);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Cerrar caja
                </Button>
              </Card>
            )
          )}

          <Card>
            <CardHeader
              title="Gastos del día"
              subtitle={money(summary.expenses)}
              action={!closing && <Button size="sm" variant="outline" icon={<Plus className="size-4" />} onClick={() => setExpenseOpen(true)}>Gasto</Button>}
            />
            <div className="divide-y divide-line px-4 pb-2 sm:px-5">
              {expenses.length === 0 && <p className="py-5 text-center text-sm text-muted">Sin gastos registrados.</p>}
              {expenses.map((e) => (
                <div key={e.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span>
                    <span className="font-semibold">{e.concept}</span>
                    <span className="block text-xs text-muted">{EXPENSE_CATEGORY_LABEL[e.category]}, {time(e.createdAt)}</span>
                  </span>
                  <span className="amount font-semibold">{money(e.amount)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="stagger space-y-4">
          <Card>
            <CardHeader title="Movimientos" subtitle={`${payments.length} pagos, ${disbursements.length} préstamos`} />
            <div className="max-h-[420px] divide-y divide-line overflow-y-auto px-4 pb-2 sm:px-5">
              {disbursements.map((l) => {
                const c = idx.clientById.get(l.clientId);
                return (
                  <div key={l.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{c ? fullName(c) : ""}</span>
                      <span className="text-xs text-muted">Préstamo {l.code}{l.renewedFromId ? " (renovación)" : ""}</span>
                    </span>
                    <span className="amount font-semibold text-coral">−{money(l.disbursedAmount)}</span>
                  </div>
                );
              })}
              {payments.map((p) => {
                const c = idx.clientById.get(p.clientId);
                return (
                  <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{c ? fullName(c) : ""}</span>
                      <span className="text-xs text-muted">
                        #{p.receiptNo}, {time(p.paidAt)}
                        {p.method === "transfer" ? ", transferencia" : ""}
                      </span>
                    </span>
                    <span className={cn("amount font-semibold", p.method === "transfer" ? "text-sky" : "text-jade")}>+{money(p.amount)}</span>
                  </div>
                );
              })}
              {payments.length + disbursements.length === 0 && <p className="py-5 text-center text-sm text-muted">Sin movimientos este día.</p>}
            </div>
          </Card>

          {can(user, "dashboard.view") && (
            <Card>
              <CardHeader title="Últimos cuadres" />
              <div className="divide-y divide-line px-4 pb-2 sm:px-5">
                {history.map((c) => (
                  <button key={c.id} onClick={() => nav(route.id, c.date)} className="flex w-full items-center justify-between py-2.5 text-left text-sm">
                    <span>
                      <span className="font-semibold">{day(c.date, "EEE d MMM")}</span>
                      <span className="block text-xs text-muted">Entregó {money(c.counted)}</span>
                    </span>
                    {c.difference === 0 ? <Badge tone="success">Exacto</Badge> : <Badge tone={c.difference < 0 ? "danger" : "info"}>{c.difference < 0 ? "−" : "+"}{money(Math.abs(c.difference))}</Badge>}
                  </button>
                ))}
                {!history.length && <p className="py-5 text-center text-sm text-muted">Aún no hay cuadres.</p>}
              </div>
            </Card>
          )}
        </div>
      </div>

      <ExpenseSheet open={expenseOpen} onClose={() => setExpenseOpen(false)} routeId={route.id} date={date} />
      <Sheet
        open={baseOpen}
        onClose={() => setBaseOpen(false)}
        title="Base del día"
        description={`Dinero que se le entrega a ${idx.userById.get(route.collectorId ?? "")?.name ?? "el cobrador"} para prestar y dar vueltas.`}
        footer={
          <Button
            size="lg"
            className="w-full"
            onClick={async () => {
              await cashService.setBase(date, route.id, baseValue);
              setBaseOpen(false);
              toast("Base actualizada");
            }}
          >
            Guardar base
          </Button>
        }
      >
        <MoneyInput value={baseValue} onChange={setBaseValue} large />
        <QuickAmounts amounts={[200_000, 300_000, 500_000, 1_000_000].map((v) => ({ label: money(v), value: v }))} onPick={setBaseValue} />
      </Sheet>
    </div>
  );
}

export default function CashPage() {
  return (
    <Suspense>
      <CashInner />
    </Suspense>
  );
}
