"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ChevronRight, Lock, Mail } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { sessionService } from "@/lib/services";
import { ROLE_LABEL } from "@/lib/domain/permissions";
import { Logo } from "@/components/brand/Logo";
import { Avatar, Button, Field, Input } from "@/components/ui/primitives";
import { homeFor } from "@/components/layout/nav";
import { RouteRibbon } from "@/features/collect/RouteRibbon";

export default function LoginPage() {
  const users = useDb((s) => s.users);
  const routes = useDb((s) => s.routes);
  const org = useDb((s) => s.organization);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const enter = async (userId: string) => {
    setBusy(userId);
    await sessionService.login(userId);
    const u = users.find((x) => x.id === userId)!;
    router.replace(homeFor(u.role));
  };

  const owner = users.find((u) => u.role === "owner");
  const others = users.filter((u) => u.role !== "owner" && u.active);

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-surface p-12 lg:flex">
        <Logo size="lg" />
        <div className="max-w-lg">
          <h1 className="font-display text-5xl leading-[1.05] font-bold">Cada cuota, cada ruta y cada peso, en el bolsillo.</h1>
          <p className="mt-5 text-lg text-muted">
            Cobrix organiza tus préstamos, la ruta del cobrador y el cuadre de caja del día. Funciona en el celular, sin papeles ni cuadernos.
          </p>
        </div>
        <div className="rounded-3xl border border-line bg-bg/60 p-6">
          <p className="mb-4 text-sm text-muted">Ruta Norte esta mañana</p>
          <RouteRibbon
            stops={["paid", "paid", "paid", "partial", "paid", "missed", "paid", "pending", "pending", "pending", "pending", "pending"]}
            animate
          />
          <div className="mt-4 flex justify-between text-sm">
            <span className="text-muted">7 de 12 clientes visitados</span>
            <span className="amount font-semibold text-jade">$ 412.000 recaudado</span>
          </div>
        </div>
      </section>

      <section className="flex flex-col justify-center px-5 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <Logo size="lg" />
            <p className="mt-4 font-display text-2xl leading-tight font-bold">Cada cuota, cada ruta y cada peso, en el bolsillo.</p>
          </div>
          <h2 className="font-display text-2xl font-bold">Ingresar</h2>
          <p className="mt-1 text-sm text-muted">{org.name}</p>

          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (owner) enter(owner.id);
            }}
          >
            <Field label="Correo">
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" />
                <Input className="pl-10" defaultValue="carlos@elprogreso.co" type="email" autoComplete="email" />
              </div>
            </Field>
            <Field label="Contraseña">
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" />
                <Input className="pl-10" defaultValue="demo1234" type="password" autoComplete="current-password" />
              </div>
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={busy === owner?.id}>
              Ingresar como dueño
            </Button>
          </form>

          <div className="mt-8">
            <p className="mb-3 text-sm text-muted">O entra al demo como otro usuario</p>
            <div className="space-y-2">
              {others.map((u, i) => {
                const route = routes.find((r) => r.collectorId === u.id);
                return (
                  <motion.button
                    key={u.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.05 * i }}
                    onClick={() => enter(u.id)}
                    disabled={!!busy}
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
                    <ChevronRight className="size-4 text-faint" />
                  </motion.button>
                );
              })}
            </div>
          </div>
          <p className="mt-8 text-xs text-faint">Demo sin servidor: los datos se guardan solo en este dispositivo.</p>
        </div>
      </section>
    </div>
  );
}
