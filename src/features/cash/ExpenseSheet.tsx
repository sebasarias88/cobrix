"use client";

import { useEffect, useState } from "react";
import { Fuel, Utensils, Bus, Wrench, Ellipsis } from "lucide-react";
import { cashService, EXPENSE_CATEGORY_LABEL } from "@/lib/services";
import { useToday, useVisibleRoutes } from "@/lib/hooks";
import type { ExpenseCategory } from "@/lib/domain/types";
import { cn } from "@/lib/format";
import { Button, Field, Input, Select } from "@/components/ui/primitives";
import { MoneyInput, QuickAmounts, Sheet, toast, toastError } from "@/components/ui/overlay";

const ICONS: Record<ExpenseCategory, typeof Fuel> = { fuel: Fuel, food: Utensils, transport: Bus, maintenance: Wrench, other: Ellipsis };

export function ExpenseSheet({ open, onClose, routeId: fixedRoute, date }: { open: boolean; onClose: () => void; routeId?: string; date?: string }) {
  const routes = useVisibleRoutes();
  const today = useToday();
  const [routeId, setRouteId] = useState(fixedRoute ?? routes[0]?.id ?? "");
  const [category, setCategory] = useState<ExpenseCategory>("fuel");
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setRouteId(fixedRoute ?? routes[0]?.id ?? "");
      setCategory("fuel");
      setConcept("");
      setAmount(0);
    }
  }, [open, fixedRoute, routes]);

  const submit = async () => {
    setBusy(true);
    try {
      await cashService.addExpense({ date: date ?? today, routeId, category, concept: concept.trim() || EXPENSE_CATEGORY_LABEL[category], amount });
      toast("Gasto registrado");
      onClose();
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
      title="Registrar gasto"
      description="Se descuenta del efectivo esperado en el cuadre de caja."
      footer={
        <Button size="lg" className="w-full" disabled={!amount || !routeId} loading={busy} onClick={submit}>
          Registrar gasto
        </Button>
      }
    >
      <div className="space-y-4">
        {!fixedRoute && routes.length > 1 && (
          <Field label="Ruta">
            <Select value={routeId} onChange={(e) => setRouteId(e.target.value)}>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div>
          <span className="mb-1.5 block text-sm font-medium text-muted">Tipo de gasto</span>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {(Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[]).map((c) => {
              const Icon = ICONS[c];
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={cn(
                    "flex min-w-0 flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center text-xs leading-tight font-semibold",
                    category === c ? "border-jade bg-jade-soft text-jade-strong" : "border-line text-muted",
                  )}
                >
                  <Icon className="size-5" />
                  {EXPENSE_CATEGORY_LABEL[c]}
                </button>
              );
            })}
          </div>
        </div>
        <Field label="Valor">
          <MoneyInput value={amount} onChange={setAmount} large />
          <QuickAmounts amounts={[5_000, 10_000, 15_000, 20_000, 50_000].map((v) => ({ label: `$${v / 1000} mil`, value: v }))} onPick={setAmount} />
        </Field>
        <Field label="Descripción (opcional)">
          <Input value={concept} onChange={(e) => setConcept(e.target.value)} placeholder={EXPENSE_CATEGORY_LABEL[category]} />
        </Field>
      </div>
    </Sheet>
  );
}
