"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Crosshair } from "lucide-react";
import { useVisibleRoutes } from "@/lib/hooks";
import { clientService, currentPosition, type ClientInput } from "@/lib/services";
import type { Client, Reference } from "@/lib/domain/types";
import { Button, Card, Field, Input, Select, Switch, Textarea } from "@/components/ui/primitives";
import { toast, toastError } from "@/components/ui/overlay";
import { MapView } from "@/components/map/MapView";

const emptyRef: Reference = { name: "", phone: "", relationship: "" };

export function ClientForm({ client, onSaved }: { client?: Client; onSaved?: (c: Client) => void }) {
  const routes = useVisibleRoutes();
  const router = useRouter();
  const [form, setForm] = useState<ClientInput>(() =>
    client
      ? { ...client }
      : {
          firstName: "",
          lastName: "",
          documentId: "",
          phone: "",
          address: "",
          neighborhood: "",
          city: "Armenia",
          location: null,
          routeId: routes[0]?.id ?? "",
          occupation: "",
          businessName: "",
          reference: { ...emptyRef },
          guarantor: null,
          notes: "",
          dataConsentAt: null,
        },
  );
  const [withGuarantor, setWithGuarantor] = useState(Boolean(client?.guarantor));
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = <K extends keyof ClientInput>(k: K, v: ClientInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setRef = (which: "reference" | "guarantor", k: keyof Reference, v: string) =>
    setForm((f) => ({ ...f, [which]: { ...(f[which] ?? emptyRef), [k]: v } }));
  const route = routes.find((r) => r.id === form.routeId);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.firstName.trim()) e.firstName = "Escribe el nombre";
    // Only the name is required: many lenders don't have the ID, phone or address of every client.
    const doc = form.documentId.trim();
    if (doc && !/^\d{5,12}$/.test(doc)) e.documentId = "La cédula debe tener entre 5 y 12 dígitos";
    const phoneDigits = form.phone.replace(/\D/g, "");
    if (phoneDigits && phoneDigits.length < 7) e.phone = "Revisa el número";
    if (!form.routeId) e.routeId = "Elige la ruta";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) {
      toast("Revisa los campos marcados", "error");
      return;
    }
    setBusy(true);
    try {
      const payload: ClientInput = {
        ...form,
        documentId: form.documentId.trim(),
        reference: form.reference?.name ? form.reference : null,
        guarantor: withGuarantor && form.guarantor?.name ? form.guarantor : null,
      };
      if (client) {
        await clientService.update(client.id, payload);
        toast("Cliente actualizado");
        onSaved?.({ ...client, ...payload });
        router.push(`/clients/${client.id}`);
      } else {
        const c = await clientService.create(payload);
        toast("Cliente creado");
        onSaved?.(c);
        router.push(`/clients/${c.id}?created=1`);
      }
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4 sm:p-5">
        <h2 className="font-display font-semibold">Datos personales</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombres" error={errors.firstName}>
            <Input value={form.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Apellidos (opcional)" error={errors.lastName}>
            <Input value={form.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Cédula (opcional)" error={errors.documentId}>
            <Input inputMode="numeric" value={form.documentId} onChange={(e) => set("documentId", e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Celular (opcional)" error={errors.phone}>
            <Input inputMode="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="300 123 4567" />
          </Field>
          <Field label="Ocupación (opcional)">
            <Input value={form.occupation} onChange={(e) => set("occupation", e.target.value)} placeholder="Ej: tendero" />
          </Field>
          <Field label="Negocio (opcional)">
            <Input value={form.businessName} onChange={(e) => set("businessName", e.target.value)} placeholder="Ej: Tienda La Esquina" />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4 p-4 sm:p-5">
        <h2 className="font-display font-semibold">{routes.length > 1 ? "Dirección y ruta" : "Dirección"}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Dirección (opcional)" error={errors.address}>
            <Input value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="Calle 10 # 5-20" />
          </Field>
          <Field label="Barrio (opcional)">
            <Input value={form.neighborhood} onChange={(e) => set("neighborhood", e.target.value)} />
          </Field>
          <Field label="Ciudad (opcional)">
            <Input value={form.city} onChange={(e) => set("city", e.target.value)} />
          </Field>
          {routes.length > 1 && (
            <Field label="Ruta de cobro" error={errors.routeId}>
              <Select value={form.routeId} onChange={(e) => set("routeId", e.target.value)}>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-muted">
              Ubicación en el mapa {form.location ? "(guardada)" : "(toca el mapa para marcarla)"}
            </span>
            <Button
              variant="outline"
              size="sm"
              loading={locating}
              icon={<Crosshair className="size-4" />}
              onClick={async () => {
                setLocating(true);
                const p = await currentPosition(5000);
                setLocating(false);
                if (p) {
                  set("location", p);
                  toast("Ubicación actual guardada");
                } else toast("No se pudo obtener la ubicación. Márcala en el mapa.", "error");
              }}
            >
              Usar mi ubicación
            </Button>
          </div>
          <MapView
            height={240}
            center={form.location ?? route?.zoneCenter}
            markers={form.location ? [{ id: "me", position: form.location, color: "#7cb518", size: 10 }] : []}
            onPick={(p) => set("location", p)}
          />
        </div>
      </Card>

      <Card className="space-y-4 p-4 sm:p-5">
        <h2 className="font-display font-semibold">Referencia personal</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nombre">
            <Input value={form.reference?.name ?? ""} onChange={(e) => setRef("reference", "name", e.target.value)} />
          </Field>
          <Field label="Teléfono">
            <Input inputMode="tel" value={form.reference?.phone ?? ""} onChange={(e) => setRef("reference", "phone", e.target.value)} />
          </Field>
          <Field label="Parentesco">
            <Input value={form.reference?.relationship ?? ""} onChange={(e) => setRef("reference", "relationship", e.target.value)} placeholder="Hermano, vecino…" />
          </Field>
        </div>
        <Switch checked={withGuarantor} onChange={setWithGuarantor} label="Tiene fiador o codeudor" />
        {withGuarantor && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Nombre del fiador">
              <Input value={form.guarantor?.name ?? ""} onChange={(e) => setRef("guarantor", "name", e.target.value)} />
            </Field>
            <Field label="Teléfono">
              <Input inputMode="tel" value={form.guarantor?.phone ?? ""} onChange={(e) => setRef("guarantor", "phone", e.target.value)} />
            </Field>
            <Field label="Parentesco">
              <Input value={form.guarantor?.relationship ?? ""} onChange={(e) => setRef("guarantor", "relationship", e.target.value)} />
            </Field>
          </div>
        )}
        <Field label="Notas para el cobrador">
          <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Ej: cobrar antes de las 10, el negocio cierra al mediodía" />
        </Field>
        <div className="rounded-xl border border-line px-3">
          <Switch
            checked={Boolean(form.dataConsentAt)}
            onChange={(v) => set("dataConsentAt", v ? new Date().toISOString() : null)}
            label="El cliente autorizó el uso de sus datos"
            description="Autorización de tratamiento de datos personales (Ley 1581 de 2012)"
          />
        </div>
      </Card>

      <div className="flex gap-2">
        <Button variant="secondary" size="lg" onClick={() => router.back()}>
          Cancelar
        </Button>
        <Button size="lg" className="flex-1 sm:flex-none" loading={busy} onClick={submit}>
          {client ? "Guardar cambios" : "Crear cliente"}
        </Button>
      </div>
    </div>
  );
}
