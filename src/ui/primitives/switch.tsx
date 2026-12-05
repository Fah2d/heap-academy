"use client";

import { useId } from "react";
import { Switch as AriaSwitch } from "react-aria-components";
import { fieldHelp } from "./field-parts";

export type SwitchProps = {
  /** The visible label, which names the setting. */
  label: string;
  /** A line under the switch that says what turning it on does. */
  help?: string;
  isSelected: boolean;
  onChange: (isSelected: boolean) => void;
  isDisabled?: boolean;
};

/**
 * A setting that is on or off, such as whether a course shows as soon on the
 * catalog. React Aria makes it a checkbox with the switch role, so a screen
 * reader says "on" or "off" and Space turns it. The label is part of the
 * target, so the whole row is at least 44 px tall. On is more than color: the
 * thumb moves to the end and the track fills (WCAG 1.4.1).
 */
export function Switch({ label, help, isSelected, onChange, isDisabled = false }: SwitchProps) {
  const helpId = useId();
  return (
    <div className="flex flex-col gap-2">
      <AriaSwitch
        isSelected={isSelected}
        onChange={onChange}
        isDisabled={isDisabled}
        {...(help !== undefined && { "aria-describedby": helpId })}
        className="group inline-flex min-h-target cursor-pointer items-center gap-3 self-start text-sm font-medium text-text data-disabled:cursor-not-allowed data-disabled:text-text-faint"
      >
        <span
          aria-hidden="true"
          className="switch-track flex h-5 w-glyph shrink-0 items-center justify-start rounded-pill border border-border-field bg-surface-3 p-1 transition-colors group-data-hovered:border-text-dim group-data-selected:justify-end group-data-selected:border-accent group-data-selected:bg-accent group-data-disabled:border-border group-data-disabled:bg-bg"
        >
          <span className="size-3 rounded-pill bg-text-muted group-data-selected:bg-accent-fg group-data-disabled:bg-text-ghost" />
        </span>
        {label}
      </AriaSwitch>
      {help !== undefined && (
        <p id={helpId} className={fieldHelp}>
          {help}
        </p>
      )}
    </div>
  );
}
