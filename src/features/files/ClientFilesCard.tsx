"use client";

import { useState } from "react";
import { useDb } from "@/lib/store/db";
import { clientFileService, CLIENT_FILE_LABEL } from "@/lib/services";
import type { ClientFileKind } from "@/lib/domain/types";
import { Camera } from "lucide-react";
import { Button, Card, CardHeader } from "@/components/ui/primitives";
import { toast } from "@/components/ui/overlay";
import { AddPhotoButton, PhotoThumb, PhotoViewer } from "./Photos";

const SLOTS: ClientFileKind[] = ["id_front", "id_back", "photo", "house", "business", "contract"];

/** Client documents: ID card, photos of the client, the house or business, and the signed promissory note. */
export function ClientFilesCard({ clientId, canEdit }: { clientId: string; canEdit: boolean }) {
  const all = useDb((s) => s.clientFiles);
  const files = all.filter((f) => f.clientId === clientId);
  const [viewer, setViewer] = useState<string | null>(null);
  // With nothing saved yet, six empty slots are just noise: show one button until the person wants them.
  const [open, setOpen] = useState(false);
  const showSlots = files.length > 0 || open;

  return (
    <Card>
      <CardHeader
        title="Documentos y fotos"
        subtitle={showSlots ? "Solo los ve tu equipo; se guardan de forma privada" : "Cédula, fotos de la casa o el negocio, pagaré"}
        action={
          !showSlots && canEdit ? (
            <Button size="sm" variant="secondary" icon={<Camera className="size-4" />} onClick={() => setOpen(true)}>
              Agregar
            </Button>
          ) : undefined
        }
      />
      {!showSlots && <div className="pb-2" />}
      {showSlots && (
      <div className="grid grid-cols-3 gap-3 p-4 sm:px-5">
        {SLOTS.map((kind) => {
          const existing = files.filter((f) => f.kind === kind).at(-1);
          return (
            <div key={kind} className="min-w-0">
              {existing ? (
                <PhotoThumb fileKey={existing.fileKey} onOpen={setViewer} />
              ) : canEdit ? (
                <AddPhotoButton
                  folder="clients"
                  label="Agregar"
                  onUploaded={async (key) => {
                    await clientFileService.add(clientId, kind, key);
                    toast(`${CLIENT_FILE_LABEL[kind]} guardada`);
                  }}
                />
              ) : (
                <div className="aspect-square rounded-xl bg-surface-2" />
              )}
              <p className="mt-1 truncate text-xs text-muted">{CLIENT_FILE_LABEL[kind]}</p>
            </div>
          );
        })}
      </div>
      )}
      <PhotoViewer url={viewer} onClose={() => setViewer(null)} />
    </Card>
  );
}
