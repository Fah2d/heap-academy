"use client";

import { Label, ProgressBar as AriaProgressBar } from "react-aria-components";
import { cx } from "../class-names";

export type ProgressBarProps = {
  /** Names the bar. Read by screen readers whether or not it is shown. */
  label: string;
  /** `hidden` when the words around the bar already name it on screen. */
  labelVisibility?: "visible" | "hidden";
  value: number;
  maxValue?: number;
  /** The value in words, shown beside the label: "3 of 12 lessons". */
  valueLabel?: string;
};

/**
 * A 4 px bar whose fill eases to its new width over `--motion-bar`, and
 * jumps there under reduced motion (base.css).
 */
export function ProgressBar({
  label,
  labelVisibility = "visible",
  value,
  maxValue = 100,
  valueLabel,
}: ProgressBarProps) {
  const visible = labelVisibility === "visible";
  return (
    <AriaProgressBar
      value={value}
      maxValue={maxValue}
      {...(valueLabel !== undefined && { valueLabel })}
      className="flex w-full flex-col gap-2"
    >
      {({ percentage }) => (
        <>
          <div className={cx("flex items-baseline justify-between gap-4", !visible && "sr-only")}>
            <Label className="text-sm font-medium text-text">{label}</Label>
            {valueLabel !== undefined && (
              <span className="text-xs text-text-faint tabular-nums">{valueLabel}</span>
            )}
          </div>
          <div className="h-bar w-full overflow-hidden rounded-pill bg-surface-3">
            <div
              className="h-full rounded-pill bg-accent transition-all duration-(--motion-bar) ease-out"
              style={{ inlineSize: `${percentage ?? 0}%` }}
            />
          </div>
        </>
      )}
    </AriaProgressBar>
  );
}
