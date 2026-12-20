"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Bell, Calculator, HandCoins, LayoutDashboard, Menu, Plus, Receipt, UserPlus, Users, Wallet, Landmark, Moon, Sun, SunMoon, Repeat } from "lucide-react";
import { useCurrentUser, useNotifications } from "@/lib/hooks";
import { useDb } from "@/lib/store/db";
import { sessionService } from "@/lib/services";
import { ROLE_LABEL } from "@/lib/domain/permissions";
import { cn } from "@/lib/format";
import { Logo } from "@/components/brand/Logo";
import { Avatar, IconButton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/overlay";
import { navFor } from "./nav";
import { RoleSwitcher } from "./RoleSwitcher";
import { ExpenseSheet } from "@/features/cash/ExpenseSheet";
import { showLocalNotification } from "@/lib/push";
import { IS_DEMO } from "@/lib/config";
import { SyncBadge } from "./SyncBadge";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const router = useRouter();
  const org = useDb((s) => s.organization);
  const theme = useDb((s) => s.theme);
  const { unread, items: notifications } = useNotifications();

  // Once a day, the first time the app opens, show a native notification with today's summary.
  useEffect(() => {
    const key = `cobrix-daily-${new Date().toISOString().slice(0, 10)}-${user?.id}`;
    const first = notifications.find((n) => n.kind === "due_today");
    if (!first) return;
    try {
      if (localStorage.getItem(key)) return;
      showLocalNotification(first.title, first.body, first.href).then((ok) => ok && localStorage.setItem(key, "1"));
    } catch {
      /* storage unavailable */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  const [quickOpen, setQuickOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);

  useEffect(() => setQuickOpen(false), [pathname]);

  if (!user) return null;
  const items = navFor(user.role);
  const isCollector = user.role === "collector";

  const bottom = isCollector
    ? [
        { href: "/collect", label: "Cobro", icon: HandCoins },
        { href: "/clients", label: "Clientes", icon: Users },
        null,
        { href: "/cash", label: "Caja", icon: Wallet },
        { href: "/more", label: "Más", icon: Menu },
      ]
    : [
        { href: "/dashboard", label: "Inicio", icon: LayoutDashboard },
        { href: "/collect", label: "Cobro", icon: HandCoins },
        null,
        { href: "/clients", label: "Clientes", icon: Users },
        { href: "/more", label: "Más", icon: Menu },
      ];

  const quickActions = [
    { label: "Nuevo préstamo", hint: "Desembolsar a un cliente", icon: Landmark, onClick: () => router.push("/loans/new") },
    { label: "Nuevo cliente", hint: "Registrar datos y ubicación", icon: UserPlus, onClick: () => router.push("/clients/new") },
    { label: "Registrar gasto", hint: "Gasolina, almuerzo, otros", icon: Receipt, onClick: () => { setQuickOpen(false); setExpenseOpen(true); } },
    { label: "Simular préstamo", hint: "Cuota, total y ganancia", icon: Calculator, onClick: () => router.push("/simulator") },
  ];

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="px-5 pt-6 pb-4">
          <Logo />
          <p className="mt-2 truncate text-xs text-muted">{org.name}</p>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {(["main", "manage", "system"] as const).map((g) => (
            <div key={g} className="mb-3 space-y-0.5 border-b border-line/60 pb-3 last:border-0">
              {items
                .filter((i) => i.group === g)
                .map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                        active ? "bg-jade-soft text-jade-strong" : "text-muted hover:bg-surface-2 hover:text-text",
                      )}
                    >
                      <item.icon className="size-[18px]" />
                      <span className="flex-1">{item.label}</span>
                      {item.href === "/notifications" && unread > 0 && (
                        <span className="rounded-full bg-coral px-1.5 text-[11px] font-bold text-white">{unread}</span>
                      )}
                    </Link>
                  );
                })}
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <button onClick={() => setSwitchOpen(true)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-surface-2">
            <Avatar name={user.name} color={user.avatarColor} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block text-xs text-muted">{ROLE_LABEL[user.role]}</span>
            </span>
            <Repeat className="size-4 text-faint" />
          </button>
        </div>
      </aside>

      {/* Top bar */}
      <header className="pt-safe sticky top-0 z-20 border-b border-line/70 bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 lg:px-8">
          <Link href={isCollector ? "/collect" : "/dashboard"} className="lg:hidden">
            <Logo size="sm" />
          </Link>
          <div className="flex-1" />
          {IS_DEMO ? (
            <span className="hidden rounded-full border border-brass/40 px-2.5 py-1 text-xs font-semibold text-brass sm:inline">Modo demo</span>
          ) : (
            <SyncBadge />
          )}
          <IconButton
            label={theme === "system" ? "Tema automático (toca para claro)" : theme === "light" ? "Tema claro (toca para oscuro)" : "Tema oscuro (toca para automático)"}
            onClick={() => sessionService.setTheme(theme === "system" ? "light" : theme === "light" ? "dark" : "system")}
          >
            {theme === "system" ? <SunMoon className="size-5" /> : theme === "light" ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </IconButton>
          <Link href="/notifications" aria-label="Notificaciones" className="relative inline-flex size-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-text">
            <Bell className="size-5" />
            {unread > 0 && (
              <span className="absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[10px] leading-4 font-bold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
          <button onClick={() => setSwitchOpen(true)} className="lg:hidden" aria-label={IS_DEMO ? "Cambiar usuario" : "Mi cuenta"}>
            <Avatar name={user.name} color={user.avatarColor} size="sm" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 pb-32 lg:px-8 lg:pb-12">
        <motion.div
          key={pathname}
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          {children}
        </motion.div>
      </main>

      {/* Mobile bottom navigation */}
      <nav aria-label="Principal" className="fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),12px)] z-30 lg:hidden">
        <div className="mx-auto grid h-[68px] max-w-md grid-cols-5 items-center rounded-[28px] border border-line bg-surface/95 px-1 shadow-card backdrop-blur-md">
          {bottom.map((item, i) => {
            if (!item) {
              return (
                <div key={`fab-${i}`} className="flex justify-center">
                  <button
                    onClick={() => setQuickOpen(true)}
                    aria-label="Acciones rápidas"
                    className="flex size-[52px] items-center justify-center rounded-full bg-lime text-on-lime shadow-md transition-transform active:scale-95"
                  >
                    <Plus className="size-6" strokeWidth={2.5} />
                  </button>
                </div>
              );
            }
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex flex-col items-center gap-0.5 text-[11px] font-semibold", active ? "text-text" : "text-faint")}
              >
                <span className={cn("relative flex h-8 w-12 items-center justify-center rounded-full transition-colors", active && "text-bg")}>
                  {active && (
                    <motion.span
                      layoutId="nav-pill"
                      className="absolute inset-0 rounded-full bg-text"
                      transition={{ type: "spring", stiffness: 520, damping: 36 }}
                    />
                  )}
                  <item.icon className="relative size-[20px]" />
                </span>
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <Sheet open={quickOpen} onClose={() => setQuickOpen(false)} title="¿Qué quieres hacer?">
        <div className="grid grid-cols-2 gap-3">
          {quickActions.map((a) => (
            <button key={a.label} onClick={a.onClick} className="flex flex-col items-start gap-3 rounded-2xl border border-line p-4 text-left hover:border-jade">
              <span className="flex size-10 items-center justify-center rounded-xl bg-jade-soft text-jade-strong">
                <a.icon className="size-5" />
              </span>
              <span>
                <span className="block font-semibold">{a.label}</span>
                <span className="block text-xs text-muted">{a.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </Sheet>

      <RoleSwitcher open={switchOpen} onClose={() => setSwitchOpen(false)} />
      <ExpenseSheet open={expenseOpen} onClose={() => setExpenseOpen(false)} />
    </div>
  );
}

