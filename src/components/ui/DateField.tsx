"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { format, startOfMonth, startOfWeek, addDays as addDaysDate, addMonths, isSameMonth } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/lib/format";
import { fromDateKey, toDateKey, todayKey } from "@/lib/domain/calendar";

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];

export interface DateFieldProps {
  /** yyyy-MM-dd */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  className?: string;
  size?: "md" | "sm";
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
}

/**
 * Date picker that looks the same on every phone (the native one overflows its box on iPhone).
 * The calendar opens in the browser's top layer, like Select, so a sheet never cuts it.
 */
export function DateField({ value, onChange, min, max, className, size = "md", placeholder = "Elegir fecha", disabled, id, ...aria }: DateFieldProps) {
  const autoId = useId();
  const popId = `${id ?? autoId}-cal`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => startOfMonth(fromDateKey(value || todayKey())));
  const [focusKey, setFocusKey] = useState(value || todayKey());
  const today = todayKey();

  const allowed = useCallback((key: string) => (!min || key >= min) && (!max || key <= max), [min, max]);

  const days = useMemo(() => {
    const first = startOfWeek(month, { weekStartsOn: 1 });
    return Array.from({ length: 42 }, (_, i) => addDaysDate(first, i));
  }, [month]);

  const place = useCallback(() => {
    const btn = buttonRef.current;
    const pop = popRef.current;
    if (!btn || !pop) return;
    const r = btn.getBoundingClientRect();
    const h = pop.offsetHeight;
    const below = window.innerHeight - r.bottom - 8;
    const upward = below < h && r.top - 8 > below;
    pop.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - pop.offsetWidth - 8))}px`;
    pop.style.top = upward ? `${Math.max(8, r.top - h - 6)}px` : `${Math.min(r.bottom + 6, window.innerHeight - h - 8)}px`;
  }, []);

  const show = () => {
    if (disabled) return;
    const start = value || (max && today > max ? max : today);
    setMonth(startOfMonth(fromDateKey(start)));
    setFocusKey(start);
    const pop = popRef.current;
    const btn = buttonRef.current;
    if (!pop || !btn) return;
    pop.showPopover();
    // Small screen with no room above or below: scroll the page so the calendar fits under the field.
    const r = btn.getBoundingClientRect();
    const h = pop.offsetHeight;
    if (window.innerHeight - r.bottom - 8 < h && r.top - 8 < h) window.scrollBy({ top: r.bottom + h + 14 - window.innerHeight + 8 });
    place();
  };
  const hide = () => {
    popRef.current?.hidePopover();
    buttonRef.current?.focus();
  };

  useEffect(() => {
    const pop = popRef.current;
    if (!pop) return;
    const onToggle = (e: Event) => setOpen((e as ToggleEvent).newState === "open");
    pop.addEventListener("toggle", onToggle);
    return () => pop.removeEventListener("toggle", onToggle);
  }, []);

  useEffect(() => {
    if (!open) return;
    popRef.current?.querySelector<HTMLElement>(`[data-key="${focusKey}"]`)?.focus();
  }, [open, focusKey, month]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  const pick = (key: string) => {
    if (!allowed(key)) return;
    if (key !== value) onChange(key);
    hide();
  };

  const moveFocus = (delta: number) => {
    const next = toDateKey(addDaysDate(fromDateKey(focusKey), delta));
    setFocusKey(next);
    if (!isSameMonth(fromDateKey(next), month)) setMonth(startOfMonth(fromDateKey(next)));
  };

  const onGridKey = (e: KeyboardEvent) => {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in map) {
      e.preventDefault();
      moveFocus(map[e.key]);
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const next = addMonths(month, e.key === "PageUp" ? -1 : 1);
      setMonth(next);
      setFocusKey(toDateKey(next));
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      hide();
    }
  };

  const prevDisabled = Boolean(min && toDateKey(addDaysDate(month, -1)) < min);
  const nextDisabled = Boolean(max && toDateKey(addMonths(month, 1)) > max);
  const title = format(month, "MMMM yyyy", { locale: es });

  return (
    <>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popId}
        aria-label={aria["aria-label"] ? `${aria["aria-label"]}: ${value ? format(fromDateKey(value), "d 'de' MMMM yyyy", { locale: es }) : "sin elegir"}` : undefined}
        disabled={disabled}
        onClick={() => (open ? hide() : show())}
        className={cn(
          "flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-surface text-left text-text transition-colors",
          "focus:border-jade focus:ring-2 focus:ring-jade/20 focus:outline-none disabled:opacity-60",
          size === "sm" ? "h-10 px-3 text-sm" : "h-12 px-3.5 text-base",
          open && "border-jade",
          className,
        )}
      >
        <span className={cn("min-w-0 truncate tabular-nums", !value && "text-faint")}>
          {value ? format(fromDateKey(value), "d MMM yyyy", { locale: es }) : placeholder}
        </span>
        <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden="true" />
      </button>

      <div
        ref={popRef}
        popover="auto"
        id={popId}
        role="dialog"
        aria-label="Elegir fecha"
        className="fixed m-0 w-[296px] rounded-2xl border border-line bg-surface p-3 text-text shadow-card"
        style={{ inset: "auto" }}
      >
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            aria-label="Mes anterior"
            disabled={prevDisabled}
            onClick={() => setMonth((m) => addMonths(m, -1))}
            className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <p className="text-sm font-semibold first-letter:uppercase" aria-live="polite">{title}</p>
          <button
            type="button"
            aria-label="Mes siguiente"
            disabled={nextDisabled}
            onClick={() => setMonth((m) => addMonths(m, 1))}
            className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-faint" aria-hidden="true">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="py-1">{d}</span>
          ))}
        </div>
        <div role="grid" className="grid grid-cols-7 gap-0.5" onKeyDown={onGridKey}>
          {days.map((d) => {
            const key = toDateKey(d);
            const inMonth = isSameMonth(d, month);
            const ok = allowed(key);
            const selected = key === value;
            return (
              <button
                key={key}
                type="button"
                data-key={key}
                tabIndex={key === focusKey ? 0 : -1}
                disabled={!ok}
                aria-pressed={selected}
                aria-label={format(d, "EEEE d 'de' MMMM yyyy", { locale: es })}
                onClick={() => pick(key)}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-lg text-sm tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-jade",
                  !inMonth && "text-faint",
                  ok && !selected && "hover:bg-surface-2",
                  !ok && "opacity-30",
                  key === today && !selected && "font-bold text-jade",
                  selected && "bg-lime font-bold text-on-lime",
                )}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>

        {allowed(today) && (
          <button type="button" onClick={() => pick(today)} className="mt-2 h-9 w-full rounded-lg bg-surface-2 text-sm font-semibold hover:text-jade">
            Hoy
          </button>
        )}
      </div>
    </>
  );
}
