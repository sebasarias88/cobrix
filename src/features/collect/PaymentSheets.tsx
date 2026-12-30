"use client";

import { CountUp, Fit } from "@/components/ui/motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { Banknote, Download, Landmark, MapPin, Share2 } from "lucide-react";
import { toPng } from "html-to-image";
import { useDb } from "@/lib/store/db";
import { useData } from "@/lib/hooks";
import { currentPosition, paymentService, visitService } from "@/lib/services";
import { VISIT_RESULT_LABEL } from "@/lib/services/payments";
import { computeLoanState } from "@/lib/domain/loan-math";
import { addDays } from "@/lib/domain/calendar";
import type { Loan, Payment, PaymentMethod, VisitResult } from "@/lib/domain/types";
import { cn, dateTime, fullName, money, phoneForWhatsApp } from "@/lib/format";
import { Badge, Button, Field, Input, KeyValue, Textarea, DateField } from "@/components/ui/primitives";
import { MoneyInput, QuickAmounts, Sheet, toast, toastError } from "@/components/ui/overlay";
import { LogoMark } from "@/components/brand/Logo";

export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.85 9.85 0 0 0 12.04 2Zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24a8.2 8.2 0 0 1 8.24 8.25c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.17.24-.64.8-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48a.92.92 0 0 0-.66.31c-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  );
}

// ---------- Register payment ----------

export function PaymentSheet({ loan, open, onClose, onDone }: { loan: Loan | null; open: boolean; onClose: () => void; onDone?: (p: Payment) => void }) {
  const { idx } = useData();
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const state = loan ? idx.loanStates.get(loan.id) : undefined;
  const client = loan ? idx.clientById.get(loan.clientId) : undefined;

  useEffect(() => {
    if (open && loan && state) {
      setAmount(Math.min(state.balance, Math.max(loan.installmentAmount, state.dueToday)));
      setMethod("cash");
      setNote("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loan?.id]);

  if (!loan || !state || !client) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;

  const chips = [
    { label: `Cuota ${money(Math.min(loan.installmentAmount, state.balance))}`, value: Math.min(loan.installmentAmount, state.balance) },
    ...(state.arrears > loan.installmentAmount ? [{ label: `Ponerse al día ${money(state.arrears)}`, value: state.arrears }] : []),
    { label: `Media cuota ${money(Math.round(loan.installmentAmount / 2000) * 1000)}`, value: Math.round(loan.installmentAmount / 2000) * 1000 },
    { label: `Saldo total ${money(state.balance)}`, value: state.balance },
  ];
  const tooMuch = amount > state.balance;

  const submit = async () => {
    setBusy(true);
    try {
      const location = await currentPosition(2500);
      const p = await paymentService.register({ loanId: loan.id, amount, method, note, location });
      toast(`Pago de ${money(p.amount)} registrado`);
      onClose();
      onDone?.(p);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={fullName(client)}
      description={`${loan.code}, cuota ${money(loan.installmentAmount)}`}
      footer={
        <Button size="xl" className="w-full" loading={busy} disabled={!amount || tooMuch} onClick={submit}>
          Registrar pago de {money(amount)}
        </Button>
      }
    >
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-surface-2 p-2.5">
          <p className="text-xs text-muted">Saldo</p>
          <p className="amount font-bold">{money(state.balance)}</p>
        </div>
        <div className={cn("rounded-xl p-2.5", state.arrears > 0 ? "bg-coral-soft" : "bg-surface-2")}>
          <p className="text-xs text-muted">Atrasado</p>
          <p className={cn("amount font-bold", state.arrears > 0 && "text-coral")}>{money(state.arrears)}</p>
        </div>
        <div className="rounded-xl bg-surface-2 p-2.5">
          <p className="text-xs text-muted">Cuotas</p>
          <p className="amount font-bold">
            {state.installmentsCovered}/{loan.installmentsCount}
          </p>
        </div>
      </div>
      <Field label="Valor recibido" error={tooMuch ? "El valor supera el saldo pendiente" : null}>
        <MoneyInput value={amount} onChange={setAmount} large autoFocus={false} />
        <QuickAmounts amounts={chips} onPick={setAmount} />
      </Field>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {(
          [
            ["cash", "Efectivo", Banknote],
            ["transfer", "Transferencia", Landmark],
          ] as const
        ).map(([m, label, Icon]) => (
          <button
            key={m}
            type="button"
            onClick={() => setMethod(m)}
            className={cn("flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold", method === m ? "border-jade bg-jade-soft text-jade-strong" : "border-line text-muted")}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      <Field label="Nota (opcional)" className="mt-4">
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: pagó la hija" />
      </Field>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-faint">
        <MapPin className="size-3.5" /> Se guarda la ubicación GPS del cobro si el celular lo permite.
      </p>
    </Sheet>
  );
}

// ---------- Visit without payment ----------

export function VisitSheet({ loan, open, onClose }: { loan: Loan | null; open: boolean; onClose: () => void }) {
  const { idx, today } = useData();
  const [result, setResult] = useState<VisitResult>("no_payment");
  const [note, setNote] = useState("");
  const [promiseDate, setPromiseDate] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setResult("no_payment");
      setNote("");
      setPromiseDate(addDays(today, 1));
    }
  }, [open, today]);

  const client = loan ? idx.clientById.get(loan.clientId) : undefined;
  if (!loan || !client) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Visita sin pago"
      description={fullName(client)}
      footer={
        <Button
          size="lg"
          variant="danger"
          className="w-full"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const location = await currentPosition(2500);
              await visitService.register({ loanId: loan.id, result, note, promiseDate: result === "promise" ? promiseDate : null, location });
              toast("Visita registrada", "info");
              onClose();
            } catch (e) {
              toastError(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          Guardar visita
        </Button>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(VISIT_RESULT_LABEL) as VisitResult[]).map((r) => (
          <button
            key={r}
            onClick={() => setResult(r)}
            className={cn("rounded-xl border px-2 py-3 text-sm font-semibold", result === r ? "border-coral bg-coral-soft text-coral" : "border-line text-muted")}
          >
            {VISIT_RESULT_LABEL[r]}
          </button>
        ))}
      </div>
      {result === "promise" && (
        <Field label="¿Cuándo promete pagar?" className="mt-4">
          <DateField value={promiseDate} min={today} onChange={setPromiseDate} />
        </Field>
      )}
      <Field label="Nota" className="mt-4">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: dice que le pagan el viernes" />
      </Field>
    </Sheet>
  );
}

// ---------- Receipt ----------

export function ReceiptSheet({ payment, open, onClose }: { payment: Payment | null; open: boolean; onClose: () => void }) {
  const { idx } = useData();
  const org = useDb((s) => s.organization);
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);

  const info = useMemo(() => {
    if (!payment) return null;
    const loan = idx.loanById.get(payment.loanId);
    const client = idx.clientById.get(payment.clientId);
    if (!loan || !client) return null;
    const all = (idx.paymentsByLoan.get(loan.id) ?? []).filter((p) => !p.voided);
    const before = all.filter((p) => p.paidAt < payment.paidAt || (p.paidAt === payment.paidAt && p.receiptNo < payment.receiptNo));
    const asOf = "9999-12-31";
    const prev = computeLoanState({ ...loan, status: "active" }, before, asOf);
    const after = computeLoanState({ ...loan, status: "active" }, [...before, payment], asOf);
    return { loan, client, prev, after, collector: idx.userById.get(payment.collectorId) };
  }, [payment, idx]);

  if (!payment || !info) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const { loan, client, prev, after, collector } = info;

  const text = [
    `*${org.name}*`,
    `Recibo de pago #${payment.receiptNo}`,
    `${dateTime(payment.paidAt)}`,
    ``,
    `Cliente: ${fullName(client)}`,
    `Préstamo: ${loan.code}`,
    `Valor pagado: *${money(payment.amount)}*`,
    `Saldo anterior: ${money(prev.balance)}`,
    `Saldo pendiente: *${money(after.balance)}*`,
    `Cuotas pagadas: ${after.installmentsCovered} de ${loan.installmentsCount}`,
    `Cobrador: ${collector?.name ?? ""}`,
    ``,
    org.receiptFooter,
  ].join("\n");

  const shareImage = async (download: boolean) => {
    if (!ref.current) return;
    setBusy(true);
    try {
      const dataUrl = await toPng(ref.current, { pixelRatio: 2, cacheBust: true });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], `recibo-${payment.receiptNo}.png`, { type: "image/png" });
      if (!download && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Recibo #${payment.receiptNo}`, text: `Recibo de pago #${payment.receiptNo}` });
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = file.name;
        a.click();
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toastError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Pago registrado"
      description="Envía el recibo al cliente para evitar malentendidos."
      footer={
        <div className="grid grid-cols-[1fr_auto_auto] gap-2">
          <a
            href={`https://wa.me/${client.phone.trim() ? phoneForWhatsApp(client.phone) : ""}?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 font-semibold whitespace-nowrap text-[#06301a]"
          >
            <WhatsAppIcon className="size-5" /> WhatsApp
          </a>
          <Button variant="secondary" size="lg" onClick={() => shareImage(false)} loading={busy} aria-label="Compartir imagen">
            <Share2 className="size-5" />
          </Button>
          <Button variant="secondary" size="lg" onClick={() => shareImage(true)} aria-label="Descargar imagen">
            <Download className="size-5" />
          </Button>
        </div>
      }
    >
      <div ref={ref} className="rounded-2xl border border-dashed border-line bg-surface p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LogoMark className="size-7" />
            <span className="font-display font-bold">{org.name}</span>
          </div>
          <span className="text-sm font-semibold text-muted">#{payment.receiptNo}</span>
        </div>
        <p className="mt-1 text-xs text-muted">{dateTime(payment.paidAt)}</p>
        <div className="my-5 text-center">
          <p className="text-sm text-muted">Valor pagado</p>
          <Fit className="amount text-4xl font-bold text-jade">{money(payment.amount)}</Fit>
          {payment.voided && <Badge tone="danger" className="mt-2">Anulado</Badge>}
        </div>
        <div className="divide-y divide-line border-t border-line">
          <KeyValue label="Cliente" value={fullName(client)} />
          <KeyValue label="Préstamo" value={loan.code} />
          <KeyValue label="Saldo anterior" value={money(prev.balance)} />
          <KeyValue label="Saldo pendiente" value={money(after.balance)} />
          <KeyValue label="Cuotas pagadas" value={`${after.installmentsCovered} de ${loan.installmentsCount}`} />
          <KeyValue label="Forma de pago" value={payment.method === "cash" ? "Efectivo" : "Transferencia"} />
          <KeyValue label="Cobrador" value={collector?.name ?? ""} />
        </div>
        {after.balance <= 0 && <p className="mt-3 rounded-xl bg-jade-soft p-3 text-center text-sm font-semibold text-jade-strong">Préstamo pagado en su totalidad</p>}
        <p className="mt-4 text-center text-xs text-faint">{org.receiptFooter}</p>
      </div>
    </Sheet>
  );
}
