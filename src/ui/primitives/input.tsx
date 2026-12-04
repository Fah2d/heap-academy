"use client";

import { Input as AriaInput } from "react-aria-components";
import { cx } from "../class-names";
import { ariaControlStates, fieldControl } from "./field-parts";

export type InputProps = {
  /** A hint of the form the value takes. Never the only label. */
  placeholder?: string;
  /** For code and identifiers, such as a slug: set in the monospace face. */
  mono?: boolean;
};

/**
 * A one-line text control. It goes inside a `Field`, which gives it its label,
 * value, and validation; on its own it has no name.
 */
export function Input({ placeholder, mono = false }: InputProps) {
  return (
    <AriaInput
      {...(placeholder !== undefined && { placeholder })}
      className={cx(fieldControl, ariaControlStates, "min-h-target", mono && "font-mono")}
    />
  );
}
