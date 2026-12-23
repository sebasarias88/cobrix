"use client";

import { CountUp, Fit } from "@/components/ui/motion";
import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ArrowDownLeft, ArrowUpRight, Plus } from "lucide-react";
import { useCurrentUser, useData } from "@/lib/hooks";
import { useDb } from "@/lib/store/db";
import { computeLoanState, splitPayment } from "@/lib/domain/loan-math";
import { capitalService } from "@/lib/services";
import { day, money } from "@/lib/format";
import { Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Segmented } from "@/components/ui/primitives";
import { MoneyInput, Sheet, toast, toastError } from "@/components/ui/overlay";

/** The owner's money: what he put in, what he took out, what is on the street, profit and losses. */
export default function CapitalPage() {
  const user = useCurrentUser();
  const { t, idx, today } = useData();
  const movements = useDb((s) => s.capitalMovements);
  const [open, setOpen] = useState(false);

  const numbers = useMemo(() => {
    const injected = movements.filter((m) => m.kind === "injection").reduce((s, m) => s + m.amount, 0);
    const withdrawn = movements.filter((m) => m.kind === "withdrawal").reduce((s, m) => s + m.amount, 0);
    let profit = 0;
    for (const p of t.payments) {
      if (p.voided || p.kind === "renewal") continue;
      const loan = idx.loanById.get(p.loanId);
      if (loan) profit += splitPayment(loan, p.amount, p.kind).interest;
    }
    let onStreet = 0;
    let losses = 0;
    for (const loan of t.loans) {
      if (loan.status === "active") onStreet += idx.loanStates.get(loan.id)?.principalOutstanding ?? 0;
      if (loan.status === "written_off") {
        losses += computeLoanState(loan, idx.paymentsByLoan.get(loan.id) ?? [], today).principalOutstanding;
      }
    }
    const expenses = t.expenses.reduce((s, e) => s + e.amount, 0);
    const own = injected - withdrawn;
    const cash = own + profit - losses - expenses - onStreet;
    return { injected, withdrawn, own, profit, onStreet, losses, expenses, cash };
  }, [movements, t, idx, today]);

  if (!user || user.role === "collector") return <EmptyState title="Solo el dueño o un administrador ve el capital" />;

  const rows = [...movements].sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Capital y ganancias"
        subtitle="Tu dinero en el negocio: lo que metiste, lo que está prestado y lo que has ganado."
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>Movimiento</Button>}
      />

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Capital propio" value={numbers.own} hint={`Metido ${money(numbers.injected)} · sacado ${money(numbers.withdrawn)}`} />
        <Stat label="En la calle" value={numbers.onStreet} hint="Capital prestado sin recuperar" />
        <Stat label="Ganancia acumulada" value={numbers.profit} hint="Intereses y recargos cobrados" tone="text-jade" />
        <Stat label="Pérdidas" value={numbers.losses} hint="Préstamos dados por perdidos" tone={numbers.losses ? "text-coral" : undefined} />
      </div>

      <Card className="p-4 sm:p-5">
        <p className="text-sm text-muted">Efectivo que debería tener (sin prestar)</p>
        <Fit className="amount mt-1 text-3xl font-bold">
          <CountUp value={numbers.cash} />
        </Fit>
        <p className="mt-1 text-xs text-faint">Capital propio + ganancias − pérdidas − gastos ({money(numbers.expenses)}) − lo que está en la calle.</p>
      </Card>

      <Card>
        <CardHeader title="Movimientos de capital" subtitle="Dinero que metes o sacas del negocio (no son préstamos ni cobros)" />
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-muted sm:px-5">Registra con cuánto capital empezaste para que las cuentas cuadren.</p>
        ) : (
          <ul className="divide-y divide-line">
            <AnimatePresence initial={false}>
              {rows.map((m) => (
                <motion.li key={m.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <span className={`flex size-9 items-center justify-center rounded-xl ${m.kind === "injection" ? "bg-jade-soft text-jade-strong" : "bg-coral-soft text-coral"}`}>
                    {m.kind === "injection" ? <ArrowDownLeft className="size-4" aria-hidden="true" /> : <ArrowUpRight className="size-4" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{m.note || (m.kind === "injection" ? "Metió capital" : "Sacó capital")}</span>
                    <span className="block text-xs text-muted">{day(m.date)}</span>
                  </span>
                  <span className="amount text-sm font-semibold">{m.kind === "withdrawal" ? "−" : "+"}{money(m.amount)}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Card>

      <MovementSheet open={open} onClose={() => setOpen(false)} today={today} />
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: number; hint: string; tone?: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <Fit className={`amount mt-1 text-xl font-bold sm:text-2xl ${tone ?? ""}`}>{money(value)}</Fit>
      <p className="mt-1 text-xs text-faint">{hint}</p>
    </Card>
  );
}

function MovementSheet({ open, onClose, today }: { open: boolean; onClose: () => void; today: string }) {
  const [kind, setKind] = useState<"injection" | "withdrawal">("injection");
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Movimiento de capital"
      footer={
        <Button
          size="xl"
          className="w-full"
          loading={busy}
          disabled={amount <= 0}
          onClick={async () => {
            setBusy(true);
            try {
              await capitalService.add({ date: today, kind, amount, note });
              toast("Movimiento guardado");
              setAmount(0);
              setNote("");
              onClose();
            } catch (e) {
              toastError(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          Guardar
        </Button>
      }
    >
      <div className="space-y-4">
        <Segmented className="w-full" value={kind} onChange={setKind} options={[{ value: "injection", label: "Meto dinero" }, { value: "withdrawal", label: "Saco dinero" }]} />
        <Field label="Valor">
          <MoneyInput value={amount} onChange={setAmount} large />
        </Field>
        <Field label="Nota">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === "injection" ? "Ej: capital inicial" : "Ej: retiro de ganancias de diciembre"} />
        </Field>
      </div>
    </Sheet>
  );
}
