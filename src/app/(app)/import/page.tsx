"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useData, useCurrentUser } from "@/lib/hooks";
import { useDb } from "@/lib/store/db";
import { can } from "@/lib/domain/permissions";
import { loanTotals } from "@/lib/domain/loan-math";
import { buildTemplate, readWorkbook, type ImportRow } from "@/lib/import/template";
import { clientService, loanService, routeService } from "@/lib/services";
import { downloadBlob } from "@/lib/export/download";
import { cn, money } from "@/lib/format";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Progress } from "@/components/ui/primitives";
import { toast, toastError } from "@/components/ui/overlay";

const FREQ_ES = { daily: "diario", weekly: "semanal", biweekly: "quincenal", monthly: "mensual" } as const;

export default function ImportPage() {
  const user = useCurrentUser();
  const { today } = useData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState<"template" | "read" | "import" | null>(null);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<{ clients: number; loans: number } | null>(null);

  const valid = useMemo(() => rows?.filter((r) => r.errors.length === 0) ?? [], [rows]);
  const invalid = (rows?.length ?? 0) - valid.length;
  const totals = useMemo(
    () =>
      valid.reduce(
        (acc, r) => {
          const { totalAmount } = loanTotals(r.principal, r.interestRate, r.installments, r.interestType);
          acc.principal += r.principal;
          acc.pending += Math.max(0, totalAmount - r.alreadyPaid);
          return acc;
        },
        { principal: 0, pending: 0 },
      ),
    [valid],
  );

  if (!can(user, "loans.create") || user?.role === "collector") {
    return <EmptyState title="Solo el dueño o un administrador puede importar" />;
  }

  const run = async () => {
    setBusy("import");
    setDone(0);
    let clients = 0;
    let loans = 0;
    try {
      const routeIds = new Map(useDb.getState().routes.map((r) => [r.name.trim().toLowerCase(), r.id]));
      for (const r of valid) {
        const routeKey = r.route.trim().toLowerCase();
        let routeId = routeIds.get(routeKey);
        if (!routeId) {
          routeId = (await routeService.save({ name: r.route.trim() })).id;
          routeIds.set(routeKey, routeId);
        }
        const existing = useDb
          .getState()
          .clients.find(
            (c) =>
              (r.documentId && c.documentId === r.documentId) ||
              (c.firstName.toLowerCase() === r.firstName.toLowerCase() && c.lastName.toLowerCase() === r.lastName.toLowerCase() && c.phone === r.phone),
          );
        const client =
          existing ??
          (await clientService.create({
            firstName: r.firstName, lastName: r.lastName, documentId: r.documentId, phone: r.phone, address: r.address,
            neighborhood: r.neighborhood, city: useDb.getState().organization.city, location: null, routeId, occupation: r.occupation,
            businessName: "", reference: null, guarantor: null, notes: "", dataConsentAt: null,
          }));
        if (!existing) clients++;
        const org = useDb.getState().organization;
        await loanService.createExisting({
          clientId: client.id, principal: r.principal, interestType: r.interestType, interestRate: r.interestRate,
          frequency: r.frequency, installmentsCount: r.installments, startDate: r.startDate,
          skipSundays: org.skipSundays, skipSaturdays: org.skipSaturdays, skipHolidays: org.skipHolidays,
          alreadyPaid: r.alreadyPaid, notes: r.notes,
        });
        loans++;
        setDone((d) => d + 1);
      }
      setResult({ clients, loans });
      setRows(null);
      toast(`Listo: ${loans} préstamos pasados a Cobrix`);
    } catch (e) {
      toastError(e);
      setResult({ clients, loans });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Pasar libretas a Cobrix" subtitle="Sube los préstamos activos desde Excel, con lo que cada cliente ya pagó." />

      <Card className="p-4 sm:p-5">
        <ol className="space-y-3 text-sm">
          <li className="flex gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-lime text-xs font-bold text-on-lime">1</span>
            <span>Descarga la plantilla y llena una fila por cada préstamo que hoy está en la libreta.</span>
          </li>
          <li className="flex gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-lime text-xs font-bold text-on-lime">2</span>
            <span>Súbela aquí: revisamos cada fila antes de guardar nada.</span>
          </li>
          <li className="flex gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-lime text-xs font-bold text-on-lime">3</span>
            <span>Confirma y Cobrix crea los clientes, las rutas y los préstamos con su saldo real.</span>
          </li>
        </ol>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            variant="outline"
            icon={<Download className="size-4" />}
            loading={busy === "template"}
            onClick={async () => {
              setBusy("template");
              try {
                downloadBlob(await buildTemplate(), "cobrix-plantilla-prestamos.xlsx");
              } catch (e) {
                toastError(e);
              } finally {
                setBusy(null);
              }
            }}
          >
            Descargar plantilla
          </Button>
          <Button icon={<Upload className="size-4" />} loading={busy === "read"} disabled={busy === "import"} onClick={() => fileRef.current?.click()}>
            Subir Excel
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setBusy("read");
              setResult(null);
              try {
                setRows(await readWorkbook(file, today));
                setFileName(file.name);
              } catch {
                toastError(new Error("No se pudo leer el archivo. Usa la plantilla de Cobrix en formato .xlsx"));
              } finally {
                setBusy(null);
              }
            }}
          />
        </div>
      </Card>

      {result && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="flex items-center gap-3 p-4 sm:p-5">
            <CheckCircle2 className="size-6 text-jade" aria-hidden="true" />
            <p className="flex-1 text-sm">
              Se crearon <b>{result.clients}</b> clientes y <b>{result.loans}</b> préstamos.
            </p>
            <Link href="/collect">
              <Button size="sm">Ir al cobro de hoy</Button>
            </Link>
          </Card>
        </motion.div>
      )}

      {rows && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <FileSpreadsheet className="size-4" aria-hidden="true" /> {fileName}
                </span>
              }
              subtitle={`${valid.length} listos${invalid ? `, ${invalid} con errores (no se importan)` : ""}`}
            />
            <div className="grid grid-cols-2 gap-2 p-4 sm:px-5">
              <div className="rounded-xl bg-surface-2 p-3">
                <p className="text-xs text-muted">Capital prestado</p>
                <p className="amount text-lg font-bold">{money(totals.principal)}</p>
              </div>
              <div className="rounded-xl bg-surface-2 p-3">
                <p className="text-xs text-muted">Por cobrar todavía</p>
                <p className="amount text-lg font-bold">{money(totals.pending)}</p>
              </div>
            </div>
            <ul className="divide-y divide-line border-t border-line">
              {rows.map((r) => (
                <li key={r.line} className={cn("flex items-start gap-3 px-4 py-3 sm:px-5", r.errors.length && "bg-coral-soft/40")}>
                  <span className="w-8 pt-0.5 text-xs text-faint">F{r.line}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {r.firstName} {r.lastName} <span className="font-normal text-muted">· {r.route}</span>
                    </p>
                    {r.errors.length ? (
                      <p className="mt-0.5 flex items-start gap-1 text-xs text-coral">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {r.errors.join(". ")}
                      </p>
                    ) : (
                      <p className="text-xs text-muted">
                        {r.installments} cuotas {FREQ_ES[r.frequency]} · {r.interestRate}% · ya pagó {money(r.alreadyPaid)}
                      </p>
                    )}
                  </div>
                  <span className="amount text-sm font-semibold">{money(r.principal)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-3 border-t border-line p-4 sm:px-5">
              {busy === "import" && (
                <div aria-live="polite">
                  <Progress value={valid.length ? done / valid.length : 0} tone="success" />
                  <p className="mt-1 text-xs text-muted">
                    {done} de {valid.length}
                  </p>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {invalid > 0 ? <Badge tone="danger">{invalid} filas con errores</Badge> : <Badge tone="success">Todo listo</Badge>}
                <Button size="lg" loading={busy === "import"} disabled={!valid.length || !!busy} onClick={run}>
                  Importar {valid.length} préstamos
                </Button>
              </div>
            </div>
          </Card>
        </motion.div>
      )}
    </div>
  );
}
