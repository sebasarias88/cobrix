import type { InterestType, LoanFrequency } from "../domain/types";

/** Columns of the Excel used to move the paper notebooks into Cobrix (one row per active loan). */
export const IMPORT_COLUMNS = [
  { key: "firstName", header: "Nombre", width: 16, example: "Edwin" },
  { key: "lastName", header: "Apellido", width: 16, example: "Martínez" },
  { key: "documentId", header: "Cédula", width: 14, example: "" },
  { key: "phone", header: "Teléfono", width: 14, example: "3001234567" },
  { key: "address", header: "Dirección", width: 24, example: "Cra 18 # 10-25" },
  { key: "neighborhood", header: "Barrio", width: 16, example: "Mañanitas" },
  { key: "route", header: "Ruta", width: 14, example: "Ruta 1" },
  { key: "occupation", header: "Negocio u oficio", width: 18, example: "Hidráulica" },
  { key: "principal", header: "Valor prestado", width: 15, example: 300000 },
  { key: "interestType", header: "Tipo de interés", width: 16, example: "Fijo" },
  { key: "interestRate", header: "Interés %", width: 10, example: 20 },
  { key: "frequency", header: "Frecuencia", width: 13, example: "Semanal" },
  { key: "installments", header: "Número de cuotas", width: 12, example: 4 },
  { key: "startDate", header: "Fecha del préstamo", width: 16, example: "05/12/2026" },
  { key: "alreadyPaid", header: "Ya pagó", width: 13, example: 180000 },
  { key: "notes", header: "Notas", width: 28, example: "Paga los viernes" },
] as const;

export type ImportKey = (typeof IMPORT_COLUMNS)[number]["key"];

export interface ImportRow {
  line: number;
  firstName: string;
  lastName: string;
  documentId: string;
  phone: string;
  address: string;
  neighborhood: string;
  route: string;
  occupation: string;
  principal: number;
  interestType: InterestType;
  interestRate: number;
  frequency: LoanFrequency;
  installments: number;
  startDate: string;
  alreadyPaid: number;
  notes: string;
  errors: string[];
}

const norm = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const FREQ: Record<string, LoanFrequency> = {
  diario: "daily", diaria: "daily", dia: "daily",
  semanal: "weekly", semana: "weekly",
  quincenal: "biweekly", quincena: "biweekly",
  mensual: "monthly", mes: "monthly",
};

const TYPE: Record<string, InterestType> = {
  fijo: "flat", "": "flat",
  "solo intereses": "interest_only", intereses: "interest_only", "solo interes": "interest_only",
  "cuota fija": "amortized", amortizado: "amortized", banco: "amortized",
};

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  const s = String(v ?? "").replace(/[$\s.]/g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Accepts real Excel dates, DD/MM/AAAA and AAAA-MM-DD. Returns YYYY-MM-DD or "". */
function toDateKey(v: unknown): string {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, "0")}-${String(v.getUTCDate()).padStart(2, "0")}`;
  }
  const s = String(v ?? "").trim();
  let y = "", mo = "", d = "";
  let m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) [d, mo, y] = [m[1], m[2], m[3].length === 2 ? `20${m[3]}` : m[3]];
  else if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, mo, d] = [m[1], m[2], m[3]];
  else return "";
  const key = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const check = new Date(`${key}T12:00:00Z`);
  // Rejects impossible dates such as 31/02.
  return !Number.isNaN(check.getTime()) && check.toISOString().slice(0, 10) === key ? key : "";
}

export function parseRow(values: Record<ImportKey, unknown>, line: number, today: string): ImportRow {
  const errors: string[] = [];
  const text = (k: ImportKey) => String(values[k] ?? "").trim();
  const principal = toNumber(values.principal);
  const rate = toNumber(values.interestRate);
  const n = toNumber(values.installments);
  const paid = values.alreadyPaid === "" || values.alreadyPaid == null ? 0 : toNumber(values.alreadyPaid);
  const freq = FREQ[norm(values.frequency)];
  const type = TYPE[norm(values.interestType)];
  const startDate = toDateKey(values.startDate);

  if (!text("firstName")) errors.push("Falta el nombre");
  if (!(principal > 0)) errors.push("Valor prestado no válido");
  if (!(rate >= 0)) errors.push("Interés no válido");
  if (!(n >= 1 && n <= 400)) errors.push("Número de cuotas no válido");
  if (!freq) errors.push("Frecuencia: usa diario, semanal, quincenal o mensual");
  if (!type) errors.push("Tipo de interés: usa fijo, solo intereses o cuota fija");
  if (!startDate) errors.push("Fecha no válida (usa DD/MM/AAAA)");
  else if (startDate > today) errors.push("La fecha está en el futuro");
  if (!(paid >= 0)) errors.push("“Ya pagó” no válido");

  return {
    line,
    firstName: text("firstName"),
    lastName: text("lastName"),
    documentId: text("documentId"),
    phone: text("phone").replace(/\D/g, ""),
    address: text("address"),
    neighborhood: text("neighborhood"),
    route: text("route") || "Ruta 1",
    occupation: text("occupation"),
    principal: Math.round(principal) || 0,
    interestType: type ?? "flat",
    interestRate: rate || 0,
    frequency: freq ?? "weekly",
    installments: Math.round(n) || 1,
    startDate,
    alreadyPaid: Math.round(paid) || 0,
    notes: text("notes"),
    errors,
  };
}

export async function buildTemplate(): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Cobrix";
  const ws = wb.addWorksheet("Préstamos", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = IMPORT_COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  ws.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FF151713" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6FF3D" } };
  });
  ws.getRow(1).height = 22;
  const example = ws.addRow(Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, c.example])));
  example.font = { italic: true, color: { argb: "FF62675B" } };
  ws.getColumn("principal").numFmt = '"$"#,##0';
  ws.getColumn("alreadyPaid").numFmt = '"$"#,##0';
  const lists: [ImportKey, string][] = [
    ["interestType", '"Fijo,Solo intereses,Cuota fija"'],
    ["frequency", '"Diario,Semanal,Quincenal,Mensual"'],
  ];
  for (const [key, formula] of lists) {
    const col = IMPORT_COLUMNS.findIndex((c) => c.key === key) + 1;
    for (let r = 2; r <= 400; r++) ws.getCell(r, col).dataValidation = { type: "list", allowBlank: true, formulae: [formula] };
  }

  const help = wb.addWorksheet("Instrucciones");
  help.getColumn(1).width = 110;
  [
    "Cómo llenar esta plantilla",
    "",
    "• Una fila por cada préstamo ACTIVO (lo que hoy está en la libreta). La fila 2 es un ejemplo: bórrala o reemplázala.",
    "• Valor prestado: lo que se le entregó al cliente, sin puntos (ej: 300000).",
    "• Tipo de interés: Fijo (ej: 300.000 al 20% = 360.000 en cuotas), Solo intereses (paga el interés cada periodo y el capital al final) o Cuota fija.",
    "• Interés %: con Fijo es el total (20); con los otros es por periodo (ej: 10 mensual).",
    "• Frecuencia: Diario, Semanal, Quincenal o Mensual.  Número de cuotas: cuántas cuotas en total tiene el préstamo.",
    "• Fecha del préstamo: el día que se entregó el dinero, en formato DD/MM/AAAA.",
    "• Ya pagó: la suma de todo lo que el cliente ha pagado hasta hoy (lo que está en las casillas de la libreta).",
    "• Ruta: nombre del sector o ruta. Si no existe, se crea sola.",
    "• Los clientes con la misma cédula (o el mismo nombre y teléfono) se agrupan en un solo cliente.",
  ].forEach((line, i) => {
    const row = help.addRow([line]);
    if (i === 0) row.font = { bold: true, size: 14 };
  });

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export async function readWorkbook(file: File, today: string): Promise<ImportRow[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.getWorksheet("Préstamos") ?? wb.worksheets[0];
  if (!ws) return [];
  const header = ws.getRow(1);
  const colOf = new Map<ImportKey, number>();
  header.eachCell((cell, col) => {
    const found = IMPORT_COLUMNS.find((c) => norm(c.header) === norm(cell.value));
    if (found) colOf.set(found.key, col);
  });
  const rows: ImportRow[] = [];
  ws.eachRow((row, line) => {
    if (line === 1) return;
    const values = {} as Record<ImportKey, unknown>;
    for (const c of IMPORT_COLUMNS) {
      const col = colOf.get(c.key);
      let v: unknown = col ? row.getCell(col).value : "";
      if (v && typeof v === "object" && !(v instanceof Date)) {
        const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] };
        v = o.result ?? o.text ?? o.richText?.map((t) => t.text).join("") ?? "";
      }
      values[c.key] = v;
    }
    const isEmpty = IMPORT_COLUMNS.every((c) => values[c.key] === "" || values[c.key] == null);
    if (isEmpty) return;
    const isExample = norm(values.firstName) === "edwin" && norm(values.lastName) === "martinez" && !values.documentId;
    if (isExample) return;
    rows.push(parseRow(values, line, today));
  });
  return rows;
}
