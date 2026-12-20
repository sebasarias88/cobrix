"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/lib/hooks";
import { useDb } from "@/lib/store/db";
import { IS_DEMO } from "@/lib/config";
import { pullAll } from "@/lib/sync/engine";
import { AppShell } from "@/components/layout/AppShell";
import { LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/primitives";

export default function AppLayout({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const session = useDb((s) => s.session);
  const syncing = useDb((s) => s.syncing);
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!session) router.replace("/login");
  }, [session, router]);

  if (!session) return null;
  if (!user) {
    // Signed in but this phone has not downloaded the data yet (first time on this device).
    if (IS_DEMO) return null;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center" aria-busy="true">
        <LogoMark className="size-14 motion-safe:animate-pulse" />
        <p role="status" className="text-sm text-muted">
          {syncing || retrying ? "Descargando tus datos…" : "No pudimos descargar tus datos. Revisa la conexión."}
        </p>
        {!syncing && !retrying && (
          <Button
            variant="secondary"
            onClick={async () => {
              setRetrying(true);
              await pullAll().catch(() => undefined);
              setRetrying(false);
            }}
          >
            Reintentar
          </Button>
        )}
      </div>
    );
  }
  return <AppShell>{children}</AppShell>;
}
