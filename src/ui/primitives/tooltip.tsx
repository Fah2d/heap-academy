"use client";

import { type ReactNode, useSyncExternalStore } from "react";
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
  /**
   * Where it shows: above by default; `start` beside a control at the top of
   * its pane, where above would cover the header (Reset).
   */
  placement?: "top" | "start";
};

// The main landmark does not change while the page is open.
const subscribeToNothing = () => () => undefined;
const mainLandmark = () => document.getElementById("main");

/**
 * A short line beside a control, on hover and on keyboard focus, which
 * Escape closes (docs/spec/13-lesson-declutter-plan.md section 2.4). React
 * Aria ties it to the control with `aria-describedby`, so it describes the
 * control and never names it: the control keeps its own accessible name.
 * It fades only, and base.css turns the fade off under reduced motion.
 *
 * It is placed at the end of the page's main landmark, not of the body, so
 * all of the page's content stays inside landmarks (axe `region`). The main
 * landmark is not positioned, so the tooltip's own position is still taken
 * from the page, and the main's scrolling does not clip it.
 */
export function Tooltip({
  content,
  children,
  isDisabled = false,
  placement = "top",
}: TooltipProps) {
  // The document exists only in the browser; until then the default, the body.
  const container = useSyncExternalStore(subscribeToNothing, mainLandmark, () => null);
  return (
    <TooltipTrigger isDisabled={isDisabled}>
      {children}
      <AriaTooltip
        {...(container !== null && { UNSTABLE_portalContainer: container })}
        // 6 px from the control, as DESIGN.md section 4.5 sets it. React Aria
        // takes the gap as a number of CSS pixels, not a length.
        offset={6}
        placement={placement}
        className="rounded-chip border border-border-strong bg-surface-3 px-2 py-tooltip text-2xs text-text transition-opacity data-entering:opacity-0 data-exiting:opacity-0"
      >
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
