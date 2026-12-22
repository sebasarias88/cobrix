import { IS_DEMO } from "../config";
import { money } from "../format";
import { useDb, uid } from "../store/db";
import { insertRow, updateRow } from "../store/write";
import { accessToken } from "../supabase/client";
import type { CapitalMovement, ClientFile, ClientFileKind, Collateral, CollateralStatus } from "../domain/types";
import { audit, currentUser, latency, ServiceError } from "./base";

export const COLLATERAL_STATUS_LABEL: Record<CollateralStatus, string> = {
  held: "En custodia",
  returned: "Devuelta",
  sold: "Vendida",
  executed: "Ejecutada",
};

export const CLIENT_FILE_LABEL: Record<ClientFileKind, string> = {
  id_front: "Cédula (frente)",
  id_back: "Cédula (respaldo)",
  photo: "Foto del cliente",
  house: "Casa",
  business: "Negocio",
  contract: "Pagaré o contrato",
  signature: "Firma",
  other: "Otro",
};

const demoUrls = new Map<string, string>();

/**
 * Photos are private: the (already compressed) image goes to our own server, which stores it in
 * Cloudflare and returns its key. In the demo they stay in this phone's memory.
 */
export async function uploadImage(file: Blob, folder: "clients" | "collaterals"): Promise<string> {
  if (IS_DEMO) {
    const key = `${folder}/${new Date().toISOString().slice(0, 7)}/${uid()}.${file.type === "image/jpeg" ? "jpg" : "webp"}`;
    demoUrls.set(key, URL.createObjectURL(file));
    return key;
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) throw new ServiceError("Para subir fotos necesitas internet.");
  const token = await accessToken();
  const form = new FormData();
  form.append("folder", folder);
  form.append("file", file, file.type === "image/jpeg" ? "foto.jpg" : "foto.webp");
  const res = await fetch("/api/files/upload", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.key) throw new ServiceError(body.error ?? "No se pudo subir la foto. Revisa tu conexión.");
  return body.key as string;
}

const viewCache = new Map<string, { url: string; until: number }>();

/** Short-lived link to see a private photo. */
export async function imageUrl(key: string): Promise<string | null> {
  if (IS_DEMO) return demoUrls.get(key) ?? null;
  const hit = viewCache.get(key);
  if (hit && hit.until > Date.now()) return hit.url;
  const token = await accessToken();
  const res = await fetch(`/api/files/view-url?key=${encodeURIComponent(key)}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const { url } = await res.json();
  viewCache.set(key, { url, until: Date.now() + 8 * 60_000 });
  return url;
}

/** Shrinks a camera photo to at most 1600 px (WebP, or JPEG on iPhone) so it uploads fast on mobile data. */
export async function compressImage(file: File, maxSide = 1600, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  // Safari on iPhone cannot encode WebP (it silently returns PNG), so it falls back to JPEG.
  const webp = await encode("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await encode("image/jpeg");
  if (!jpeg) throw new Error("No se pudo procesar la imagen");
  return jpeg;
}

export const collateralService = {
  async save(input: Partial<Collateral> & { clientId: string; description: string }): Promise<Collateral> {
    await latency();
    if (!input.description.trim()) throw new ServiceError("Describe la prenda");
    const now = new Date().toISOString();
    if (input.id) {
      const { id, ...patch } = input;
      updateRow("collaterals", id, { ...patch, updatedAt: now });
      audit("collateral.update", id, `Actualizó la prenda "${input.description}"`);
      return useDb.getState().collaterals.find((c) => c.id === id)!;
    }
    const item: Collateral = {
      id: uid(), loanId: input.loanId ?? null, clientId: input.clientId, description: input.description.trim(),
      estimatedValue: Math.round(input.estimatedValue ?? 0), status: input.status ?? "held", photos: input.photos ?? [],
      notes: input.notes ?? "", createdAt: now, updatedAt: now,
    };
    insertRow("collaterals", item);
    audit("collateral.update", item.id, `Recibió prenda "${item.description}" (${money(item.estimatedValue)})`);
    return item;
  },

  async setStatus(id: string, status: CollateralStatus) {
    await latency();
    const item = useDb.getState().collaterals.find((c) => c.id === id);
    if (!item) throw new ServiceError("Prenda no encontrada");
    updateRow("collaterals", id, { status, updatedAt: new Date().toISOString() });
    audit("collateral.update", id, `Prenda "${item.description}": ${COLLATERAL_STATUS_LABEL[status].toLowerCase()}`);
  },
};

export const clientFileService = {
  async add(clientId: string, kind: ClientFileKind, fileKey: string, label = ""): Promise<ClientFile> {
    const file: ClientFile = { id: uid(), clientId, kind, fileKey, label, createdAt: new Date().toISOString() };
    insertRow("clientFiles", file);
    audit("file.upload", file.id, `Agregó ${CLIENT_FILE_LABEL[kind].toLowerCase()}`);
    return file;
  },
};

export const capitalService = {
  async add(input: { date: string; kind: CapitalMovement["kind"]; amount: number; note: string }): Promise<CapitalMovement> {
    await latency();
    if (input.amount <= 0) throw new ServiceError("El valor debe ser mayor a cero");
    const mov: CapitalMovement = { id: uid(), ...input, amount: Math.round(input.amount), createdBy: currentUser().id, createdAt: new Date().toISOString() };
    insertRow("capitalMovements", mov);
    audit("capital.create", mov.id, `${input.kind === "injection" ? "Metió" : "Sacó"} ${money(mov.amount)} de capital`);
    return mov;
  },
};
