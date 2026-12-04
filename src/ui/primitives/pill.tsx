"use client";

import {
  ToggleButton,
  type ToggleButtonProps as AriaToggleButtonProps,
} from "react-aria-components";

export type PillProps = Omit<AriaToggleButtonProps, "className" | "style" | "children"> & {
  /** The filter's name, such as a level. */
  children: string;
};

/**
 * A filter that is on or off, such as a level in the catalog. React Aria makes
 * it a button with `aria-pressed`. Selected is more than the fill: the text
 * brightens and the border turns to the field border, 3 to 1 against the
 * page, so the state shows without relying on the subtle fill (WCAG 1.4.11).
 */
export function Pill({ children, ...props }: PillProps) {
  return (
    <ToggleButton
      {...props}
      className="inline-flex min-h-target items-center justify-center rounded-pill border border-border-strong bg-transparent px-4 text-sm font-medium text-text-muted transition-colors data-hovered:border-border-hover data-hovered:text-text data-selected:border-border-field data-selected:bg-surface-3 data-selected:text-text data-disabled:text-text-faint"
    >
      {children}
    </ToggleButton>
  );
}
