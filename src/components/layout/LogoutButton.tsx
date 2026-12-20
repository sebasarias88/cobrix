"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { sessionService } from "@/lib/services";
import { toastError } from "@/components/ui/overlay";
import { Spinner } from "@/components/ui/primitives";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      aria-busy={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await sessionService.logout();
          router.replace("/login");
        } catch (e) {
          toastError(e);
        } finally {
          setBusy(false);
        }
      }}
      className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-coral hover:bg-coral-soft"
    >
      {busy ? <Spinner className="size-5" /> : <LogOut className="size-5" />} Cerrar sesión
    </button>
  );
}
