import "server-only";
import { bindings, secret } from "./cf";
import { HttpError } from "./supabase";

/**
 * Private photos (ID cards, houses, promissory notes, collateral).
 * Stored in the Worker's own KV (or R2 if the account enables it). They are never public:
 * the app shows them through /api/files/raw links signed for 10 minutes.
 */

export const FILE_KEY = /^(clients|collaterals)\/\d{4}-\d{2}\/[0-9a-f-]{36}\.(webp|jpg)$/;
const MAX_BYTES = 3 * 1024 * 1024;
const LINK_SECONDS = 600;

/** Detects the real format from the first bytes (the type the browser declares can lie). */
function imageKind(buf: ArrayBuffer): "webp" | "jpg" | null {
  const b = new Uint8Array(buf.slice(0, 12));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

export const contentTypeOf = (key: string) => (key.endsWith(".jpg") ? "image/jpeg" : "image/webp");

export async function storeImage(folder: "clients" | "collaterals", file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new HttpError(413, "La foto es demasiado grande (máximo 3 MB)");
  const data = await file.arrayBuffer();
  const kind = imageKind(data);
  if (!kind) throw new HttpError(400, "El archivo no es una foto válida");
  const key = `${folder}/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${kind}`;
  const env = await bindings();
  if (env.FILES_R2) await env.FILES_R2.put(key, data, { httpMetadata: { contentType: contentTypeOf(key) } });
  else if (env.FILES_KV) await env.FILES_KV.put(key, data, { metadata: { type: contentTypeOf(key) } });
  else throw new HttpError(503, "El almacenamiento de fotos no está configurado");
  return key;
}

export async function readImage(key: string): Promise<ArrayBuffer | null> {
  const env = await bindings();
  if (env.FILES_R2) {
    const obj = await env.FILES_R2.get(key);
    if (obj) return obj.arrayBuffer();
  }
  if (env.FILES_KV) {
    const { value } = await env.FILES_KV.getWithMetadata(key, "arrayBuffer");
    if (value) return value;
  }
  return null;
}

// ---------- Signed links ----------

const enc = new TextEncoder();
const b64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function hmac(message: string) {
  const signingKey = await secret("FILES_SIGNING_KEY");
  if (!signingKey) throw new HttpError(500, "Falta el secreto FILES_SIGNING_KEY");
  const key = await crypto.subtle.importKey("raw", enc.encode(signingKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

/** A link to one photo that works for 10 minutes, even inside an <img> (which cannot send the login token). */
export async function signedUrl(key: string) {
  const exp = Math.floor(Date.now() / 1000) + LINK_SECONDS;
  const sig = await hmac(`${key}.${exp}`);
  return `/api/files/raw?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
}

export async function verifySignature(key: string, exp: string, sig: string) {
  if (!FILE_KEY.test(key) || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  const expected = await hmac(`${key}.${exp}`);
  // Constant-time comparison.
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}
