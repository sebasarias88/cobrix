"use client";

import { motion } from "motion/react";
import { cn } from "@/lib/format";

export type StopStatus = "paid" | "partial" | "missed" | "pending";

const STOP_STYLE: Record<StopStatus, string> = {
  paid: "bg-jade border-jade",
  partial: "bg-brass border-brass",
  missed: "bg-surface border-coral",
  pending: "bg-surface border-line",
};

/**
 * The route ribbon: today's route drawn as a line with one stop per client.
 * The stretch already walked is painted in jade; the next stop pulses.
 */
export function RouteRibbon({
  stops,
  labels,
  animate = false,
  live = true,
  onSelect,
  className,
}: {
  stops: StopStatus[];
  labels?: string[];
  animate?: boolean;
  live?: boolean;
  onSelect?: (index: number) => void;
  className?: string;
}) {
  const n = stops.length;
  if (!n) return null;
  const lastVisited = stops.reduce((acc, s, i) => (s !== "pending" ? i : acc), -1);
  const next = stops.findIndex((s) => s === "pending");
  const walked = n > 1 ? Math.max(0, lastVisited) / (n - 1) : lastVisited >= 0 ? 1 : 0;
  const dot = n > 30 ? "size-2.5 border-[2px]" : n > 18 ? "size-3 border-[2.5px]" : "size-3.5 border-[3px]";

  return (
    <div className={cn("relative py-2", className)}>
      <div className="absolute inset-x-1.5 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-line" />
      <motion.div
        className="absolute top-1/2 left-1.5 h-[3px] -translate-y-1/2 rounded-full bg-jade"
        initial={animate ? { width: 0 } : false}
        animate={{ width: `calc(${walked * 100}% - ${walked * 12}px)` }}
        transition={{ duration: animate ? 1.4 : 0.5, ease: [0.22, 1, 0.36, 1] }}
      />
      <div className="relative flex items-center justify-between">
        {stops.map((s, i) => (
          <motion.button
            type="button"
            key={i}
            title={labels?.[i]}
            aria-label={labels?.[i] ?? `Parada ${i + 1}`}
            onClick={onSelect ? () => onSelect(i) : undefined}
            initial={animate ? { scale: 0 } : false}
            animate={{ scale: 1 }}
            transition={{ delay: animate ? 0.08 * i : 0, type: "spring", stiffness: 500, damping: 25 }}
            className={cn(
              "relative rounded-full",
              dot,
              STOP_STYLE[s],
              live && i === next && "pulse-ring border-jade text-jade",
              !onSelect && "pointer-events-none",
            )}
          />
        ))}
      </div>
    </div>
  );
}
