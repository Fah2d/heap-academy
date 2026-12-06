import { useEffect, useState } from "react";

/**
 * How long a run or a check goes before the Run button turns into Stop
 * (docs/spec/13-lesson-declutter-plan.md section 2.3). A program that ends at
 * once never flashes Stop, and a double press cannot stop what it just started.
 */
export const STOP_FACE_DELAY_MS = 300;

/**
 * Whether the one Run or Stop button shows Stop: once `going` (a run, a
 * check, or a program waiting for input) has held for STOP_FACE_DELAY_MS.
 * It turns back to Run as soon as `going` ends.
 */
export function useStopFace(going: boolean): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!going) return;
    const timer = window.setTimeout(() => {
      setLate(true);
    }, STOP_FACE_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      setLate(false);
    };
  }, [going]);
  return going && late;
}
