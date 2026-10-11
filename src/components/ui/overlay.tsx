"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { create } from "zustand";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { cn, money, parseMoneyInput } from "@/lib/format";
import { Button, Input, Textarea } from "./primitives";

// ---------- Sheet: bottom sheet on phones, dialog on larger screens ----------

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={cn(
              "relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-line bg-surface shadow-card sm:rounded-3xl",
              size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg",
            )}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", damping: 30, stiffness: 380 }}
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-line sm:hidden" />
            <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-2 sm:px-6 sm:pt-6">
              <div className="min-w-0">
                <h2 className="font-display text-xl font-bold">{title}</h2>
                {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
              </div>
              <button onClick={onClose} aria-label="Cerrar" className="-mr-2 rounded-xl p-2 text-muted hover:bg-surface-2 hover:text-text">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 pb-5 sm:px-6">{children}</div>
            {footer && <div className="pb-safe border-t border-line px-5 py-3 sm:px-6 sm:py-4">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ---------- Toasts ----------

type ToastTone = "success" | "error" | "info";
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

const useToasts = create<{ items: ToastItem[] }>(() => ({ items: [] }));
let toastId = 0;

export function toast(message: string, tone: ToastTone = "success") {
  const id = ++toastId;
  useToasts.setState((s) => ({ items: [...s.items, { id, tone, message }] }));
  setTimeout(() => useToasts.setState((s) => ({ items: s.items.filter((t) => t.id !== id) })), 3600);
}

export function toastError(err: unknown) {
  toast(err instanceof Error ? err.message : "Algo salió mal. Intenta de nuevo.", "error");
}

export function Toaster() {
  const items = useToasts((s) => s.items);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 p-3 pt-[max(12px,env(safe-area-inset-top))]">
      <AnimatePresence>
        {items.map((t) => (
          <motion.div
            key={t.id}
            initial={{ y: -20, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -10, opacity: 0 }}
            className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-medium shadow-card"
          >
            {t.tone === "success" ? (
              <CheckCircle2 className="size-5 shrink-0 text-jade" />
            ) : t.tone === "error" ? (
              <AlertTriangle className="size-5 shrink-0 text-coral" />
            ) : (
              <Info className="size-5 shrink-0 text-sky" />
            )}
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ---------- Money input ----------

export function MoneyInput({
  value,
  onChange,
  autoFocus,
  large,
  placeholder = "$ 0",
  id,
}: {
  value: number;
  onChange: (v: number) => void;
  autoFocus?: boolean;
  large?: boolean;
  placeholder?: string;
  id?: string;
}) {
  return (
    <Input
      id={id}
      inputMode="numeric"
      autoFocus={autoFocus}
      placeholder={placeholder}
      value={value ? money(value) : ""}
      onChange={(e) => onChange(parseMoneyInput(e.target.value))}
      className={cn(large && "amount h-16 text-3xl font-bold")}
    />
  );
}

export function QuickAmounts({ amounts, onPick }: { amounts: { label: string; value: number }[]; onPick: (v: number) => void }) {
  return (
    <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
      {amounts.map((a) => (
        <button
          key={a.label}
          type="button"
          onClick={() => onPick(a.value)}
          className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:border-jade hover:text-jade"
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Reason dialog (void, cancel...) ----------

export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  onConfirm,
  presets = [],
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: (reason: string) => Promise<void>;
  presets?: string[];
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setReason("");
  }, [open]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Volver
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            loading={busy}
            disabled={reason.trim().length < 4}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm(reason.trim());
                onClose();
              } catch (e) {
                toastError(e);
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      {presets.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {presets.map((p) => (
            <button key={p} onClick={() => setReason(p)} className={cn("rounded-full border px-3 py-1.5 text-xs font-medium", reason === p ? "border-coral text-coral" : "border-line text-muted")}>
              {p}
            </button>
          ))}
        </div>
      )}
      <Textarea placeholder="Escribe el motivo…" value={reason} onChange={(e) => setReason(e.target.value)} />
      <p className="mt-2 text-xs text-faint">Queda registrado en la auditoría con tu usuario, fecha y hora.</p>
    </Sheet>
  );
}
