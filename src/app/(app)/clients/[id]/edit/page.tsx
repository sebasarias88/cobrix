"use client";

import { useParams } from "next/navigation";
import { useDb } from "@/lib/store/db";
import { ClientForm } from "@/features/clients/ClientForm";
import { EmptyState, PageHeader } from "@/components/ui/primitives";
import { BackLink } from "@/components/ui/BackLink";
import { fullName } from "@/lib/format";

export default function EditClientPage() {
  const { id } = useParams<{ id: string }>();
  const client = useDb((s) => s.clients.find((c) => c.id === id));
  if (!client) return <EmptyState title="Cliente no encontrado" />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={<BackLink href={`/clients/${id}`} label={fullName(client)} />} title="Editar cliente" />
      <ClientForm client={client} />
    </div>
  );
}
