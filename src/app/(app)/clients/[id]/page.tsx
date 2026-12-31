"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Ban, Landmark, MapPinned, Pencil, Phone, RefreshCcw, ShieldCheck, UserRound } from "lucide-react";
import { useCurrentUser, useData, useSingleRoute } from "@/lib/hooks";
import { SCORE_META } from "@/lib/domain/loan-math";
import { can } from "@/lib/domain/permissions";
import { clientService } from "@/lib/services";
import { VISIT_RESULT_LABEL } from "@/lib/services/payments";
import { cn, dateTime, day, fullName, money, moneyShort, pct, phoneForWhatsApp, joinParts } from "@/lib/format";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, KeyValue, Segmented } from "@/components/ui/primitives";
import { toast, toastError } from "@/components/ui/overlay";
import { BackLink } from "@/components/ui/BackLink";
import { MapView } from "@/components/map/MapView";
import { ClientFilesCard } from "@/features/files/ClientFilesCard";
import { CollateralCard } from "@/features/files/CollateralCard";
import { LoanCard, PaymentList } from "@/features/loans/LoanBits";
import { WhatsAppIcon } from "@/features/collect/PaymentSheets";

type Tab = "summary" | "loans" | "payments" | "visits";

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, idx } = useData();
  const single = useSingleRoute();
  const user = useCurrentUser();
  const [tab, setTab] = useState<Tab>("summary");

  const client = idx.clientById.get(id);
  const loans = useMemo(() => [...(idx.loansByClient.get(id) ?? [])].sort((a, b) => b.startDate.localeCompare(a.startDate)), [idx, id]);
  const payments = useMemo(() => t.payments.filter((p) => p.clientId === id), [t.payments, id]);
  const visits = useMemo(() => [...(idx.visitsByClient.get(id) ?? [])].sort((a, b) => b.visitedAt.localeCompare(a.visitedAt)), [idx, id]);

  if (!client) return <EmptyState title="Cliente no encontrado" action={<Link href="/clients"><Button>Volver a clientes</Button></Link>} />;

  const route = idx.routeById.get(client.routeId);
  const active = idx.activeLoanByClient.get(client.id);
  const activeState = active ? idx.loanStates.get(active.id) : undefined;
  const score = idx.scores.get(client.id);
  const scoreMeta = score ? SCORE_META[score.score] : null;
  const totalBorrowed = loans.filter((l) => l.status !== "cancelled").reduce((s, l) => s + l.principal, 0);
  const totalPaid = payments.filter((p) => !p.voided).reduce((s, p) => s + p.amount, 0);
  const scoreTone = score?.score === "green" ? "text-jade" : score?.score === "yellow" ? "text-brass" : score?.score === "red" ? "text-coral" : "text-sky";

  return (
    <div>
      <BackLink href="/clients" label="Clientes" />
      <div className="mb-5 flex flex-wrap items-start gap-4">
        <Avatar name={fullName(client)} color={route?.color} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-bold sm:text-3xl">{fullName(client)}</h1>
          <p className="text-sm text-muted">
            {joinParts(
              client.documentId ? `C.C. ${Number(client.documentId).toLocaleString("es-CO")}` : "",
              client.occupation ? `${client.occupation}${client.businessName ? ` en ${client.businessName}` : ""}` : client.businessName,
            ) || "Sin cédula ni ocupación"}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {route && !single && (
              <Badge>
                <span className="size-2 rounded-full" style={{ background: route.color }} /> {route.name}
              </Badge>
            )}
            {scoreMeta && <Badge tone={scoreMeta.tone} dot>Cliente {scoreMeta.label.toLowerCase()}</Badge>}
            {client.blocked && <Badge tone="danger">Bloqueado para préstamos</Badge>}
          </div>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {active ? (
            can(user, "loans.create") && (
              <Link href={`/loans/${active.id}?renew=1`} className="flex-1 sm:flex-none">
                <Button className="w-full" icon={<RefreshCcw className="size-4" />} disabled={client.blocked}>Renovar</Button>
              </Link>
            )
          ) : (
            can(user, "loans.create") && (
              <Link href={`/loans/new?client=${client.id}`} className="flex-1 sm:flex-none">
                <Button className="w-full" icon={<Landmark className="size-4" />} disabled={client.blocked}>Nuevo préstamo</Button>
              </Link>
            )
          )}
          {client.phone.trim() && (
            <>
              <a href={`tel:${client.phone.replace(/\s/g, "")}`}>
                <Button variant="secondary" aria-label="Llamar"><Phone className="size-4" /></Button>
              </a>
              <a href={`https://wa.me/${phoneForWhatsApp(client.phone)}`} target="_blank" rel="noreferrer">
                <Button variant="secondary" aria-label="WhatsApp"><WhatsAppIcon className="size-4" /></Button>
              </a>
            </>
          )}
          {can(user, "clients.edit") && (
            <Link href={`/clients/${client.id}/edit`}>
              <Button variant="secondary" aria-label="Editar"><Pencil className="size-4" /></Button>
            </Link>
          )}
        </div>
      </div>

      <Segmented
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: "summary", label: "Resumen" },
          { value: "loans", label: `Préstamos ${loans.length}` },
          { value: "payments", label: `Pagos ${payments.length}` },
          { value: "visits", label: `Visitas ${visits.length}` },
        ]}
      />

      {tab === "summary" && (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            {active && activeState ? (
              <div>
                <p className="mb-2 text-sm font-medium text-muted">Préstamo activo</p>
                <LoanCard loan={active} state={activeState} />
              </div>
            ) : (
              <Card className="p-5 text-center">
                <p className="font-semibold">Sin préstamo activo</p>
                <p className="mt-1 text-sm text-muted">{client.blocked ? "Desbloquéalo para poder prestarle." : "Puedes hacerle un nuevo préstamo."}</p>
              </Card>
            )}

            {score && scoreMeta && (
              <Card className="p-4 sm:p-5">
                <div className="flex items-center gap-4">
                  <div className="relative size-20 shrink-0">
                    <svg viewBox="0 0 36 36" className="size-20 -rotate-90">
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--line)" strokeWidth="3" />
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" className={scoreTone} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(score.points / 100) * 97.4} 97.4`} />
                    </svg>
                    <span className="amount absolute inset-0 flex items-center justify-center text-xl font-bold">{score.points}</span>
                  </div>
                  <div>
                    <p className="flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className={cn("size-4", scoreTone)} /> Puntaje Cobrix: {scoreMeta.label}
                    </p>
                    <p className="mt-1 text-sm text-muted">{scoreMeta.hint}</p>
                    <p className="mt-1 text-xs text-faint">
                      {pct(score.onTimeRate * 100, 0)} de cuotas a tiempo, {score.avgDaysLate.toFixed(1)} días de atraso promedio, {score.evaluatedInstallments} cuotas evaluadas
                    </p>
                  </div>
                </div>
              </Card>
            )}

            <div className="grid grid-cols-3 gap-3">
              <Card className="p-3.5">
                <p className="text-xs text-muted">Préstamos</p>
                <p className="amount text-xl font-bold">{loans.filter((l) => l.status !== "cancelled").length}</p>
              </Card>
              <Card className="p-3.5">
                <p className="text-xs text-muted">Total prestado</p>
                <p className="amount text-xl font-bold">{moneyShort(totalBorrowed)}</p>
              </Card>
              <Card className="p-3.5">
                <p className="text-xs text-muted">Total pagado</p>
                <p className="amount text-xl font-bold">{moneyShort(totalPaid)}</p>
              </Card>
            </div>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader title="Contacto y dirección" />
              <div className="divide-y divide-line px-4 pb-2 sm:px-5">
                <KeyValue label="Celular" value={client.phone || "Sin dato"} />
                <KeyValue label="Dirección" value={client.address || "Sin dato"} />
                <KeyValue label="Barrio" value={joinParts(client.neighborhood, client.city) || "Sin dato"} />
                <KeyValue label="Cliente desde" value={day(client.createdAt.slice(0, 10))} />
              </div>
              {client.location && (
                <div className="p-3 pt-1">
                  <MapView height={180} markers={[{ id: client.id, position: client.location, color: route?.color ?? "#7cb518", size: 10 }]} />
                  <a className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-jade" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${client.location.lat},${client.location.lng}`}>
                    <MapPinned className="size-4" /> Cómo llegar
                  </a>
                </div>
              )}
            </Card>
            <Card>
              <CardHeader title="Referencias" />
              <div className="space-y-3 px-4 pt-2 pb-4 sm:px-5">
                {[client.reference && { ...client.reference, kind: "Referencia" }, client.guarantor && { ...client.guarantor, kind: "Fiador" }]
                  .filter(Boolean)
                  .map((r) => r && (
                    <div key={r.kind} className="flex items-center gap-3">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-surface-2 text-muted"><UserRound className="size-4" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{r.name}</p>
                        <p className="text-xs text-muted">{r.kind}, {r.relationship}, {r.phone}</p>
                      </div>
                    </div>
                  ))}
                {!client.reference && !client.guarantor && <p className="text-sm text-muted">Sin referencias registradas.</p>}
                {client.notes && <p className="rounded-xl bg-sky-soft px-3 py-2 text-sm text-sky">{client.notes}</p>}
              </div>
            </Card>
            <ClientFilesCard clientId={client.id} canEdit={can(user, "clients.edit") || can(user, "payments.create")} />
            <CollateralCard clientId={client.id} canEdit={can(user, "payments.create")} />
            {can(user, "clients.edit") && (
              <Button
                variant="ghost"
                className={cn("w-full", client.blocked ? "text-jade" : "text-coral")}
                icon={<Ban className="size-4" />}
                onClick={async () => {
                  try {
                    await clientService.update(client.id, { blocked: !client.blocked });
                    toast(client.blocked ? "Cliente desbloqueado" : "Cliente bloqueado para nuevos préstamos", "info");
                  } catch (e) {
                    toastError(e);
                  }
                }}
              >
                {client.blocked ? "Desbloquear cliente" : "Bloquear para nuevos préstamos"}
              </Button>
            )}
          </div>
        </div>
      )}

      {tab === "loans" && (
        <div className="grid gap-3 md:grid-cols-2">
          {loans.map((l) => (
            <LoanCard key={l.id} loan={l} state={idx.loanStates.get(l.id)!} />
          ))}
          {!loans.length && <EmptyState title="Sin préstamos" description="Este cliente aún no tiene préstamos." />}
        </div>
      )}

      {tab === "payments" && (
        <Card className="px-4 sm:px-5">
          <PaymentList payments={payments} showLoan />
        </Card>
      )}

      {tab === "visits" && (
        <Card className="divide-y divide-line px-4 sm:px-5">
          {visits.length === 0 && <p className="py-8 text-center text-sm text-muted">Sin visitas fallidas registradas.</p>}
          {visits.map((v) => (
            <div key={v.id} className="flex items-center gap-3 py-3">
              <Badge tone={v.result === "promise" ? "info" : "danger"}>{VISIT_RESULT_LABEL[v.result]}</Badge>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{v.note || "Sin nota"}</p>
                <p className="text-xs text-muted">
                  {dateTime(v.visitedAt)}, {idx.userById.get(v.collectorId)?.name}
                  {v.promiseDate ? `, promete pagar el ${day(v.promiseDate)}` : ""}
                </p>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
