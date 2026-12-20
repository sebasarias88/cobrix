"use client";

import { CloudOff, RefreshCw, CloudUpload, AlertTriangle } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { cn } from "@/lib/format";

/** Tells the person whether everything is saved on the server, still uploading, or waiting for internet. */
export function SyncBadge({ className }: { className?: string }) {
  const online = useDb((s) => s.online);
  const pending = useDb((s) => s.outbox.length);
  const syncing = useDb((s) => s.syncing);
  const errors = useDb((s) => s.syncErrors.length);

  if (!online) {
    return (
      <span role="status" className={cn("inline-flex items-center gap-1.5 rounded-full bg-brass-soft px-2.5 py-1 text-xs font-semibold text-brass", className)}>
        <CloudOff className="size-3.5" aria-hidden="true" />
        Sin internet{pending ? ` · ${pending} por subir` : ""}
      </span>
    );
  }
  if (pending > 0 || syncing) {
    return (
      <span role="status" className={cn("inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted", className)}>
        {pending > 0 ? <CloudUpload className="size-3.5" aria-hidden="true" /> : <RefreshCw className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />}
        {pending > 0 ? `Subiendo ${pending}` : "Actualizando"}
      </span>
    );
  }
  if (errors > 0) {
    return (
      <span role="status" className={cn("inline-flex items-center gap-1.5 rounded-full bg-coral-soft px-2.5 py-1 text-xs font-semibold text-coral", className)}>
        <AlertTriangle className="size-3.5" aria-hidden="true" />
        {errors} sin guardar
      </span>
    );
  }
  return null;
}
