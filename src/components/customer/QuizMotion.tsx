import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Motion for the onboarding quiz and the aha screen (21 Dec 2026).
 * Entrances use tw-animate-css classes; the keyframes for the pick "pop",
 * scan bar and radar rings live in theme.css. Everything respects
 * prefers-reduced-motion (theme.css shortens animations to nothing, and the
 * count-up below jumps straight to the final number).
 */

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

/** Rises and fades in, after `delay` ms (for staggered lists). */
export function Rise({
  delay = 0,
  from = "bottom",
  className,
  children,
}: {
  delay?: number;
  from?: "bottom" | "right";
  className?: string;
  children: ReactNode;
}) {
  const style: CSSProperties = { animationDelay: `${delay}ms` };
  return (
    <div
      className={cn(
        "animate-in duration-500 ease-out fill-mode-both fade-in",
        from === "bottom" ? "slide-in-from-bottom-3" : "slide-in-from-right-6",
        className,
      )}
      style={style}
    >
      {children}
    </div>
  );
}

/** Counts from 0 up to `target` once `run` is true (ease-out). */
export function useCountUp(
  target: number | null,
  run: boolean,
  duration = 1400,
): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run || target === null) return;
    if (prefersReducedMotion() || target === 0) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, run, duration]);
  return value;
}

/** Waits `ms` before going on, so a pick is seen before the next screen. */
export function pause(ms: number): Promise<void> {
  if (prefersReducedMotion()) return Promise.resolve();
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
