"use client";

import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { useCurrentUser } from "@/lib/hooks";
import { sessionService } from "@/lib/services";
import { ROLE_LABEL } from "@/lib/domain/permissions";
import { Sheet, toast } from "@/components/ui/overlay";
import { Avatar } from "@/components/ui/primitives";
import { homeFor } from "./nav";
import { LogoutButton } from "./LogoutButton";

export function RoleSwitcher({ open, onClose }: { open: boolean; onClose: () => void }) {
  const users = useDb((s) => s.users);
  const routes = useDb((s) => s.routes);
  const me = useCurrentUser();
  const router = useRouter();

  return (
    <Sheet open={open} onClose={onClose} title="Ver la app como…" description="En el demo puedes cambiar de usuario para mostrar cada experiencia.">
      <div className="space-y-1.5">
        {users.filter((u) => u.active).map((u) => {
          const route = routes.find((r) => r.collectorId === u.id);
          return (
            <button
              key={u.id}
              onClick={async () => {
                await sessionService.login(u.id);
                onClose();
                toast(`Ahora ves la app como ${u.name}`, "info");
                router.push(homeFor(u.role));
              }}
              className="flex w-full items-center gap-3 rounded-2xl border border-line p-3 text-left hover:border-jade"
            >
              <Avatar name={u.name} color={u.avatarColor} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{u.name}</span>
                <span className="block text-sm text-muted">
                  {ROLE_LABEL[u.role]}
                  {route ? `, ${route.name}` : ""}
                </span>
              </span>
              {me?.id === u.id && <Check className="size-5 text-jade" />}
            </button>
          );
        })}
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <LogoutButton />
      </div>
    </Sheet>
  );
}
