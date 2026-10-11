import { downloadBlob } from "./download";

export interface SheetColumn {
  header: string;
  key: string;
  width?: number;
  type?: "money" | "number" | "date" | "text" | "percent";
}

export interface SheetSpec {
  name: string;
  columns: SheetColumn[];
  rows: Record<string, string | number | boolean | null | undefined>[];
}

export async function downloadWorkbook(filename: string, sheets: SheetSpec[], meta?: { title: string; subtitle: string }) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Cobrix";
  wb.created = new Date();

  for (const spec of sheets) {
    const ws = wb.addWorksheet(spec.name.slice(0, 31), { views: [{ state: "frozen", ySplit: meta ? 4 : 1 }] });
    if (meta) {
      ws.addRow([meta.title]).font = { bold: true, size: 14 };
      ws.addRow([meta.subtitle]).font = { color: { argb: "FF5B6B7A" } };
      ws.addRow([]);
    }
    const headerRow = ws.addRow(spec.columns.map((c) => c.header));
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F9F83" } };
      cell.alignment = { vertical: "middle" };
    });
    for (const r of spec.rows) ws.addRow(spec.columns.map((c) => r[c.key] ?? ""));
    spec.columns.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = c.width ?? Math.max(12, c.header.length + 2);
      if (c.type === "money") col.numFmt = '"$"#,##0';
      if (c.type === "number") col.numFmt = "#,##0";
      if (c.type === "percent") col.numFmt = "0.0%";
    });
    ws.autoFilter = { from: { row: meta ? 4 : 1, column: 1 }, to: { row: meta ? 4 : 1, column: spec.columns.length } };
  }

  const buffer = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}

export function downloadCsv(filename: string, spec: SheetSpec) {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [spec.columns.map((c) => esc(c.header)).join(","), ...spec.rows.map((r) => spec.columns.map((c) => esc(r[c.key])).join(","))];
  downloadBlob(new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" }), filename);
}
