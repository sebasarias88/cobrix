"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ChevronRight, Lock, Mail } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { IS_DEMO } from "@/lib/config";
import { sessionService } from "@/lib/services";
import { ROLE_LABEL } from "@/lib/domain/permissions";
import { Logo } from "@/components/brand/Logo";
import { Avatar, Button, Field, Input } from "@/components/ui/primitives";
import { toastError } from "@/components/ui/overlay";
import { homeFor } from "@/components/layout/nav";
import { RouteRibbon } from "@/features/collect/RouteRibbon";

function LiveLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await sessionService.loginWithPassword(email, password);
          router.replace("/");
        } catch (err) {
          toastError(err);
          setBusy(false);
        }
      }}
    >
      <Field label="Correo">
        <div className="relative">
          <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          <Input className="pl-10" value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" required />
        </div>
      </Field>
      <Field label="Contraseña">
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          <Input className="pl-10" value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password" required />
        </div>
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={busy}>
        Ingresar
      </Button>
      <p className="text-xs text-faint">¿Olvidaste la contraseña? Pídele al administrador del sistema que te asigne una nueva.</p>
    </form>
  );
}

function DemoLogin() {
  const users = useDb((s) => s.users);
  const routes = useDb((s) => s.routes);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const enter = async (userId: string) => {
    setBusy(userId);
    await sessionService.login(userId);
    const u = users.find((x) => x.id === userId)!;
    router.replace(homeFor(u.role));
  };

  return (
    <div className="mt-6 space-y-2">
      {users
        .filter((u) => u.active)
        .map((u, i) => {
          const route = routes.find((r) => r.collectorId === u.id);
          return (
            <motion.button
              key={u.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 * i }}
              onClick={() => enter(u.id)}
              disabled={!!busy}
              aria-busy={busy === u.id}
              className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left transition-colors hover:border-jade"
            >
              <Avatar name={u.name} color={u.avatarColor} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{u.name}</span>
                <span className="block text-xs text-muted">
                  {ROLE_LABEL[u.role]}
                  {route ? ` de ${route.name}` : ""}
                </span>
              </span>
              <ChevronRight className="size-4 text-faint" aria-hidden="true" />
            </motion.button>
          );
        })}
      <p className="pt-4 text-xs text-faint">Demo sin servidor: los datos son de ejemplo y se guardan solo en este dispositivo.</p>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const session = useDb((s) => s.session);
  const org = useDb((s) => s.organization);

  useEffect(() => {
    if (session && !IS_DEMO) router.replace("/");
  }, [session, router]);

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#1a1c17] p-12 text-[#f2f4eb] lg:flex">
        <span className="inline-flex items-center gap-2">
          <svg viewBox="0 0 64 64" className="size-12" aria-hidden="true">
            <path d="M45 19.5A18 18 0 1 0 45 44.5" fill="none" stroke="#c6ff3d" strokeWidth="6" strokeLinecap="round" />
            <circle cx="45" cy="19.5" r="3.2" fill="#1a1c17" stroke="#c6ff3d" strokeWidth="2.4" />
            <circle cx="14" cy="32" r="4" fill="#f2f4eb" />
            <circle cx="45" cy="44.5" r="5.6" fill="#c6ff3d" />
            <circle cx="45" cy="44.5" r="2.2" fill="#1a1c17" />
          </svg>
          <span className="font-display text-4xl font-bold">cobrix</span>
        </span>
        <div className="max-w-lg">
          <h1 className="font-display text-5xl leading-[1.05] font-bold">Cada cuota, cada ruta y cada peso, en el bolsillo.</h1>
          <p className="mt-5 text-lg text-[#a3a898]">Préstamos, cobros del día, caja y ganancias. Desde el celular, sin libretas.</p>
        </div>
        <div className="rounded-3xl bg-[#c6ff3d] p-6 text-[#151713]">
          <p className="mb-4 text-sm font-medium">Ruta de esta mañana</p>
          <RouteRibbon stops={["paid", "paid", "paid", "partial", "paid", "missed", "paid", "pending", "pending", "pending", "pending", "pending"]} animate />
          <div className="mt-4 flex justify-between text-sm">
            <span>7 de 12 clientes visitados</span>
            <span className="amount font-semibold">$ 412.000 cobrado</span>
          </div>
        </div>
      </section>

      <section className="flex flex-col justify-center px-5 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <Logo size="lg" />
          </div>
          <h2 className="font-display text-3xl font-bold">Ingresar</h2>
          <p className="mt-1 text-sm text-muted">{IS_DEMO ? "Elige un usuario de ejemplo" : org.name || org.ownerName || "Tu cuenta de Cobrix"}</p>
          {IS_DEMO ? <DemoLogin /> : <LiveLogin />}
        </div>
      </section>
    </div>
  );
}
