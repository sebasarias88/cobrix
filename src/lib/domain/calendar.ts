// Calendar helpers working with "YYYY-MM-DD" strings in local time,
// plus Colombian public holidays (Ley 18 de 1983 / Ley Emiliani).

const pad = (n: number) => String(n).padStart(2, "0");

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Parses a date key at local noon to avoid DST / timezone edge cases. */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function addDays(key: string, days: number): string {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

export function addMonths(key: string, months: number): string {
  const d = fromDateKey(key);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return toDateKey(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((fromDateKey(a).getTime() - fromDateKey(b).getTime()) / 86_400_000);
}

export function isSunday(key: string): boolean {
  return fromDateKey(key).getDay() === 0;
}

export function dateKeyOf(iso: string): string {
  // Timestamps are stored as ISO (UTC); convert to the local calendar day.
  if (iso.length === 10) return iso;
  return toDateKey(new Date(iso));
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  let cur = from;
  while (cur <= to) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

// ---------- Colombian holidays ----------

function easterSunday(year: number): Date {
  // Anonymous Gregorian algorithm
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12);
}

function nextMonday(key: string): string {
  const d = fromDateKey(key);
  const dow = d.getDay();
  if (dow === 1) return key;
  const delta = (8 - dow) % 7;
  return addDays(key, delta);
}

export interface Holiday {
  date: string;
  name: string;
}

const holidayCache = new Map<number, Holiday[]>();

export function colombianHolidays(year: number): Holiday[] {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const k = (m: number, d: number) => `${year}-${pad(m)}-${pad(d)}`;
  const easter = toDateKey(easterSunday(year));

  const list: Holiday[] = [
    { date: k(1, 1), name: "Año Nuevo" },
    { date: nextMonday(k(1, 6)), name: "Reyes Magos" },
    { date: nextMonday(k(3, 19)), name: "San José" },
    { date: addDays(easter, -3), name: "Jueves Santo" },
    { date: addDays(easter, -2), name: "Viernes Santo" },
    { date: k(5, 1), name: "Día del Trabajo" },
    { date: addDays(easter, 43), name: "Ascensión del Señor" },
    { date: addDays(easter, 64), name: "Corpus Christi" },
    { date: addDays(easter, 71), name: "Sagrado Corazón" },
    { date: nextMonday(k(6, 29)), name: "San Pedro y San Pablo" },
    { date: k(7, 20), name: "Día de la Independencia" },
    { date: k(8, 7), name: "Batalla de Boyacá" },
    { date: nextMonday(k(8, 15)), name: "Asunción de la Virgen" },
    { date: nextMonday(k(10, 12)), name: "Día de la Raza" },
    { date: nextMonday(k(11, 1)), name: "Todos los Santos" },
    { date: nextMonday(k(11, 11)), name: "Independencia de Cartagena" },
    { date: k(12, 8), name: "Inmaculada Concepción" },
    { date: k(12, 25), name: "Navidad" },
  ].sort((a, b) => a.date.localeCompare(b.date));

  holidayCache.set(year, list);
  return list;
}

export function holidayOn(key: string): Holiday | undefined {
  const year = Number(key.slice(0, 4));
  return colombianHolidays(year).find((h) => h.date === key);
}

export function isHoliday(key: string): boolean {
  return Boolean(holidayOn(key));
}

export function isSaturday(key: string): boolean {
  return fromDateKey(key).getDay() === 6;
}

/** Moves a date forward until it lands on a collectable day. */
export function nextCollectableDay(key: string, skipSundays: boolean, skipHolidays: boolean, skipSaturdays = false): string {
  let cur = key;
  for (let guard = 0; guard < 10; guard++) {
    if ((skipSundays && isSunday(cur)) || (skipSaturdays && isSaturday(cur)) || (skipHolidays && isHoliday(cur))) {
      cur = addDays(cur, 1);
    } else {
      return cur;
    }
  }
  return cur;
}
