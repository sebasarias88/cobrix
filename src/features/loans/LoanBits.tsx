"use client";

import Link from "next/link";
import { useState } from "react";
import { Ban, Receipt } from "lucide-react";
import { useCurrentUser, useData } from "@/lib/hooks";
import { FREQUENCY_LABEL, HEALTH_META, type LoanState } from "@/lib/domain/loan-math";
import { can } from "@/lib/domain/permissions";
import { paymentService } from "@/lib/services";
import type { Loan, Payment } from "@/lib/domain/types";
import { cn, dateTime, day, money } from "@/lib/format";
import { Badge, Card, Progress } from "@/components/ui/primitives";
import { ReasonDialog, toast } from "@/components/ui/overlay";
import { ReceiptSheet } from "@/features/collect/PaymentSheets";

export function LoanCard({ loan, state }: { loan: Loan; state: LoanState }) {
  const meta = HEALTH_META[state.health];
  return (
    <Link href={`/loans/${loan.id}`} className="block">
      <Card className="p-4 transition-colors hover:border-jade/50">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-semibold">
              {loan.code}
              <span className="font-normal text-muted">, {FREQUENCY_LABEL[loan.frequency].toLowerCase()}</span>
            </p>
            <p className="text-sm text-muted">
              {money(loan.principal)} al {loan.interestRate}%, desde {day(loan.startDate)}
            </p>
          </div>
          <Badge tone={meta.tone} dot>
            {meta.label}
          </Badge>
        </div>
        {(loan.status === "active" || state.health === "paid") && (
          <>
            <Progress value={state.progress} className="mt-4" tone={state.health === "default" ? "danger" : state.health === "late" ? "warning" : "success"} />
            <div className="mt-2 flex justify-between text-sm">
              <span className="text-muted">
                Pagado <span className="amount font-semibold text-text">{money(state.paid)}</span>
              </span>
              <span className="text-muted">
                Saldo <span className="amount font-semibold text-text">{money(state.balance)}</span>
              </span>
            </div>
          </>
        )}
      </Card>
    </Link>
  );
}

export function PaymentList({ payments, showLoan = false, emptyText = "Aún no hay pagos registrados." }: { payments: Payment[]; showLoan?: boolean; emptyText?: string }) {
  const { idx } = useData();
  const user = useCurrentUser();
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [toVoid, setToVoid] = useState<Payment | null>(null);

  const sorted = [...payments].sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  if (!sorted.length) return <p className="py-8 text-center text-sm text-muted">{emptyText}</p>;

  return (
    <>
      <div className="divide-y divide-line">
        {sorted.map((p) => {
          const loan = idx.loanById.get(p.loanId);
          return (
            <div key={p.id} className={cn("flex items-center gap-3 py-3", p.voided && "opacity-60")}>
              <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", p.voided ? "bg-coral-soft text-coral" : p.kind === "renewal" ? "bg-sky-soft text-sky" : "bg-jade-soft text-jade-strong")}>
                {p.voided ? <Ban className="size-4" /> : <Receipt className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  Recibo #{p.receiptNo}
                  {showLoan && loan ? <span className="font-normal text-muted">, {loan.code}</span> : null}
                  {p.kind === "renewal" && <span className="font-normal text-sky">, cruce por renovación</span>}
                  {p.kind === "partial" && <span className="font-normal text-brass">, abono</span>}
                </p>
                <p className="truncate text-xs text-muted">
                  {dateTime(p.paidAt)}, {idx.userById.get(p.collectorId)?.name}
                  {p.method === "transfer" ? ", transferencia" : ""}
                  {p.location ? ", con GPS" : ""}
                </p>
                {p.voided && <p className="text-xs text-coral">Anulado: {p.voidReason}</p>}
              </div>
              <span className={cn("amount font-bold", p.voided && "line-through")}>{money(p.amount)}</span>
              <div className="flex">
                <button
                  className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-text"
                  aria-label="Ver recibo"
                  onClick={() => {
                    setReceipt(p);
                    setReceiptOpen(true);
                  }}
                >
                  <Receipt className="size-4" />
                </button>
                {!p.voided && p.kind !== "renewal" && can(user, "payments.void") && (
                  <button className="rounded-lg p-2 text-muted hover:bg-coral-soft hover:text-coral" aria-label="Anular pago" onClick={() => setToVoid(p)}>
                    <Ban className="size-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <ReceiptSheet payment={receipt} open={receiptOpen} onClose={() => setReceiptOpen(false)} />
      <ReasonDialog
        open={!!toVoid}
        onClose={() => setToVoid(null)}
        title={`Anular recibo #${toVoid?.receiptNo ?? ""}`}
        description={toVoid ? `${money(toVoid.amount)}. El pago no se borra: queda marcado como anulado.` : ""}
        confirmLabel="Anular pago"
        presets={["Pago registrado al cliente equivocado", "Valor digitado mal", "Pago duplicado"]}
        onConfirm={async (reason) => {
          if (!toVoid) return;
          await paymentService.void(toVoid.id, reason);
          toast("Pago anulado", "info");
        }}
      />
    </>
  );
}
