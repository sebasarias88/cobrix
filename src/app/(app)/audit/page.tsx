"use client";

import { useMemo, useState } from "react";
import { Ban, FilePlus2, HandCoins, Landmark, Lock, RefreshCcw, Settings, ShieldCheck, UserPlus, Wallet, Footprints, Map } from "lucide-react";
import { useData } from "@/lib/hooks";
import type { AuditAction } from "@/lib/domain/types";
import { cn, dateTime } from "@/lib/format";
import { Avatar, Card, EmptyState, PageHeader, Segmented, Select } from "@/components/ui/primitives";

const META: Record<AuditAction, { icon: typeof Ban; label: string; tone: string }> = {
  "client.create": { icon: UserPlus, label: "Cliente creado", tone: "bg-sky-soft text-sky" },
  "client.update": { icon: FilePlus2, label: "Cliente editado", tone: "bg-surface-2 text-muted" },
  "loan.create": { icon: Landmark, label: "Préstamo", tone: "bg-sky-soft text-sky" },
  "loan.renew": { icon: RefreshCcw, label: "Renovación", tone: "bg-sky-soft text-sky" },
  "loan.cancel": { icon: Ban, label: "Préstamo anulado", tone: "bg-coral-soft text-coral" },
  "payment.create": { icon: HandCoins, label: "Pago", tone: "bg-jade-soft text-jade-strong" },
  "payment.void": { icon: Ban, label: "Pago anulado", tone: "bg-coral-soft text-coral" },
  "visit.create": { icon: Footprints, label: "Visita sin pago", tone: "bg-brass-soft text-brass" },
  "expense.create": { icon: Wallet, label: "Gasto", tone: "bg-brass-soft text-brass" },
  "cash.close": { icon: Lock, label: "Cierre de caja", tone: "bg-surface-2 text-muted" },
  "route.update": { icon: Map, label: "Ruta", tone: "bg-surface-2 text-muted" },
  "settings.update": { icon: Settings, label: "Configuración", tone: "bg-surface-2 text-muted" },
  "demo.reset": { icon: RefreshCcw, label: "Demo reiniciado", tone: "bg-surface-2 text-muted" },
  "loan.write_off": { icon: Ban, label: "Préstamo perdido", tone: "bg-coral-soft text-coral" },
  "collateral.update": { icon: ShieldCheck, label: "Prenda", tone: "bg-sky-soft text-sky" },
  "file.upload": { icon: FilePlus2, label: "Documento", tone: "bg-surface-2 text-muted" },
  "capital.create": { icon: Landmark, label: "Capital", tone: "bg-jade-soft text-jade-strong" },
  "import.run": { icon: FilePlus2, label: "Importación", tone: "bg-surface-2 text-muted" },
};

type Filter = "all" | "sensitive" | "money";

export default function AuditPage() {
  const { t, idx } = useData();
  const [filter, setFilter] = useState<Filter>("all");
  const [userId, setUserId] = useState("all");

  const entries = useMemo(
    () =>
      [...t.audit]
        .sort((a, b) => b.at.localeCompare(a.at))
        .filter((e) => userId === "all" || e.userId === userId)
        .filter((e) =>
          filter === "sensitive"
            ? ["payment.void", "loan.cancel", "client.update", "settings.update", "demo.reset"].includes(e.action)
            : filter === "money"
              ? ["payment.create", "loan.create", "loan.renew", "expense.create", "cash.close"].includes(e.action)
              : true,
        )
        .slice(0, 300),
    [t.audit, filter, userId],
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Auditoría" subtitle="Todo lo que pasa en el sistema queda registrado. Nada se borra." />
      <Card className="mb-4 flex items-start gap-3 p-4 text-sm">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-jade" />
        <p className="text-muted">
          Los cobradores no pueden borrar ni editar pagos. Solo el dueño o el administrador pueden anularlos, indicando el motivo, y el pago original sigue visible.
        </p>
      </Card>
      <div className="mb-4 flex flex-wrap gap-2">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Todo" },
            { value: "sensitive", label: "Anulaciones y cambios" },
            { value: "money", label: "Dinero" },
          ]}
        />
        <Select className="h-10 w-auto min-w-40 text-sm" value={userId} onChange={(e) => setUserId(e.target.value)}>
          <option value="all">Todos los usuarios</option>
          {t.users.map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </Select>
      </div>
      {entries.length === 0 ? (
        <EmptyState title="Sin registros" description="Cuando alguien registre pagos, préstamos o cambios, aparecerán aquí." />
      ) : (
        <Card className="stagger divide-y divide-line">
          {entries.map((e) => {
            const m = META[e.action];
            const u = idx.userById.get(e.userId);
            return (
              <div key={e.id} className="flex items-start gap-3 px-4 py-3">
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", m.tone)}>
                  <m.icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{e.detail}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                    {u && <Avatar name={u.name} color={u.avatarColor} size="sm" className="size-5 text-[9px]" />}
                    {u?.name ?? "Sistema"}, {dateTime(e.at)}
                  </p>
                </div>
                <span className="hidden shrink-0 text-xs text-faint sm:block">{m.label}</span>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
