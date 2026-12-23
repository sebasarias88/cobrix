"use client";

import { forwardRef, useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { cn, initials } from "@/lib/format";

// ---------- Button ----------

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type ButtonSize = "sm" | "md" | "lg" | "xl";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-lime text-on-lime hover:bg-lime-strong shadow-sm",
  secondary: "bg-surface-2 text-text hover:bg-line",
  ghost: "text-muted hover:text-text hover:bg-surface-2",
  danger: "bg-coral text-white hover:opacity-90",
  outline: "border border-line text-text hover:bg-surface-2",
};
const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-sm gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-5 text-base gap-2 rounded-xl",
  xl: "h-14 px-6 text-base gap-2.5 rounded-2xl",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(
        "relative inline-flex items-center justify-center font-semibold whitespace-nowrap transition-colors active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none select-none",
        // A button that is working looks complete (not faded like a disabled one) and keeps its size.
        loading && "disabled:opacity-100",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="size-5 motion-safe:animate-spin" aria-hidden="true" />
          <span className="sr-only">Cargando…</span>
        </span>
      )}
      <span className={cn("inline-flex items-center justify-center gap-[inherit]", loading && "invisible")}>
        {icon}
        {children}
      </span>
    </button>
  );
});

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 motion-safe:animate-spin", className)} aria-hidden="true" />;
}

export function IconButton({ className, label, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn("inline-flex size-10 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-text active:scale-95", className)}
      {...props}
    >
      {children}
    </button>
  );
}

// ---------- Card ----------

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("min-w-0 rounded-2xl border border-line bg-surface", className)} {...props} />;
}

export function CardHeader({ title, action, subtitle, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-4 pt-4 sm:px-5", className)}>
      <div className="min-w-0 flex-1 basis-44">
        <h2 className="font-display text-base font-semibold">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// ---------- Badge ----------

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const TONES: Record<Tone, string> = {
  success: "bg-jade-soft text-jade-strong",
  warning: "bg-brass-soft text-brass",
  danger: "bg-coral-soft text-coral",
  info: "bg-sky-soft text-sky",
  neutral: "bg-surface-2 text-muted",
};

export function Badge({ tone = "neutral", className, children, dot }: { tone?: Tone; className?: string; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", TONES[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const toneText: Record<Tone, string> = {
  success: "text-jade",
  warning: "text-brass",
  danger: "text-coral",
  info: "text-sky",
  neutral: "text-muted",
};

export const toneBg: Record<Tone, string> = {
  success: "bg-jade",
  warning: "bg-brass",
  danger: "bg-coral",
  info: "bg-sky",
  neutral: "bg-faint",
};

// ---------- Form ----------

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    // In a two-column row the label area grows, so both inputs line up even when one label wraps.
    <label className={cn("flex min-w-0 flex-col", className)}>
      <span className="mb-1.5 flex flex-1 items-end text-sm font-medium text-muted">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-coral">{error}</span> : hint ? <span className="mt-1 block text-xs text-faint">{hint}</span> : null}
    </label>
  );
}

const inputBase =
  "w-full min-w-0 rounded-xl border border-line bg-surface px-3.5 text-base text-text placeholder:text-faint transition-colors focus:border-jade focus:outline-none focus:ring-2 focus:ring-jade/20 disabled:opacity-60";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(inputBase, "h-12", className)} {...props} />;
});

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputBase, "min-h-20 py-3", className)} {...props} />;
}

export { Select } from "./Select";
export { DateField } from "./DateField";

export function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-4 py-2 text-left">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </span>
      <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-lime" : "bg-line")}>
        <span className={cn("absolute top-1 size-5 rounded-full shadow transition-all", checked ? "left-6 bg-on-lime" : "left-1 bg-white")} />
      </span>
    </button>
  );
}

// ---------- Horizontal scroll hint ----------

/**
 * A row that scrolls sideways fades out at the edge that has more content, so a cut label reads as
 * "there is more" instead of a broken layout. It also brings the active option into view.
 */
export function useScrollFade<T extends HTMLElement>(enabled = true, activeKey?: unknown) {
  const ref = useRef<T>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const start = el.scrollLeft > 2;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdges((e) => (e.start === start && e.end === end ? e : { start, end }));
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [enabled, update]);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const active = el.querySelector<HTMLElement>('[aria-checked="true"], [aria-selected="true"]');
    if (active && el.scrollWidth > el.clientWidth) {
      const left = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2;
      el.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }
  }, [enabled, activeKey]);
  const mask =
    enabled && (edges.start || edges.end)
      ? `linear-gradient(to right, ${edges.start ? "transparent, #000 28px" : "#000"}, ${edges.end ? "#000 calc(100% - 28px), transparent" : "#000"})`
      : undefined;
  return { ref, style: mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined };
}

// ---------- Segmented control ----------

export function Segmented<T extends string>({ value, onChange, options, className, size = "md" }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; size?: "sm" | "md" }) {
  const pillId = useId();
  // Full width: equal columns that wrap long labels instead of running off a small screen.
  const fill = className?.includes("w-full");
  const { ref, style } = useScrollFade<HTMLDivElement>(!fill, value);
  return (
    <div
      ref={ref}
      style={style}
      role="radiogroup"
      className={cn(
        "rounded-xl bg-surface-2 p-1",
        fill ? "grid auto-cols-fr grid-flow-col gap-0.5" : "no-scrollbar relative inline-flex max-w-full min-w-0 overflow-x-auto",
        className,
      )}
    >
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative rounded-lg font-semibold transition-colors",
              fill ? "min-w-0 px-1.5 leading-tight text-balance" : "shrink-0",
              size === "sm" ? "px-2.5 py-1 text-xs" : fill ? "min-h-9 py-1.5 text-[13px]" : "px-3.5 py-1.5 text-sm",
              active ? "text-text" : "text-muted hover:text-text",
            )}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                className="absolute inset-0 rounded-lg bg-surface shadow-sm"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- Misc ----------

export function Avatar({ name, color, size = "md", className }: { name: string; color?: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const s = size === "lg" ? "size-14 text-lg" : size === "sm" ? "size-8 text-xs" : "size-10 text-sm";
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold", s, !color && "bg-surface-2 text-muted", className)}
      style={color ? { backgroundColor: `${color}26`, color } : undefined}
    >
      {initials(name)}
    </span>
  );
}

export function Progress({ value, tone = "success", className }: { value: number; tone?: Tone; className?: string }) {
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-surface-2", className)}>
      <motion.div
        className={cn("h-full rounded-full", toneBg[tone])}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-surface-2 text-muted">{icon}</div>}
      <p className="font-display text-lg font-semibold">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {back}
        <h1 className="font-display text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function KeyValue({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 py-2 text-sm", className)}>
      <span className="text-muted">{label}</span>
      <span className="text-right font-semibold">{value}</span>
    </div>
  );
}
