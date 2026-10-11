"use client";

import Link from "next/link";
import { useState } from "react";
import { Landmark } from "lucide-react";
import { useDb } from "@/lib/store/db";
import { useCurrentUser, useToday } from "@/lib/hooks";
import { can } from "@/lib/domain/permissions";
import type { LoanTermsInput } from "@/lib/domain/loan-math";
import { Button, Card, PageHeader } from "@/components/ui/primitives";
import { LoanTermsEditor, QuotePanel, useQuote } from "@/features/loans/LoanTermsEditor";

export default function SimulatorPage() {
  const org = useDb((s) => s.organization);
  const today = useToday();
  const user = useCurrentUser();
  const [terms, setTerms] = useState<LoanTermsInput>({
    principal: 500_000,
    interestRate: org.defaultInterestRate,
    frequency: org.defaultFrequency,
    installmentsCount: org.defaultInstallments,
    startDate: today,
    skipSundays: org.skipSundays,
    skipHolidays: org.skipHolidays,
  });
  const quote = useQuote(terms);
  const qs = new URLSearchParams({
    principal: String(terms.principal),
    rate: String(terms.interestRate),
    freq: terms.frequency,
    n: String(terms.installmentsCount),
  });

  return (
    <div>
      <PageHeader title="Simulador de préstamos" subtitle="Muéstrale al cliente cuánto paga por cuota antes de prestarle." />
      <div className="grid gap-5 lg:grid-cols-[1fr_420px]">
        <Card className="p-4 sm:p-5">
          <LoanTermsEditor terms={terms} onChange={setTerms} />
        </Card>
        <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          <QuotePanel quote={quote} principal={terms.principal} frequency={terms.frequency} />
          {can(user, "loans.create") && (
            <Link href={`/loans/new?${qs.toString()}`}>
              <Button size="lg" className="w-full" icon={<Landmark className="size-5" />} disabled={!terms.principal}>
                Crear préstamo con estas condiciones
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
