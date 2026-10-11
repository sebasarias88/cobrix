import type { Client, Loan, Organization, Payment } from "../domain/types";
import { FREQUENCY_LABEL, type LoanState } from "../domain/loan-math";
import { dateTime, day, fullName, money } from "../format";

const INK: [number, number, number] = [13, 27, 42];
const JADE: [number, number, number] = [15, 159, 131];
const MUTED: [number, number, number] = [91, 107, 122];

async function newDoc() {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  return { doc, autoTable };
}

function header(doc: import("jspdf").jsPDF, org: Organization, title: string, subtitle: string) {
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(...INK);
  doc.rect(0, 0, w, 74, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(org.name, 40, 34);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`${org.city}  |  Tel. ${org.phone}`, 40, 52);
  doc.setTextColor(46, 196, 166);
  doc.setFont("helvetica", "bold");
  doc.text("cobrix", w - 40, 34, { align: "right" });
  doc.setTextColor(...INK);
  doc.setFontSize(18);
  doc.text(title, 40, 112);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(subtitle, 40, 130);
}

function footer(doc: import("jspdf").jsPDF) {
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const h = doc.internal.pageSize.getHeight();
    doc.text(`Generado con Cobrix el ${dateTime(new Date().toISOString())}`, 40, h - 24);
    doc.text(`Página ${i} de ${pages}`, doc.internal.pageSize.getWidth() - 40, h - 24, { align: "right" });
  }
}

export async function downloadLoanPlanPdf(input: { org: Organization; client: Client; loan: Loan; state: LoanState; payments: Payment[] }) {
  const { org, client, loan, state, payments } = input;
  const { doc, autoTable } = await newDoc();
  header(doc, org, `Plan de pagos ${loan.code}`, `${fullName(client)}  |  C.C. ${client.documentId}  |  ${client.address}, ${client.neighborhood}`);

  autoTable(doc, {
    startY: 148,
    theme: "plain",
    styles: { fontSize: 10, cellPadding: 4 },
    columnStyles: { 0: { textColor: MUTED }, 2: { textColor: MUTED } },
    body: [
      ["Monto prestado", money(loan.principal), "Fecha de desembolso", day(loan.startDate)],
      ["Interés", `${loan.interestRate}%`, "Frecuencia", FREQUENCY_LABEL[loan.frequency]],
      ["Total a pagar", money(loan.totalAmount), "Número de cuotas", String(loan.installmentsCount)],
      ["Valor de la cuota", money(loan.installmentAmount), "Saldo actual", money(state.balance)],
    ],
  });

  // Mark each installment with FIFO coverage.
  let remaining = state.paid;
  const today = new Date().toISOString().slice(0, 10);
  const rows = loan.schedule.map((s) => {
    const covered = Math.min(s.amount, remaining);
    remaining -= covered;
    const status = covered >= s.amount ? "Pagada" : covered > 0 ? `Abono ${money(covered)}` : s.dueDate < today ? "Vencida" : "Pendiente";
    return [String(s.number), day(s.dueDate, "EEE d MMM yyyy"), money(s.amount), status];
  });

  autoTable(doc, {
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16,
    head: [["#", "Fecha", "Valor", "Estado"]],
    body: rows,
    headStyles: { fillColor: JADE, textColor: 255 },
    styles: { fontSize: 9 },
    columnStyles: { 0: { cellWidth: 30 }, 2: { halign: "right" } },
    didParseCell: (d) => {
      if (d.section === "body" && d.column.index === 3 && String(d.cell.raw).startsWith("Vencida")) d.cell.styles.textColor = [217, 73, 58];
    },
  });

  const valid = payments.filter((p) => !p.voided).sort((a, b) => a.paidAt.localeCompare(b.paidAt));
  if (valid.length) {
    autoTable(doc, {
      startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20,
      head: [["Recibo", "Fecha", "Valor"]],
      body: valid.map((p) => [`#${p.receiptNo}`, dateTime(p.paidAt), money(p.amount)]),
      headStyles: { fillColor: INK, textColor: 255 },
      styles: { fontSize: 9 },
      columnStyles: { 2: { halign: "right" } },
    });
  }

  const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 60;
  if (y < doc.internal.pageSize.getHeight() - 80) {
    doc.setDrawColor(...MUTED);
    doc.line(40, y, 240, y);
    doc.line(320, y, 520, y);
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text("Firma del cliente", 40, y + 14);
    doc.text("Firma del prestamista", 320, y + 14);
  }
  footer(doc);
  doc.save(`plan-de-pagos-${loan.code}.pdf`);
}

export interface PdfTable {
  title: string;
  head: string[];
  body: (string | number)[][];
  alignRight?: number[];
}

export async function downloadReportPdf(input: { org: Organization; title: string; subtitle: string; kpis: [string, string][]; tables: PdfTable[]; filename: string }) {
  const { doc, autoTable } = await newDoc();
  header(doc, input.org, input.title, input.subtitle);

  const kpiRows: string[][] = [];
  for (let i = 0; i < input.kpis.length; i += 2) {
    kpiRows.push([input.kpis[i][0], input.kpis[i][1], input.kpis[i + 1]?.[0] ?? "", input.kpis[i + 1]?.[1] ?? ""]);
  }
  autoTable(doc, {
    startY: 148,
    theme: "plain",
    styles: { fontSize: 10, cellPadding: 4 },
    columnStyles: { 0: { textColor: MUTED }, 1: { fontStyle: "bold" }, 2: { textColor: MUTED }, 3: { fontStyle: "bold" } },
    body: kpiRows,
  });

  for (const t of input.tables) {
    const startY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 28;
    doc.setFontSize(12);
    doc.setTextColor(...INK);
    doc.setFont("helvetica", "bold");
    doc.text(t.title, 40, startY - 8);
    doc.setFont("helvetica", "normal");
    autoTable(doc, {
      startY,
      head: [t.head],
      body: t.body.map((r) => r.map(String)),
      headStyles: { fillColor: JADE, textColor: 255 },
      styles: { fontSize: 8.5 },
      columnStyles: Object.fromEntries((t.alignRight ?? []).map((i) => [i, { halign: "right" as const }])),
    });
  }
  footer(doc);
  doc.save(input.filename);
}
