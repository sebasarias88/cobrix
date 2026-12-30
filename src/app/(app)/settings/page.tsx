"use client";

import Link from "next/link";
import { IS_DEMO } from "@/lib/config";
import { INTEREST_TYPE_META } from "@/lib/domain/loan-math";
import { LateFeeEditor } from "@/features/loans/LoanTermsEditor";

import { useRef, useState } from "react";
import { Download, MonitorSmartphone, Moon, SunMoon, RotateCcw, Share, Sun, Upload } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { useCurrentUser } from "@/lib/hooks";
import { can } from "@/lib/domain/permissions";
import { FREQUENCY_LABEL } from "@/lib/domain/loan-math";
import type { InterestType, LoanFrequency, Organization } from "@/lib/domain/types";
import { demoService, sessionService, settingsService } from "@/lib/services";
import { downloadBlob } from "@/lib/export/download";
import { promptInstall, useInstall } from "@/lib/install";
import { isIos, isStandalone } from "@/lib/push";
import { cn } from "@/lib/format";
import { Button, Card, CardHeader, Field, Input, PageHeader, Segmented, Select, Switch } from "@/components/ui/primitives";
import { Sheet, toast, toastError } from "@/components/ui/overlay";

export default function SettingsPage() {
  const org = useDb((s) => s.organization);
  const theme = useDb((s) => s.theme);
  const user = useCurrentUser();
  const installEvent = useInstall((s) => s.event);
  const [form, setForm] = useState<Organization>(org);
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const manage = can(user, "settings.manage");
  const dirty = JSON.stringify(form) !== JSON.stringify(org);
  const set = <K extends keyof Organization>(k: K, v: Organization[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setBusy(true);
    try {
      await settingsService.updateOrganization(form);
      toast("Configuración guardada");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Configuración" />

      <Card>
        <CardHeader title="Instalar la app" subtitle="Ábrela desde la pantalla de inicio como cualquier aplicación, incluso sin internet." />
        <div className="p-4 sm:p-5">
          {isStandalone() ? (
            <p className="text-sm font-semibold text-jade">Cobrix ya está instalada en este dispositivo.</p>
          ) : installEvent ? (
            <Button icon={<MonitorSmartphone className="size-4" />} onClick={async () => (await promptInstall()) && toast("Cobrix instalada")}>
              Instalar Cobrix
            </Button>
          ) : isIos() ? (
            <ol className="space-y-2 text-sm text-muted">
              <li className="flex items-center gap-2">1. Toca <Share className="size-4 text-sky" /> Compartir en Safari.</li>
              <li>2. Elige “Agregar a pantalla de inicio”.</li>
              <li>3. Abre Cobrix desde el ícono para recibir notificaciones.</li>
            </ol>
          ) : (
            <p className="text-sm text-muted">En Chrome o Edge, abre el menú del navegador y elige “Instalar aplicación” o “Agregar a pantalla de inicio”.</p>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Apariencia" />
        <div className="p-4 sm:p-5">
          <Segmented
            value={theme}
            onChange={(v) => sessionService.setTheme(v)}
            className="w-full"
            options={[
              { value: "system", label: <span className="flex items-center justify-center gap-1.5"><SunMoon className="size-4 shrink-0 max-[379px]:hidden" /> Automático</span> },
              { value: "light", label: <span className="flex items-center justify-center gap-1.5"><Sun className="size-4 shrink-0 max-[379px]:hidden" /> Claro</span> },
              { value: "dark", label: <span className="flex items-center justify-center gap-1.5"><Moon className="size-4 shrink-0 max-[379px]:hidden" /> Oscuro</span> },
            ]}
          />
        </div>
      </Card>

      {!IS_DEMO && <PasswordCard />}

      {manage && (
        <>
          <Card>
            <CardHeader title="Datos del negocio" subtitle="Aparecen en los recibos y reportes." />
            <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
              <Field label="Nombre del negocio"><Input value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
              <Field label="Propietario"><Input value={form.ownerName} onChange={(e) => set("ownerName", e.target.value)} /></Field>
              <Field label="Teléfono"><Input value={form.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
              <Field label="Ciudad"><Input value={form.city} onChange={(e) => set("city", e.target.value)} /></Field>
              <Field label="Mensaje al pie del recibo" className="sm:col-span-2"><Input value={form.receiptFooter} onChange={(e) => set("receiptFooter", e.target.value)} /></Field>
            </div>
          </Card>

          <Card>
            <CardHeader title="Préstamos" subtitle="Valores que aparecen por defecto al crear un préstamo." />
            <div className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
              <Field label="Cómo cobra el interés" className="sm:col-span-3">
                <Segmented
                  className="w-full"
                  value={form.defaultInterestType}
                  onChange={(v) => set("defaultInterestType", v)}
                  options={(Object.keys(INTEREST_TYPE_META) as InterestType[]).map((t) => ({ value: t, label: INTEREST_TYPE_META[t].short }))}
                />
              </Field>
              <Field label="Interés (%)" hint={INTEREST_TYPE_META[form.defaultInterestType].rateHint}><Input type="number" value={form.defaultInterestRate} onChange={(e) => set("defaultInterestRate", Number(e.target.value))} /></Field>
              <Field label="Frecuencia">
                <Select value={form.defaultFrequency} onChange={(e) => set("defaultFrequency", e.target.value as LoanFrequency)}>
                  {(Object.keys(FREQUENCY_LABEL) as LoanFrequency[]).map((f) => <option key={f} value={f}>{FREQUENCY_LABEL[f]}</option>)}
                </Select>
              </Field>
              <Field label="Número de cuotas"><Input type="number" value={form.defaultInstallments} onChange={(e) => set("defaultInstallments", Number(e.target.value))} /></Field>
              <Field label="Cuotas vencidas para “en mora”" hint="Antes de esto el cliente aparece como atrasado.">
                <Input type="number" min={1} value={form.lateThresholdInstallments} onChange={(e) => set("lateThresholdInstallments", Math.max(1, Number(e.target.value)))} />
              </Field>
              <div className="divide-y divide-line sm:col-span-2">
                <Switch checked={form.skipSaturdays} onChange={(v) => set("skipSaturdays", v)} label="No cobrar sábados" />
                <Switch checked={form.skipSundays} onChange={(v) => set("skipSundays", v)} label="No cobrar domingos" />
                <Switch checked={form.skipHolidays} onChange={(v) => set("skipHolidays", v)} label="No cobrar festivos" description="Festivos de Colombia (Ley Emiliani) calculados automáticamente" />
              </div>
              <div className="sm:col-span-3">
                <LateFeeEditor
                  mode={form.defaultLateFeeMode}
                  value={form.defaultLateFeeValue}
                  graceDays={form.defaultGraceDays}
                  onChange={(p) => setForm((f) => ({ ...f, defaultLateFeeMode: p.lateFeeMode, defaultLateFeeValue: p.lateFeeValue, defaultGraceDays: p.graceDays }))}
                />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Control de tasa de interés" subtitle="Muestra la tasa efectiva de cada préstamo y la compara con el límite que configures." />
            <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
              <Switch checked={form.showUsuryCheck} onChange={(v) => set("showUsuryCheck", v)} label="Mostrar tasa efectiva y alerta" />
              <Field label="Tasa de usura vigente (% efectivo anual)" hint="Actualízala cada mes según la certificación de la Superintendencia Financiera.">
                <Input type="number" step="0.01" value={form.usuryRateEA} onChange={(e) => set("usuryRateEA", Number(e.target.value))} />
              </Field>
            </div>
          </Card>

          <div className={cn("pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center px-4 transition-opacity lg:bottom-6 lg:left-auto lg:justify-end lg:px-8", dirty ? "opacity-100 [&>*]:pointer-events-auto" : "opacity-0")}>
            <Button size="lg" loading={busy} onClick={save} className="shadow-lg">Guardar cambios</Button>
          </div>

          <Card>
            <CardHeader title="Tus datos" subtitle="Descarga una copia completa o restáurala en otro dispositivo." />
            <div className="flex flex-wrap gap-2 p-4 sm:p-5">
              <Button
                variant="outline"
                icon={<Download className="size-4" />}
                onClick={() => {
                  downloadBlob(new Blob([demoService.exportBackup()], { type: "application/json" }), `cobrix-respaldo-${new Date().toISOString().slice(0, 10)}.json`);
                  toast("Respaldo descargado");
                }}
              >
                Descargar respaldo
              </Button>
              {IS_DEMO && <Button variant="outline" icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>Restaurar respaldo</Button>}
              {!IS_DEMO && <Link href="/import"><Button variant="outline" icon={<Upload className="size-4" />}>Pasar clientes desde Excel</Button></Link>}
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    await demoService.importBackup(await file.text());
                    setForm(useDb.getState().organization);
                    toast("Respaldo restaurado");
                  } catch (err) {
                    toastError(err);
                  }
                }}
              />
            </div>
          </Card>

          {IS_DEMO && <Card className="border-coral/30">
            <CardHeader title="Reiniciar el demo" subtitle="Vuelve a los datos de ejemplo, con fechas actualizadas a hoy. Úsalo antes de cada presentación." />
            <div className="p-4 sm:p-5">
              <Button variant="danger" icon={<RotateCcw className="size-4" />} onClick={() => setResetOpen(true)}>Reiniciar datos del demo</Button>
            </div>
          </Card>}
        </>
      )}

      <Sheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="¿Reiniciar el demo?"
        description="Se borran los cambios hechos en este dispositivo y se cargan los datos de ejemplo de nuevo."
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setResetOpen(false)}>Volver</Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => {
                demoService.reset();
                setForm(useDb.getState().organization);
                setResetOpen(false);
                toast("Demo reiniciado");
              }}
            >
              Reiniciar
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted">Tu sesión se mantiene.</p>
      </Sheet>
    </div>
  );
}

function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const mismatch = repeat.length > 0 && next !== repeat;
  const ready = current.length > 0 && next.length >= 8 && next === repeat;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    try {
      await sessionService.changePassword(current, next);
      setCurrent("");
      setNext("");
      setRepeat("");
      toast("Contraseña cambiada");
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Tu contraseña" subtitle="Cámbiala cuando quieras. La sesión sigue abierta en este celular." />
      <form onSubmit={submit} className="space-y-4 p-4 sm:p-5">
        <Field label="Contraseña actual">
          <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nueva contraseña" hint="Mínimo 8 caracteres">
            <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Field label="Repite la nueva" error={mismatch ? "No coinciden" : undefined}>
            <Input type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          </Field>
        </div>
        <Button type="submit" loading={busy} disabled={!ready} className="w-full sm:w-auto">
          Cambiar contraseña
        </Button>
      </form>
    </Card>
  );
}
