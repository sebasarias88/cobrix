"use client";

import { ClientForm } from "@/features/clients/ClientForm";
import { PageHeader } from "@/components/ui/primitives";
import { BackLink } from "@/components/ui/BackLink";

export default function NewClientPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={<BackLink href="/clients" label="Clientes" />} title="Nuevo cliente" subtitle="Registra los datos antes de hacer el primer préstamo." />
      <ClientForm />
    </div>
  );
}
