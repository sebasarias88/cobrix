import { format, formatDistanceToNowStrict } from "date-fns";
import { es } from "date-fns/locale";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { fromDateKey } from "./domain/calendar";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const copFormatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

export function money(value: number): string {
  // Non-breaking space: "$" and the number always stay on the same line.
  return copFormatter.format(Math.round(value)).replace(/\s/g, "\u00a0");
}

/** Compact money: $1,2 M · $350 mil */
export function moneyShort(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    return `${sign}$${m.toLocaleString("es-CO", { maximumFractionDigits: m >= 100 ? 0 : 1 })}\u00a0M`;
  }
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000).toLocaleString("es-CO")}\u00a0mil`;
  return `${sign}$${Math.round(abs)}`;
}

export function num(value: number): string {
  return numberFormatter.format(value);
}

export function pct(value: number, digits = 1): string {
  return `${value.toLocaleString("es-CO", { maximumFractionDigits: digits, minimumFractionDigits: 0 })}%`;
}

export function parseMoneyInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

export function day(key: string, pattern = "d MMM yyyy"): string {
  return format(fromDateKey(key), pattern, { locale: es });
}

export function dayLong(key: string): string {
  const s = format(fromDateKey(key), "EEEE d 'de' MMMM", { locale: es });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function dateTime(iso: string): string {
  return format(new Date(iso), "d MMM yyyy · h:mm a", { locale: es });
}

export function time(iso: string): string {
  return format(new Date(iso), "h:mm a", { locale: es });
}

export function ago(iso: string): string {
  return formatDistanceToNowStrict(new Date(iso), { locale: es, addSuffix: true });
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function fullName(c: { firstName: string; lastName: string }): string {
  return `${c.firstName} ${c.lastName}`.trim();
}

export function phoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("57") ? digits : `57${digits}`;
}

/** "1 cuota" · "3 cuotas" */
export function plural(n: number, one: string, many: string): string {
  return `${num(n)}\u00a0${n === 1 ? one : many}`;
}

/** Loan codes never break across lines ("P-0095"). */
export function nobreakCodes(text: string): string {
  return text.replace(/\b([A-Z])-(\d+)/g, "$1\u2011$2");
}

/** "Centro, Ruta Norte" — skips the parts that are empty, so optional fields never leave stray commas. */
export function joinParts(...parts: (string | null | undefined)[]): string {
  return parts.map((p) => p?.trim()).filter(Boolean).join(", ");
}
