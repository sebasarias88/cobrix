"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, UserPlus } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { useData, useSingleRoute, useVisibleRoutes } from "@/lib/hooks";
import { loanService } from "@/lib/services";
import { SCORE_META, type LoanTermsInput } from "@/lib/domain/loan-math";
import type { InterestType, LoanFrequency } from "@/lib/domain/types";
import { cn, fullName, money, joinParts } from "@/lib/format";
import { Avatar, Badge, Button, Card, Field, Input, PageHeader, Textarea } from "@/components/ui/primitives";
import { toast, toastError } from "@/components/ui/overlay";
import { BackLink } from "@/components/ui/BackLink";
import { defaultTerms, LoanTermsEditor, QuotePanel, useQuote } from "@/features/loans/LoanTermsEditor";

function NewLoanInner() {
  const params = useSearchParams();
  const router = useRouter();
  const org = useDb((s) => s.organization);
  const { t, idx, today } = useData();
  const single = useSingleRoute();
  const routes = useVisibleRoutes();
  const [clientId, setClientId] = useState(params.get("client") ?? "");
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState<LoanTermsInput>(() =>
    defaultTerms(org, today, {
      principal: Number(params.get("principal")) || 300_000,
      ...(params.get("type") ? { interestType: params.get("type") as InterestType } : {}),
      ...(params.get("rate") ? { interestRate: Number(params.get("rate")) } : {}),
      ...(params.get("freq") ? { frequency: params.get("freq") as LoanFrequency } : {}),
      ...(params.get("n") ? { installmentsCount: Number(params.get("n")) } : {}),
    }),
  );
  const quote = useQuote(terms);

  const eligible = useMemo(() => {
    const allowed = new Set(routes.map((r) => r.id));
    return t.clients.filter((c) => allowed.has(c.routeId) && !idx.activeLoanByClient.has(c.id));
  }, [t.clients, idx, routes]);
  const client = idx.clientById.get(clientId);
  const score = client ? idx.scores.get(client.id) : undefined;
  const filtered = eligible.filter((c) => !query || fullName(c).toLowerCase().includes(query.toLowerCase()) || c.documentId.includes(query)).slice(0, 8);

  const submit = async () => {
    if (!client) return;
    setBusy(true);
    try {
      const loan = await loanService.create({ ...terms, clientId: client.id, notes });
      toast(`Préstamo ${loan.code} creado`);
      router.push(`/loans/${loan.id}?created=1`);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader back={<BackLink href="/loans" label="Préstamos" />} title="Nuevo préstamo" subtitle="Elige el cliente, ajusta las condiciones y confirma el desembolso." />
      <div className="grid gap-5 lg:grid-cols-[1fr_420px]">
        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 font-display font-semibold">Cliente</h2>
            {client ? (
              <div className="flex items-center gap-3 rounded-xl border border-jade/40 bg-jade-soft/40 p-3">
                <Avatar name={fullName(client)} color={idx.routeById.get(client.routeId)?.color} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{fullName(client)}</p>
                  <p className="text-sm text-muted">
                    {joinParts(client.neighborhood, single ? undefined : idx.routeById.get(client.routeId)?.name) || client.phone}
                  </p>
                </div>
                {score && <Badge tone={SCORE_META[score.score].tone}>{SCORE_META[score.score].label}</Badge>}
                <Button variant="ghost" size="sm" onClick={() => setClientId("")}>
                  Cambiar
                </Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" />
                  <Input className="pl-10" placeholder="Buscar por nombre o cédula" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                <div className="mt-2 divide-y divide-line">
                  {filtered.map((c) => (
                    <button key={c.id} onClick={() => !c.blocked && setClientId(c.id)} disabled={c.blocked} className={cn("flex w-full items-center gap-3 py-2.5 text-left", c.blocked && "opacity-50")}>
                      <Avatar name={fullName(c)} size="sm" color={idx.routeById.get(c.routeId)?.color} />
                      <span className="flex-1 text-sm font-semibold">{fullName(c)}</span>
                      {c.blocked ? <Badge tone="danger">Bloqueado</Badge> : <span className="text-xs text-muted">{c.neighborhood}</span>}
                    </button>
                  ))}
                  {filtered.length === 0 && <p className="py-4 text-center text-sm text-muted">No hay clientes sin préstamo activo con ese nombre.</p>}
                </div>
                <Link href="/clients/new" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-jade">
                  <UserPlus className="size-4" /> Registrar un cliente nuevo
                </Link>
                <p className="mt-1 text-xs text-faint">Los clientes con préstamo activo se renuevan desde su préstamo.</p>
              </>
            )}
          </Card>
          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 font-display font-semibold">Condiciones</h2>
            <LoanTermsEditor terms={terms} onChange={setTerms} />
            <Field label="Notas (opcional)" className="mt-4">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej: para surtir el negocio" />
            </Field>
          </Card>
        </div>
        <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          <QuotePanel quote={quote} principal={terms.principal} frequency={terms.frequency} />
          <Button size="xl" className="w-full" disabled={!client || !terms.principal} loading={busy} onClick={submit}>
            {client ? `Desembolsar ${money(terms.principal)}` : "Elige un cliente"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function NewLoanPage() {
  return (
    <Suspense>
      <NewLoanInner />
    </Suspense>
  );
}
