"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Bell, BellRing, CalendarClock, CheckCheck, HandCoins, RefreshCcw, ShieldAlert, Wallet } from "lucide-react";
import { useNotifications } from "@/lib/hooks";
import { notificationService } from "@/lib/services";
import type { NotificationKind } from "@/lib/domain/notifications";
import { isIos, isStandalone, notificationPermission, requestNotificationPermission, showLocalNotification, subscribeToPush } from "@/lib/push";
import { ago, cn } from "@/lib/format";
import { Button, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { toast } from "@/components/ui/overlay";

const ICON: Record<NotificationKind, typeof Bell> = {
  due_today: HandCoins,
  overdue: AlertTriangle,
  promise: CalendarClock,
  renewal: RefreshCcw,
  cash_pending: Wallet,
  cash_difference: Wallet,
  voided: ShieldAlert,
};

const TONE = {
  info: "bg-sky-soft text-sky",
  warning: "bg-brass-soft text-brass",
  danger: "bg-coral-soft text-coral",
  success: "bg-jade-soft text-jade-strong",
};

export default function NotificationsPage() {
  const { items, unread } = useNotifications();
  const router = useRouter();
  const [permission, setPermission] = useState<string>("default");
  useEffect(() => setPermission(notificationPermission()), []);

  const test = async () => {
    const first = items.find((n) => n.kind === "due_today") ?? items[0];
    const ok = await showLocalNotification(first?.title ?? "Cobrix", first?.body ?? "Todo al día por ahora.", first?.href ?? "/notifications");
    if (!ok) toast("Activa los permisos de notificación primero", "error");
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notificaciones"
        subtitle={unread ? `${unread} sin leer` : "Estás al día"}
        actions={
          unread > 0 && (
            <Button variant="ghost" icon={<CheckCheck className="size-4" />} onClick={() => notificationService.markRead(items.map((n) => n.id))}>
              Marcar todas como leídas
            </Button>
          )
        }
      />

      <Card className="mb-5 flex flex-wrap items-center gap-4 p-4 sm:p-5">
        <span className="flex size-11 items-center justify-center rounded-xl bg-jade-soft text-jade-strong">
          <BellRing className="size-5" />
        </span>
        <div className="min-w-48 flex-1">
          <p className="font-semibold">Avisos en este celular</p>
          <p className="text-sm text-muted">
            {permission === "granted"
              ? "Activadas. Cada mañana te avisamos los cobros del día."
              : permission === "denied"
                ? "Bloqueadas. Actívalas desde los ajustes del navegador."
                : permission === "unsupported"
                  ? isIos() && !isStandalone()
                    ? "En iPhone, primero agrega Cobrix a la pantalla de inicio (Compartir, Agregar a inicio)."
                    : "Este navegador no soporta notificaciones."
                  : "Recibe los cobros del día, clientes en mora y cuadres pendientes como cualquier app."}
          </p>
        </div>
        {permission === "granted" ? (
          <Button variant="outline" onClick={() => { subscribeToPush().catch(() => undefined); test(); }}>Probar aviso</Button>
        ) : permission === "default" ? (
          <Button
            onClick={async () => {
              const p = await requestNotificationPermission();
              setPermission(p);
              if (p === "granted") {
                subscribeToPush().catch(() => undefined);
                toast("Notificaciones activadas");
                setTimeout(test, 600);
              }
            }}
          >
            Activar
          </Button>
        ) : null}
      </Card>

      {items.length === 0 ? (
        <EmptyState icon={<Bell className="size-6" />} title="Sin novedades" description="Aquí verás los cobros del día, clientes en mora y alertas de caja." />
      ) : (
        <Card className="stagger divide-y divide-line overflow-hidden">
          {items.map((n) => {
            const Icon = ICON[n.kind];
            return (
              <button
                key={n.id}
                onClick={() => {
                  notificationService.markRead([n.id]);
                  router.push(n.href);
                }}
                className={cn("flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-2/60", !n.read && "bg-jade-soft/20")}
              >
                <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", TONE[n.tone])}>
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-sm", n.read ? "font-medium" : "font-bold")}>{n.title}</span>
                  <span className="block text-sm text-muted">{n.body}</span>
                  <span className="mt-0.5 block text-xs text-faint">{ago(n.at)}</span>
                </span>
                {!n.read && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-jade" aria-label="Sin leer" />}
              </button>
            );
          })}
        </Card>
      )}
    </div>
  );
}
