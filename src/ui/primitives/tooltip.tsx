"use client";

import type { ReactNode } from "react";
import { Tooltip as AriaTooltip, TooltipTrigger } from "react-aria-components";

export type TooltipProps = {
  /** What the tooltip says: a shortcut, or an icon-only control's name. */
  content: ReactNode;
  /** The control it describes: one focusable React Aria element, such as a `Button`. */
  children: ReactNode;
  /**
   * Shows nothing while set, and keeps the control's element, so a control
   * whose face changes (Run turning into Stop) keeps its focus.
   */
  isDisabled?: boolean;
};

/**
 * A short line beside a control, on hover and on keyboard focus, which
 * Escape closes (docs/spec/13-lesson-declutter-plan.md section 2.4). React
 * Aria ties it to the control with `aria-describedby`, so it describes the
 * control and never names it: the control keeps its own accessible name.
 * It fades only, and base.css turns the fade off under reduced motion.
 */
export function Tooltip({ content, children, isDisabled = false }: TooltipProps) {
  return (
    <TooltipTrigger isDisabled={isDisabled}>
      {children}
      <AriaTooltip
        offset={6}
        className="rounded-chip border border-border-strong bg-surface-3 px-2 py-tooltip text-2xs text-text transition-opacity data-entering:opacity-0 data-exiting:opacity-0"
      >
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
