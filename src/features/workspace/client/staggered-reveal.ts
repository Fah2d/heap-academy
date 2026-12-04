"use client";

import { useEffect, useState } from "react";

// Check results arrive at once; they are shown one row at a time
// (docs/spec/10-redesign-plan.md section 2): a row every 380 ms, then the
// summary. This is presentation only: the runtime's statechart and the
// announcement of the summary are untouched. Under reduced motion every row
// shows at once (NFR-A11Y-08).

/** One row every 380 ms (section 2). */
export const ROW_INTERVAL_MS = 380;

const reducedMotion = () =>
  typeof window === "undefined" ||
  typeof window.matchMedia !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * How many of `count` rows of `results` are shown, and whether they are
 * being shown one at a time. New results that arrive while the component is
 * mounted are shown one row at a time; results that were there when it
 * mounted (the tab shown again) are shown whole.
 */
export function useStaggeredReveal(
  results: object | undefined,
  count: number,
): { shown: number; staggered: boolean } {
  const [atMount] = useState(results);
  const [revealed, setRevealed] = useState<{ of: object | undefined; shown: number }>({
    of: undefined,
    shown: 0,
  });
  const staggered = results !== atMount && results !== undefined && count > 1 && !reducedMotion();

  useEffect(() => {
    if (!staggered) return;
    let shown = 1;
    const timer = window.setInterval(() => {
      shown += 1;
      setRevealed({ of: results, shown });
      if (shown >= count) window.clearInterval(timer);
    }, ROW_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [staggered, results, count]);

  if (!staggered) return { shown: count, staggered: false };
  // The first row shows at once; the timer adds one more each interval.
  const shown = revealed.of === results ? revealed.shown : 1;
  return { shown: Math.min(shown, count), staggered: true };
}
