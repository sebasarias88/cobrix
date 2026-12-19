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
import { IS_DEMO } from "@/lib/config";
import { SyncBadge } from "./SyncBadge";
import { dateTime } from "@/lib/format";

function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useCurrentUser();
  const lastSyncAt = useDb((s) => s.lastSyncAt);
  const errors = useDb((s) => s.syncErrors);
  if (!me) return null;
  return (
    <Sheet open={open} onClose={onClose} title="Mi cuenta">
      <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
        <Avatar name={me.name} color={me.avatarColor} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{me.name}</span>
          <span className="block text-sm text-muted">{ROLE_LABEL[me.role]}</span>
        </span>
        <SyncBadge />
      </div>
      <p className="mt-3 text-xs text-muted">{lastSyncAt ? `Datos actualizados: ${dateTime(lastSyncAt)}` : "Aún no se han descargado datos."}</p>
      {errors.length > 0 && (
        <div className="mt-3 rounded-xl bg-coral-soft p-3 text-xs text-coral">
          <p className="font-semibold">Algunos cambios no se pudieron guardar en el servidor:</p>
          <ul className="mt-1 list-disc pl-4">
            {errors.slice(0, 5).map((e) => (
              <li key={e.at + e.message}>{e.message}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 border-t border-line pt-3">
        <LogoutButton />
      </div>
    </Sheet>
  );
}

export function RoleSwitcher({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!IS_DEMO) return <AccountSheet open={open} onClose={onClose} />;
  return <DemoSwitcher open={open} onClose={onClose} />;
}

function DemoSwitcher({ open, onClose }: { open: boolean; onClose: () => void }) {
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
