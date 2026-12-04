"use client";

import { Input as AriaInput } from "react-aria-components";
import { cx } from "../class-names";
import { ariaControlStates, fieldControl } from "./field-parts";

export type InputProps = {
  /** A hint of the form the value takes. Never the only label. */
  placeholder?: string;
  /** For code and identifiers, such as a slug: set in the monospace face. */
  mono?: boolean;
  /** For a value that reads left to right in every language, such as an
   *  email address or a code (NFR-I18N-03). */
  ltr?: boolean;
  /** Arabic text on an English page, such as the dashboard's Arabic fields: right to left. */
  arabic?: boolean;
};

/**
 * A one-line text control. It goes inside a `Field`, which gives it its label,
 * value, and validation; on its own it has no name.
 */
export function Input({ placeholder, mono = false, ltr = false, arabic = false }: InputProps) {
  return (
    <AriaInput
      {...(placeholder !== undefined && { placeholder })}
      {...(ltr && { dir: "ltr" })}
      {...(arabic && { lang: "ar", dir: "rtl" })}
      className={cx(fieldControl, ariaControlStates, "min-h-target", mono && "font-mono")}
    />
  );
}
