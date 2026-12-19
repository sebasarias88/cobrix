"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { Check, ChevronDown, Loader2, Search } from "lucide-react";
import { cn } from "@/lib/format";

interface OptionData {
  value: string;
  label: ReactNode;
  text: string;
  disabled: boolean;
  hint?: string;
}

function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

function collect(children: ReactNode, out: OptionData[] = []): OptionData[] {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const el = child as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean; title?: string }>;
    if (el.type === "option") {
      const text = textOf(el.props.children);
      out.push({ value: String(el.props.value ?? text), label: el.props.children, text, disabled: Boolean(el.props.disabled), hint: el.props.title });
    } else if (el.props.children) {
      collect(el.props.children, out);
    }
  });
  return out;
}

const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export interface SelectProps {
  value: string;
  onChange: (e: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  /** Options still loading: the control says so and does not open. */
  loading?: boolean;
  placeholder?: string;
  id?: string;
  "aria-label"?: string;
}

/**
 * Drop-in replacement for <select> (same value / onChange / <option> API) that looks the same on every phone.
 * The list opens in the browser's top layer, so a sheet or dialog never cuts it.
 */
export function Select({ value, onChange, children, className, disabled, loading, placeholder = "Elegir…", id, ...aria }: SelectProps) {
  const options = useMemo(() => collect(children), [children]);
  const autoId = useId();
  const listId = `${id ?? autoId}-list`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const typeahead = useRef({ text: "", at: 0 });

  const withSearch = options.length > 8;
  const visible = useMemo(
    () => (query ? options.filter((o) => normalize(o.text).includes(normalize(query))) : options),
    [options, query],
  );
  const selected = options.find((o) => o.value === value);

  const place = useCallback(() => {
    const btn = buttonRef.current;
    const list = listRef.current;
    if (!btn || !list) return;
    const r = btn.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 8;
    const above = r.top - 8;
    const upward = below < 240 && above > below;
    const maxH = Math.max(160, Math.min(340, upward ? above : below));
    list.style.minWidth = `${r.width}px`;
    list.style.maxHeight = `${maxH}px`;
    list.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - list.offsetWidth - 8))}px`;
    list.style.top = upward ? `${Math.max(8, r.top - Math.min(list.scrollHeight, maxH) - 6)}px` : `${r.bottom + 6}px`;
  }, []);

  const show = () => {
    if (disabled || loading) return;
    const list = listRef.current;
    if (!list) return;
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    list.showPopover();
    place();
  };
  const hide = () => {
    listRef.current?.hidePopover();
    buttonRef.current?.focus();
  };

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const onToggle = (e: Event) => setOpen((e as ToggleEvent).newState === "open");
    list.addEventListener("toggle", onToggle);
    return () => list.removeEventListener("toggle", onToggle);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (withSearch) searchRef.current?.focus();
    else listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    // Follow the control when the page scrolls or the keyboard resizes the screen.
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, withSearch, place]);

  useEffect(() => {
    if (open) place();
  }, [visible.length, open, place]);

  const choose = (o: OptionData) => {
    if (o.disabled) return;
    if (o.value !== value) onChange({ target: { value: o.value }, currentTarget: { value: o.value } } as ChangeEvent<HTMLSelectElement>);
    hide();
  };

  const move = (dir: 1 | -1 | "home" | "end") => {
    if (!visible.length) return;
    let i = active;
    for (let guard = 0; guard < visible.length; guard++) {
      i = dir === "home" ? (guard === 0 ? 0 : i + 1) : dir === "end" ? (guard === 0 ? visible.length - 1 : i - 1) : (i + dir + visible.length) % visible.length;
      if (!visible[i]?.disabled) break;
    }
    setActive(i);
    listRef.current?.querySelector<HTMLElement>(`[data-index="${i}"]`)?.scrollIntoView({ block: "nearest" });
  };

  const onListKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") (e.preventDefault(), move(1));
    else if (e.key === "ArrowUp") (e.preventDefault(), move(-1));
    else if (e.key === "Home" && !withSearch) (e.preventDefault(), move("home"));
    else if (e.key === "End" && !withSearch) (e.preventDefault(), move("end"));
    else if (e.key === "Enter" || (e.key === " " && !withSearch)) {
      e.preventDefault();
      if (visible[active]) choose(visible[active]);
    } else if (e.key === "Escape") {
      // Only the list closes, never the sheet that contains it.
      e.preventDefault();
      e.stopPropagation();
      hide();
    } else if (e.key === "Tab") {
      hide();
    } else if (!withSearch && e.key.length === 1) {
      const now = Date.now();
      typeahead.current = { text: (now - typeahead.current.at < 700 ? typeahead.current.text : "") + normalize(e.key), at: now };
      const i = visible.findIndex((o) => !o.disabled && normalize(o.text).startsWith(typeahead.current.text));
      if (i >= 0) {
        setActive(i);
        listRef.current?.querySelector<HTMLElement>(`[data-index="${i}"]`)?.scrollIntoView({ block: "nearest" });
      }
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-busy={loading || undefined}
        aria-label={aria["aria-label"]}
        disabled={disabled}
        onClick={() => (open ? hide() : show())}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
            e.preventDefault();
            show();
          }
        }}
        className={cn(
          "flex h-12 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 text-left text-base text-text transition-colors",
          "focus:border-jade focus:ring-2 focus:ring-jade/20 focus:outline-none disabled:opacity-60",
          open && "border-jade",
          className,
        )}
      >
        <span className={cn("min-w-0 truncate", !selected && "text-faint")}>
          {loading ? "Cargando…" : selected ? selected.label : placeholder}
        </span>
        {loading ? (
          <Loader2 className="size-4 shrink-0 text-muted motion-safe:animate-spin" aria-hidden="true" />
        ) : (
          <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden="true" />
        )}
      </button>

      <div
        ref={listRef}
        popover="auto"
        id={listId}
        onKeyDown={onListKey}
        className="fixed m-0 flex flex-col overflow-hidden rounded-2xl border border-line bg-surface p-1 text-text shadow-card"
        style={{ inset: "auto" }}
      >
        {withSearch && (
          <div className="relative p-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              placeholder="Buscar…"
              aria-label="Buscar opción"
              aria-controls={`${listId}-box`}
              aria-activedescendant={visible[active] ? `${listId}-${active}` : undefined}
              className="h-10 w-full rounded-xl bg-surface-2 pr-3 pl-9 text-sm outline-none placeholder:text-faint"
            />
          </div>
        )}
        <div role="listbox" id={`${listId}-box`} aria-label={aria["aria-label"]} className="overflow-y-auto overscroll-contain">
          {visible.length === 0 && <p className="px-3 py-3 text-sm text-muted">Sin resultados</p>}
          {visible.map((o, i) => {
            const isSel = o.value === value;
            return (
              <div
                key={o.value}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={isSel}
                aria-disabled={o.disabled || undefined}
                tabIndex={withSearch ? -1 : 0}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(o)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm outline-none",
                  i === active && "bg-surface-2",
                  o.disabled && "cursor-not-allowed opacity-50",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.label}</span>
                  {o.disabled && o.hint && <span className="block text-xs text-muted">{o.hint}</span>}
                </span>
                {isSel && <Check className="size-4 shrink-0 text-jade" aria-hidden="true" />}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
