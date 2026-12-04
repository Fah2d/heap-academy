"use client";

import { useEffect, useState } from "react";

// A check's results are shown one row at a time once its summary arrives
// (docs/spec/10-redesign-plan.md section 2): a row every 380 ms, then the
// summary. Rows whose results streamed in while the check ran were seen
// already and stay; the reveal goes on from the first row not yet shown.
// This is presentation only: the runtime's statechart and the announcement
// of the summary are untouched. Under reduced motion every row shows at once
// (NFR-A11Y-08).

/** One row every 380 ms (section 2). */
export const ROW_INTERVAL_MS = 380;

const reducedMotion = () =>
  typeof window === "undefined" ||
  typeof window.matchMedia !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * How many of `count` rows of `results` are shown, and whether they are
 * being shown one at a time. New results that arrive while the component is
 * mounted are shown one row at a time, from row `seen` + 1 (at least the
 * first row shows at once); results that were there when it mounted (the tab
 * shown again) are shown whole.
 */
export function useStaggeredReveal(
  results: object | undefined,
  count: number,
  seen = 0,
): { shown: number; staggered: boolean } {
  const [atMount] = useState(results);
  const [revealed, setRevealed] = useState<{ of: object | undefined; shown: number }>({
    of: undefined,
    shown: 0,
  });
  const start = Math.max(seen, 1);
  const staggered =
    results !== atMount && results !== undefined && count > start && !reducedMotion();

  useEffect(() => {
    if (!staggered) return;
    let shown = start;
    const timer = window.setInterval(() => {
      shown += 1;
      setRevealed({ of: results, shown });
      if (shown >= count) window.clearInterval(timer);
    }, ROW_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [staggered, results, count, start]);

  if (!staggered) return { shown: count, staggered: false };
  // The rows already seen show at once; the timer adds one more each interval.
  const shown = revealed.of === results ? revealed.shown : start;
  return { shown: Math.min(shown, count), staggered: true };
}
