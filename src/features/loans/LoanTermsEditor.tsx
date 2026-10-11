"use client";

import { useMemo } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { FREQUENCY_LABEL, FREQUENCY_UNIT, quoteLoan, type LoanQuote, type LoanTermsInput } from "@/lib/domain/loan-math";
import { holidayOn } from "@/lib/domain/calendar";
import type { LoanFrequency } from "@/lib/domain/types";
import { cn, day, money, pct } from "@/lib/format";
import { Card, Field, Input, Segmented, Switch } from "@/components/ui/primitives";
import { MoneyInput, QuickAmounts } from "@/components/ui/overlay";

export const PRESETS: { label: string; frequency: LoanFrequency; installmentsCount: number; interestRate: number }[] = [
  { label: "Diario, 24 cuotas, 20%", frequency: "daily", installmentsCount: 24, interestRate: 20 },
  { label: "Diario, 30 cuotas, 20%", frequency: "daily", installmentsCount: 30, interestRate: 20 },
  { label: "Semanal, 8 cuotas, 20%", frequency: "weekly", installmentsCount: 8, interestRate: 20 },
  { label: "Quincenal, 4 cuotas, 20%", frequency: "biweekly", installmentsCount: 4, interestRate: 20 },
  { label: "Mensual, 3 cuotas, 30%", frequency: "monthly", installmentsCount: 3, interestRate: 30 },
];

export function useQuote(terms: LoanTermsInput): LoanQuote {
  return useMemo(() => quoteLoan(terms), [terms]);
}

export function LoanTermsEditor({ terms, onChange, minPrincipal = 0 }: { terms: LoanTermsInput; onChange: (t: LoanTermsInput) => void; minPrincipal?: number }) {
  const set = <K extends keyof LoanTermsInput>(k: K, v: LoanTermsInput[K]) => onChange({ ...terms, [k]: v });
  return (
    <div className="space-y-4">
      <Field label="Monto a prestar" error={minPrincipal > 0 && terms.principal < minPrincipal ? `Debe cubrir el saldo pendiente de ${money(minPrincipal)}` : null}>
        <MoneyInput value={terms.principal} onChange={(v) => set("principal", v)} large />
        <QuickAmounts amounts={[200_000, 300_000, 500_000, 1_000_000, 2_000_000].map((v) => ({ label: v >= 1_000_000 ? `$${v / 1_000_000} M` : `$${v / 1000} mil`, value: v }))} onPick={(v) => set("principal", v)} />
      </Field>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-muted">Planes frecuentes</span>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {PRESETS.map((p) => {
            const active = p.frequency === terms.frequency && p.installmentsCount === terms.installmentsCount && p.interestRate === terms.interestRate;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => onChange({ ...terms, frequency: p.frequency, installmentsCount: p.installmentsCount, interestRate: p.interestRate })}
                className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold", active ? "border-jade bg-jade-soft text-jade-strong" : "border-line text-muted hover:text-text")}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>
      <Field label="Frecuencia de pago">
        <Segmented
          className="w-full"
          value={terms.frequency}
          onChange={(v) => set("frequency", v)}
          options={(Object.keys(FREQUENCY_LABEL) as LoanFrequency[]).map((f) => ({ value: f, label: FREQUENCY_LABEL[f] }))}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Interés total (%)">
          <Input inputMode="decimal" type="number" min={0} max={200} step={1} value={terms.interestRate} onChange={(e) => set("interestRate", Math.max(0, Number(e.target.value)))} />
        </Field>
        <Field label={`Número de cuotas (${FREQUENCY_UNIT[terms.frequency][1]})`}>
          <Input inputMode="numeric" type="number" min={1} max={365} value={terms.installmentsCount} onChange={(e) => set("installmentsCount", Math.max(1, Math.min(365, Math.round(Number(e.target.value)))))} />
        </Field>
      </div>
      <Field label="Fecha de desembolso">
        <Input type="date" value={terms.startDate} onChange={(e) => e.target.value && set("startDate", e.target.value)} />
      </Field>
      <div className="divide-y divide-line rounded-xl border border-line px-3">
        <Switch checked={terms.skipSundays} onChange={(v) => set("skipSundays", v)} label="No cobrar domingos" description="Las cuotas que caen en domingo pasan al lunes" />
        <Switch checked={terms.skipHolidays} onChange={(v) => set("skipHolidays", v)} label="No cobrar festivos" description="Festivos de Colombia calculados automáticamente" />
      </div>
    </div>
  );
}

export function QuotePanel({ quote, principal, frequency, showSchedule = true, className }: { quote: LoanQuote; principal: number; frequency: LoanFrequency; showSchedule?: boolean; className?: string }) {
  const org = useDb((s) => s.organization);
  const overUsury = org.showUsuryCheck && quote.effectiveAnnualRate > org.usuryRateEA;
  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="p-4 sm:p-5">
        <p className="text-sm text-muted">Cuota {FREQUENCY_LABEL[frequency].toLowerCase()}</p>
        <p className="amount text-4xl font-bold">{money(quote.installmentAmount)}</p>
        <p className="mt-1 text-sm text-muted">
          {quote.schedule.length} cuotas, la última el {day(quote.lastDueDate)} ({quote.termDays} días)
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-surface-2 p-2.5">
            <p className="text-xs text-muted">Prestado</p>
            <p className="amount font-bold">{money(principal)}</p>
          </div>
          <div className="rounded-xl bg-surface-2 p-2.5">
            <p className="text-xs text-muted">Total a pagar</p>
            <p className="amount font-bold">{money(quote.totalAmount)}</p>
          </div>
          <div className="rounded-xl bg-jade-soft p-2.5">
            <p className="text-xs text-jade-strong">Ganancia</p>
            <p className="amount font-bold text-jade-strong">{money(quote.interestAmount)}</p>
          </div>
        </div>
        {org.showUsuryCheck && principal > 0 && (
          <div className={cn("mt-3 flex items-start gap-2 rounded-xl p-3 text-xs", overUsury ? "bg-coral-soft text-coral" : "bg-jade-soft text-jade-strong")}>
            {overUsury ? <AlertTriangle className="mt-0.5 size-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}
            <span>
              Tasa efectiva equivalente: <b>{pct(quote.effectiveMonthlyRate)} mensual, {quote.effectiveAnnualRate > 1000 ? "más de 1.000%" : pct(quote.effectiveAnnualRate, 0)} anual</b>.{" "}
              {overUsury
                ? `Supera la tasa de usura configurada (${pct(org.usuryRateEA)} E.A.).`
                : `Dentro de la tasa de usura configurada (${pct(org.usuryRateEA)} E.A.).`}
            </span>
          </div>
        )}
      </div>
      {showSchedule && quote.schedule.length > 0 && (
        <details className="group border-t border-line">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-jade sm:px-5">
            Ver plan de pagos <span className="text-muted group-open:hidden">({quote.schedule.length} cuotas)</span>
          </summary>
          <div className="max-h-72 overflow-y-auto px-4 pb-3 sm:px-5">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {quote.schedule.map((s) => {
                  const h = holidayOn(s.dueDate);
                  return (
                    <tr key={s.number}>
                      <td className="py-1.5 text-muted">{s.number}</td>
                      <td className="py-1.5">
                        {day(s.dueDate, "EEE d MMM yyyy")}
                        {h && <span className="ml-1 text-xs text-brass">({h.name})</span>}
                      </td>
                      <td className="amount py-1.5 text-right font-semibold">{money(s.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </Card>
  );
}
