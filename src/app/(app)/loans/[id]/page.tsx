"use client";

import { CountUp, Fit } from "@/components/ui/motion";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Ban, FileDown, HandCoins, RefreshCcw, Link2, Skull } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { useCurrentUser, useData, useSingleRoute } from "@/lib/hooks";
import { computeLoanState, FREQUENCY_LABEL, HEALTH_META, INTEREST_TYPE_META, LATE_FEE_LABEL, quoteLoan, type LoanTermsInput } from "@/lib/domain/loan-math";
import { can } from "@/lib/domain/permissions";
import { holidayOn } from "@/lib/domain/calendar";
import { loanService, paymentService } from "@/lib/services";
import type { Payment, PaymentMethod } from "@/lib/domain/types";
import { cn, day, fullName, money, pct, plural } from "@/lib/format";
import { Badge, Button, Card, CardHeader, EmptyState, KeyValue, Progress, Segmented } from "@/components/ui/primitives";
import { MoneyInput, ReasonDialog, Sheet, toast, toastError } from "@/components/ui/overlay";
import { BackLink } from "@/components/ui/BackLink";
import { PaymentList } from "@/features/loans/LoanBits";
import { LoanTermsEditor, QuotePanel } from "@/features/loans/LoanTermsEditor";
import { PaymentSheet, ReceiptSheet } from "@/features/collect/PaymentSheets";
import { CollateralCard } from "@/features/files/CollateralCard";

function LoanDetailInner() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { idx, today } = useData();
  const single = useSingleRoute();
  const org = useDb((s) => s.organization);
  const user = useCurrentUser();
  const [tab, setTab] = useState<"plan" | "payments">("plan");
  const [payOpen, setPayOpen] = useState(false);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [writeOffOpen, setWriteOffOpen] = useState(false);
  const [feeOpen, setFeeOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const loan = idx.loanById.get(id);
  const state = loan ? idx.loanStates.get(loan.id) : undefined;
  const client = loan ? idx.clientById.get(loan.clientId) : undefined;
  const payments = useMemo(() => (loan ? idx.paymentsByLoan.get(loan.id) ?? [] : []), [idx, loan]);

  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    if (params.get("renew") === "1" && loan?.status === "active") setRenewOpen(true);
  }, [params, loan?.status]);

  const rows = useMemo(() => {
    if (!loan || !state) return [];
    let remaining = state.paid;
    return loan.schedule.map((s) => {
      const covered = Math.min(s.amount, remaining);
      remaining -= covered;
      const status = covered >= s.amount ? "paid" : covered > 0 ? "partial" : s.dueDate < today ? "overdue" : s.dueDate === today ? "today" : "upcoming";
      return { ...s, covered, status };
    });
  }, [loan, state, today]);

  // Long plans (24 daily installments) show only what is still to be paid; the rest is one tap away.
  const paidRows = rows.filter((r) => r.status === "paid").length;
  const pendingRows = rows.filter((r) => r.status !== "paid");
  const visibleRows = showAll || rows.length <= 8 ? rows : pendingRows.slice(0, 6);

  if (!loan || !state || !client) return <EmptyState title="Préstamo no encontrado" action={<Link href="/loans"><Button>Ver préstamos</Button></Link>} />;

  const meta = HEALTH_META[state.health];
  const route = idx.routeById.get(loan.routeId);
  const quote = quoteLoan({ ...loan });
  const parent = loan.renewedFromId ? idx.loanById.get(loan.renewedFromId) : undefined;
  const child = loan.renewedToId ? idx.loanById.get(loan.renewedToId) : undefined;

  return (
    <div>
      <BackLink href={`/clients/${client.id}`} label={fullName(client)} />
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold sm:text-3xl">Préstamo {loan.code}</h1>
            <Badge tone={meta.tone} dot>{meta.label}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">
            <Link href={`/clients/${client.id}`} className="font-semibold text-text hover:underline">{fullName(client)}</Link>{!single && route ? `, ${route.name}` : ""}, prestado el {day(loan.startDate)}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {loan.status === "active" && can(user, "payments.create") && (
            <Button className="flex-1 sm:flex-none" icon={<HandCoins className="size-4" />} onClick={() => setPayOpen(true)}>Registrar pago</Button>
          )}
          {loan.status === "active" && can(user, "loans.create") && (
            <Button variant="secondary" className="flex-1 sm:flex-none" icon={<RefreshCcw className="size-4" />} disabled={client.blocked} onClick={() => setRenewOpen(true)}>Renovar</Button>
          )}
          <Button
            variant="secondary"
            loading={pdfBusy}
            icon={<FileDown className="size-4" />}
            onClick={async () => {
              setPdfBusy(true);
              try {
                const { downloadLoanPlanPdf } = await import("@/lib/export/pdf");
                await downloadLoanPlanPdf({ org, client, loan, state, payments });
              } catch (e) {
                toastError(e);
              } finally {
                setPdfBusy(false);
              }
            }}
          >
            PDF
          </Button>
          {loan.status === "active" && can(user, "loans.cancel") && !payments.some((p) => !p.voided && p.kind !== "opening") && (
            <Button variant="ghost" className="text-coral" icon={<Ban className="size-4" />} onClick={() => setCancelOpen(true)}>Anular</Button>
          )}
          {loan.status === "active" && can(user, "loans.cancel") && state.daysLate > 30 && (
            <Button variant="ghost" className="text-coral" icon={<Skull className="size-4" />} onClick={() => setWriteOffOpen(true)}>Dar por perdido</Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">Saldo pendiente</p>
                <Fit className="amount text-4xl font-bold">
                  <CountUp value={state.balance} />
                </Fit>
              </div>
              <div className="min-w-0 shrink-0 text-right">
                <p className="text-sm text-muted">Pagado</p>
                <p className="amount text-xl font-bold whitespace-nowrap text-jade sm:text-2xl">{money(state.paid)}</p>
              </div>
            </div>
            <Progress className="mt-4 h-2.5" value={state.progress} tone={state.health === "default" ? "danger" : state.health === "late" ? "warning" : "success"} />
            <div className="mt-2 flex justify-between text-xs text-muted">
              <span>{pct(state.progress * 100, 0)} pagado</span>
              <span>{state.installmentsCovered} de {loan.installmentsCount} cuotas</span>
            </div>
            {state.overdueCount > 0 && loan.status === "active" && (
              <div className={cn("mt-4 rounded-xl p-3 text-sm", state.health === "default" ? "bg-coral-soft text-coral" : "bg-brass-soft text-brass")}>
                Debe <b>{money(state.arrears)}</b> en {state.overdueCount} {state.overdueCount === 1 ? "cuota vencida" : "cuotas vencidas"}, {plural(state.daysLate, "día", "días")} de atraso.
              </div>
            )}
            {state.lateFeeDue > 0 && loan.status === "active" && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-coral/30 p-3 text-sm">
                <span>
                  Recargo por mora pendiente: <b className="amount">{money(state.lateFeeDue)}</b>
                  <span className="block text-xs text-muted">No se descuenta del saldo; es ganancia aparte.</span>
                </span>
                {can(user, "payments.create") && (
                  <Button size="sm" variant="outline" onClick={() => setFeeOpen(true)}>Cobrar recargo</Button>
                )}
              </div>
            )}
          </Card>

          <Segmented value={tab} onChange={setTab} options={[{ value: "plan", label: "Plan de pagos" }, { value: "payments", label: `Pagos ${payments.length}` }]} />

          {tab === "plan" ? (
            <Card className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-faint">
                    <th className="px-4 py-2.5 font-semibold">#</th>
                    <th className="py-2.5 font-semibold">Fecha</th>
                    <th className="py-2.5 text-right font-semibold">Valor</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {!showAll && rows.length > 8 && paidRows > 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-2.5 text-sm text-muted">
                        <span className="font-semibold text-jade">{plural(paidRows, "cuota pagada", "cuotas pagadas")}</span> de {loan.installmentsCount}
                      </td>
                    </tr>
                  )}
                  {visibleRows.map((r) => {
                    const h = holidayOn(r.dueDate);
                    return (
                      <tr key={r.number} className={cn(r.status === "today" && "bg-jade-soft/40")}>
                        <td className="px-4 py-2.5 text-muted">{r.number}</td>
                        <td className="py-2.5">
                          {day(r.dueDate, "EEE d MMM")}
                          {h && <span className="ml-1 text-xs text-brass">festivo</span>}
                        </td>
                        <td className="amount py-2.5 text-right font-semibold">{money(r.amount)}</td>
                        <td className="px-4 py-2.5 text-right">
                          {r.status === "paid" && <Badge tone="success">Pagada</Badge>}
                          {r.status === "partial" && <Badge tone="warning">Abono {money(r.covered)}</Badge>}
                          {r.status === "overdue" && <Badge tone="danger">Vencida</Badge>}
                          {r.status === "today" && <Badge tone="info">Hoy</Badge>}
                          {r.status === "upcoming" && <span className="text-xs text-faint">Pendiente</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {visibleRows.length < rows.length || showAll ? (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="w-full border-t border-line py-3 text-sm font-semibold text-jade">
                  {showAll ? "Ver menos" : `Ver las ${loan.installmentsCount} cuotas`}
                </button>
              ) : null}
            </Card>
          ) : (
            <Card className="px-4 sm:px-5">
              <PaymentList payments={payments} />
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Condiciones" />
            <div className="divide-y divide-line px-4 pb-2 sm:px-5">
              <KeyValue label="Prestado" value={money(loan.principal)} />
              {loan.disbursedAmount !== loan.principal && <KeyValue label="Entregado en efectivo" value={money(loan.disbursedAmount)} />}
              <KeyValue label="Tipo de interés" value={INTEREST_TYPE_META[loan.interestType ?? "flat"].label} />
              <KeyValue label="Interés" value={`${loan.interestRate}%${loan.interestType && loan.interestType !== "flat" ? " por periodo" : ""} (${money(loan.totalAmount - loan.principal)})`} />
              <KeyValue label="Total a pagar" value={money(loan.totalAmount)} />
              <KeyValue label="Cuota" value={`${money(loan.installmentAmount)} ${FREQUENCY_LABEL[loan.frequency].toLowerCase()}`} />
              <KeyValue label="Última cuota" value={day(loan.schedule.at(-1)?.dueDate ?? loan.startDate)} />
              <KeyValue
                label="No cobra"
                value={[loan.skipSaturdays && "sábados", loan.skipSundays && "domingos", loan.skipHolidays && "festivos"].filter(Boolean).join(", ") || "Cobra todos los días"}
              />
              <KeyValue
                label="Recargo por mora"
                value={
                  !loan.lateFeeMode || loan.lateFeeMode === "none"
                    ? "Sin recargo"
                    : `${loan.lateFeeMode === "fixed_per_day" ? money(loan.lateFeeValue) : `${loan.lateFeeValue}%`} por día${loan.graceDays ? `, ${loan.graceDays} días de gracia` : ""}`
                }
              />
              {org.showUsuryCheck && <KeyValue label="Tasa efectiva" value={`${pct(quote.effectiveMonthlyRate)} mes`} />}
              <KeyValue label="Creado por" value={idx.userById.get(loan.createdBy)?.name ?? ""} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Rentabilidad" />
            <div className="divide-y divide-line px-4 pb-2 sm:px-5">
              <KeyValue label="Capital recuperado" value={money(state.capitalRecovered)} />
              <KeyValue label="Interés ganado" value={<span className="text-jade">{money(state.interestEarned)}</span>} />
              <KeyValue label="Capital en la calle" value={money(state.principalOutstanding)} />
            </div>
          </Card>
          {(parent || child) && (
            <Card className="space-y-2 p-4 sm:p-5">
              {parent && (
                <Link href={`/loans/${parent.id}`} className="flex items-center gap-2 text-sm font-semibold text-jade">
                  <Link2 className="size-4" /> Renovación de {parent.code}
                </Link>
              )}
              {child && (
                <Link href={`/loans/${child.id}`} className="flex items-center gap-2 text-sm font-semibold text-jade">
                  <Link2 className="size-4" /> Renovado en {child.code}
                </Link>
              )}
            </Card>
          )}
          <CollateralCard clientId={client.id} loanId={loan.id} canEdit={can(user, "payments.create")} loanPaid={loan.status === "paid"} />
          {loan.notes && <Card className="p-4 text-sm whitespace-pre-line text-muted">{loan.notes}</Card>}
        </div>
      </div>

      <PaymentSheet loan={loan} open={payOpen} onClose={() => setPayOpen(false)} onDone={(p) => { setReceipt(p); setReceiptOpen(true); }} />
      <ReceiptSheet payment={receipt} open={receiptOpen} onClose={() => setReceiptOpen(false)} />
      <RenewSheet
        open={renewOpen}
        onClose={() => {
          setRenewOpen(false);
          if (params.get("renew")) router.replace(`/loans/${loan.id}`);
        }}
        loanId={loan.id}
      />
      <LateFeeSheet open={feeOpen} onClose={() => setFeeOpen(false)} loanId={loan.id} due={state.lateFeeDue} />
      <ReasonDialog
        open={writeOffOpen}
        onClose={() => setWriteOffOpen(false)}
        title={`Dar por perdido ${loan.code}`}
        description="Sale de la cartera activa y el capital pendiente se cuenta como pérdida en los reportes. Los pagos anteriores se conservan."
        confirmLabel="Dar por perdido"
        presets={["El cliente desapareció", "No tiene cómo pagar", "Acuerdo de cierre"]}
        onConfirm={async (reason) => {
          await loanService.writeOff(loan.id, reason);
          toast("Préstamo dado por perdido", "info");
        }}
      />
      <ReasonDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Anular ${loan.code}`}
        description="Úsalo si el préstamo se registró por error y no se entregó el dinero."
        confirmLabel="Anular préstamo"
        presets={["Registrado por error", "El cliente no recibió el dinero"]}
        onConfirm={async (reason) => {
          await loanService.cancel(loan.id, reason);
          toast("Préstamo anulado", "info");
        }}
      />
    </div>
  );
}

function LateFeeSheet({ open, onClose, loanId, due }: { open: boolean; onClose: () => void; loanId: string; due: number }) {
  const [amount, setAmount] = useState(due);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setAmount(due);
  }, [open, due]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Cobrar recargo por mora"
      description={`Pendiente: ${money(due)}`}
      footer={
        <Button
          size="xl"
          className="w-full"
          loading={busy}
          disabled={amount <= 0 || amount > due}
          onClick={async () => {
            setBusy(true);
            try {
              await paymentService.registerLateFee({ loanId, amount, method });
              toast("Recargo cobrado");
              onClose();
            } catch (e) {
              toastError(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          Cobrar {money(amount)}
        </Button>
      }
    >
      <div className="space-y-4">
        <MoneyInput value={amount} onChange={setAmount} />
        <Segmented className="w-full" value={method} onChange={setMethod} options={[{ value: "cash", label: "Efectivo" }, { value: "transfer", label: "Transferencia" }]} />
        <p className="text-xs text-muted">Puedes cobrar menos si llegaron a un acuerdo con el cliente.</p>
      </div>
    </Sheet>
  );
}

function RenewSheet({ open, onClose, loanId }: { open: boolean; onClose: () => void; loanId: string }) {
  const { idx, today } = useData();
  const router = useRouter();
  const loan = idx.loanById.get(loanId)!;
  const payments = idx.paymentsByLoan.get(loanId) ?? [];
  const current = computeLoanState(loan, payments, today);
  const balance = current.balance;
  // Lenders usually renew for the same amount: the client keeps what is left of the old loan inside the
  // new one and receives the difference in cash. If they owe more than that, start just above the debt.
  const suggested = balance > loan.principal ? Math.ceil(balance / 50_000) * 50_000 : loan.principal;
  const [terms, setTerms] = useState<LoanTermsInput>(() => ({
    principal: Math.max(suggested, balance),
    interestType: loan.interestType ?? "flat",
    interestRate: loan.interestRate,
    frequency: loan.frequency,
    installmentsCount: loan.installmentsCount,
    startDate: today,
    skipSundays: loan.skipSundays,
    skipSaturdays: loan.skipSaturdays ?? false,
    skipHolidays: loan.skipHolidays,
    lateFeeMode: loan.lateFeeMode ?? "none",
    lateFeeValue: loan.lateFeeValue ?? 0,
    graceDays: loan.graceDays ?? 0,
  }));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setTerms((t) => ({ ...t, principal: Math.max(suggested, balance), startDate: today }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const quote = useMemo(() => quoteLoan(terms), [terms]);
  const cash = terms.principal - balance;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="lg"
      title={`Renovar ${loan.code}`}
      description="Lo que le falta pagar se descuenta del nuevo préstamo; le entregas solo la diferencia y el préstamo actual queda cerrado."
      footer={
        <Button
          size="xl"
          className="w-full"
          loading={busy}
          disabled={terms.principal < balance}
          onClick={async () => {
            setBusy(true);
            try {
              const n = await loanService.renew(loan.id, terms);
              toast(`Renovado como ${n.code}`);
              onClose();
              router.push(`/loans/${n.id}`);
            } catch (e) {
              toastError(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          Renovar y entregar {money(Math.max(0, cash))}
        </Button>
      }
    >
      <dl className="mb-4 divide-y divide-line rounded-2xl border border-line text-sm">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <dt className="text-muted">Préstamo actual</dt>
          <dd className="amount text-right">
            {money(loan.principal)} <span className="text-muted">→ {money(loan.totalAmount)}</span>
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <dt className="text-muted">
            Ya pagó <span className="text-faint">({plural(current.installmentsCovered, "cuota", "cuotas")} de {loan.installmentsCount})</span>
          </dt>
          <dd className="amount text-right">{money(current.paid)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <dt className="text-muted">Le falta (se descuenta)</dt>
          <dd className="amount text-right font-semibold text-coral">− {money(balance)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <dt className="text-muted">Nuevo préstamo</dt>
          <dd className="amount text-right font-semibold">{money(terms.principal)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-b-2xl bg-jade-soft px-4 py-3">
          <dt className="font-semibold text-jade-strong">Efectivo a entregar</dt>
          <dd className="amount text-right text-lg font-bold text-jade-strong">{money(Math.max(0, cash))}</dd>
        </div>
      </dl>
      {terms.principal < balance && (
        <p className="-mt-2 mb-4 text-sm text-coral">El nuevo préstamo debe ser de al menos {money(balance)}, que es lo que le falta pagar.</p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <LoanTermsEditor terms={terms} onChange={setTerms} minPrincipal={balance} />
        <QuotePanel quote={quote} principal={terms.principal} frequency={terms.frequency} />
      </div>
    </Sheet>
  );
}

export default function LoanDetailPage() {
  return (
    <Suspense>
      <LoanDetailInner />
    </Suspense>
  );
}
