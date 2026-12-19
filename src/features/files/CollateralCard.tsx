"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Plus, ShieldCheck } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { collateralService, COLLATERAL_STATUS_LABEL } from "@/lib/services";
import type { Collateral, CollateralStatus } from "@/lib/domain/types";
import { money } from "@/lib/format";
import { Badge, Button, Card, CardHeader, Field, Input, Textarea } from "@/components/ui/primitives";
import { MoneyInput, Sheet, toast, toastError } from "@/components/ui/overlay";
import { AddPhotoButton, PhotoThumb, PhotoViewer } from "./Photos";

const STATUS_TONE: Record<CollateralStatus, "info" | "success" | "warning" | "danger"> = {
  held: "info",
  returned: "success",
  sold: "warning",
  executed: "danger",
};

/** Guarantees (prendas) the client left for a loan, with photos. Used on the loan and on the client. */
export function CollateralCard({ clientId, loanId, canEdit, loanPaid }: { clientId: string; loanId?: string; canEdit: boolean; loanPaid?: boolean }) {
  const all = useDb((s) => s.collaterals);
  const items = all.filter((c) => c.clientId === clientId && (!loanId || c.loanId === loanId));
  const [editing, setEditing] = useState<Collateral | "new" | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const pendingReturn = loanPaid && items.some((c) => c.status === "held");

  return (
    <Card>
      <CardHeader
        title="Garantía"
        subtitle={items.length ? `${items.length} ${items.length === 1 ? "prenda" : "prendas"}` : "Sin prenda"}
        action={
          canEdit && (
            <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>
              Agregar
            </Button>
          )
        }
      />
      <div className="space-y-3 p-4 sm:px-5">
        {pendingReturn && <p className="rounded-xl bg-brass-soft p-3 text-sm font-semibold text-brass">El préstamo está pagado: recuerda devolver la prenda.</p>}
        {items.length === 0 && <p className="text-sm text-muted">Si el cliente deja algo como respaldo (moto, celular, joyas, papeles), regístralo aquí con fotos.</p>}
        <AnimatePresence initial={false}>
          {items.map((c) => (
            <motion.button
              key={c.id}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              type="button"
              onClick={() => canEdit && setEditing(c)}
              className="flex w-full items-center gap-3 rounded-xl border border-line p-2.5 text-left hover:border-jade"
            >
              {c.photos[0] ? (
                <PhotoThumb fileKey={c.photos[0]} className="size-14 shrink-0" />
              ) : (
                <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted">
                  <ShieldCheck className="size-5" aria-hidden="true" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{c.description}</span>
                <span className="amount block text-xs text-muted">{c.estimatedValue ? money(c.estimatedValue) : "Sin avalúo"}</span>
              </span>
              <Badge tone={STATUS_TONE[c.status]}>{COLLATERAL_STATUS_LABEL[c.status]}</Badge>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
      <CollateralSheet
        key={editing === "new" ? "new" : editing?.id ?? "none"}
        open={editing !== null}
        item={editing === "new" ? null : editing}
        clientId={clientId}
        loanId={loanId ?? null}
        onClose={() => setEditing(null)}
        onView={setViewer}
      />
      <PhotoViewer url={viewer} onClose={() => setViewer(null)} />
    </Card>
  );
}

function CollateralSheet({
  open,
  item,
  clientId,
  loanId,
  onClose,
  onView,
}: {
  open: boolean;
  item: Collateral | null;
  clientId: string;
  loanId: string | null;
  onClose: () => void;
  onView: (url: string) => void;
}) {
  const [description, setDescription] = useState(item?.description ?? "");
  const [value, setValue] = useState(item?.estimatedValue ?? 0);
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [photos, setPhotos] = useState<string[]>(item?.photos ?? []);
  const [busy, setBusy] = useState<string | null>(null);

  const save = async () => {
    setBusy("save");
    try {
      await collateralService.save({ id: item?.id, clientId, loanId: item?.loanId ?? loanId, description, estimatedValue: value, notes, photos });
      toast(item ? "Prenda actualizada" : "Prenda registrada");
      onClose();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  };

  const setStatus = async (status: CollateralStatus) => {
    if (!item) return;
    setBusy(status);
    try {
      await collateralService.setStatus(item.id, status);
      toast(`Prenda: ${COLLATERAL_STATUS_LABEL[status].toLowerCase()}`);
      onClose();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? "Prenda" : "Nueva prenda"}
      footer={
        <Button size="xl" className="w-full" loading={busy === "save"} disabled={!!busy && busy !== "save"} onClick={save}>
          Guardar
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="¿Qué dejó?">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ej: moto Yamaha placa ABC12D con papeles" />
        </Field>
        <Field label="Valor aproximado">
          <MoneyInput value={value} onChange={setValue} />
        </Field>
        <div>
          <p className="mb-2 text-sm font-semibold">Fotos</p>
          <div className="grid grid-cols-4 gap-2">
            {photos.map((k) => (
              <PhotoThumb key={k} fileKey={k} onOpen={onView} />
            ))}
            {photos.length < 8 && <AddPhotoButton folder="collaterals" label="Foto" onUploaded={(k) => setPhotos((p) => [...p, k])} />}
          </div>
        </div>
        <Field label="Notas">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Estado, accesorios, dónde está guardada…" />
        </Field>
        {item && (
          <div className="grid grid-cols-3 gap-2">
            {(["returned", "sold", "executed"] as CollateralStatus[]).map((s) => (
              <Button key={s} variant="outline" size="sm" loading={busy === s} disabled={(!!busy && busy !== s) || item.status === s} onClick={() => setStatus(s)}>
                {s === "returned" ? "Devolver" : s === "sold" ? "Vendida" : "Ejecutar"}
              </Button>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
