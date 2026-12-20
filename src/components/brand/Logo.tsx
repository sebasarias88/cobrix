import { cn } from "@/lib/format";

/** Cobrix mark: a "C" drawn as a collection route with its stops. */
export function LogoMark({ className, tile = false }: { className?: string; tile?: boolean }) {
  const hole = tile ? "#1a1c17" : "var(--bg)";
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0", className)} aria-hidden="true">
      {tile && <rect width="64" height="64" rx="16" fill="#1a1c17" />}
      <path d="M45 19.5A18 18 0 1 0 45 44.5" fill="none" stroke={tile ? "#c6ff3d" : "var(--jade)"} strokeWidth="6" strokeLinecap="round" />
      <circle cx="45" cy="19.5" r="3.2" fill={hole} stroke={tile ? "#c6ff3d" : "var(--jade)"} strokeWidth="2.4" />
      <circle cx="14" cy="32" r="4" fill={tile ? "#f2f4eb" : "var(--text)"} />
      <circle cx="45" cy="44.5" r="5.6" fill={tile ? "#c6ff3d" : "var(--jade)"} />
      <circle cx="45" cy="44.5" r="2.2" fill={hole} />
    </svg>
  );
}

export function Logo({ className, size = "md" }: { className?: string; size?: "sm" | "md" | "lg" }) {
  const text = size === "lg" ? "text-4xl" : size === "sm" ? "text-lg" : "text-2xl";
  const mark = size === "lg" ? "size-12" : size === "sm" ? "size-6" : "size-8";
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark className={mark} />
      <span className={cn("font-display font-bold", text)}>cobrix</span>
    </span>
  );
}
