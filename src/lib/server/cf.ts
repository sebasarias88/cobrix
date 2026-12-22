import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

// Only the parts of the KV and R2 bindings that Cobrix uses (avoids pulling the full Workers types into the app).
interface KvBinding {
  put(key: string, value: ArrayBuffer, options?: { metadata?: Record<string, string> }): Promise<void>;
  getWithMetadata<M>(key: string, type: "arrayBuffer"): Promise<{ value: ArrayBuffer | null; metadata: M | null }>;
}
interface R2Binding {
  put(key: string, value: ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
}

/** Cloudflare bindings of this Worker (see wrangler.jsonc). */
export interface CobrixBindings {
  FILES_KV?: KvBinding;
  FILES_R2?: R2Binding;
}

export async function bindings(): Promise<CobrixBindings> {
  const { env } = await getCloudflareContext({ async: true });
  return env as unknown as CobrixBindings;
}

/**
 * Reads a server secret. In production they are Worker secrets (`wrangler secret put`);
 * in `pnpm dev` they come from .dev.vars. Never from .env.local, so they are never built into the bundle.
 */
export async function secret(name: "SUPABASE_SECRET_KEY" | "VAPID_PRIVATE_KEY" | "VAPID_SUBJECT" | "CRON_SECRET" | "FILES_SIGNING_KEY"): Promise<string> {
  const fromProcess = process.env[name];
  if (fromProcess) return fromProcess;
  const { env } = await getCloudflareContext({ async: true });
  return ((env as unknown as Record<string, unknown>)[name] as string | undefined) ?? "";
}
