"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { animate, useReducedMotion } from "motion/react";
import { cn, money } from "@/lib/format";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Keeps a big number on one line: if it does not fit its box (small phones, huge amounts),
 * the font shrinks just enough instead of overflowing or wrapping the "$".
 */
export function Fit({ children, className, min = 0.55 }: { children: ReactNode; className?: string; min?: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);

  useIsoLayoutEffect(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i) return;
    const fit = () => {
      i.style.fontSize = "";
      const available = b.clientWidth;
      const needed = i.scrollWidth;
      if (available > 0 && needed > available) {
        const base = parseFloat(getComputedStyle(i).fontSize);
        i.style.fontSize = `${Math.max(base * min, (base * available) / needed - 0.5)}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    const mo = new MutationObserver(fit);
    mo.observe(i, { childList: true, characterData: true, subtree: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [min]);

  return (
    <span ref={box} className={cn("block max-w-full min-w-0 overflow-hidden whitespace-nowrap", className)}>
      <span ref={inner} className="inline-block whitespace-nowrap">
        {children}
      </span>
    </span>
  );
}

/** Counts up to a money value when it appears or changes (skipped with "reduce motion"). */
export function CountUp({ value, format = money, duration = 0.9 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(reduce ? value : 0);

  useEffect(() => {
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setShown(v),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, reduce, duration]);

  return <>{format(Math.round(shown))}</>;
}
