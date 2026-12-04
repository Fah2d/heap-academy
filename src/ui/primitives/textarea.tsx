"use client";

import { TextArea as AriaTextArea } from "react-aria-components";
import { cx } from "../class-names";
import { ariaControlStates, fieldControl } from "./field-parts";

export type TextareaProps = {
  /** Visible lines before it scrolls. */
  rows?: number;
  placeholder?: string;
  /** For source text, such as Markdown: monospace, and no spelling marks. */
  mono?: boolean;
};

/** A text control of several lines. It goes inside a `Field`, as `Input` does. */
export function Textarea({ rows = 6, placeholder, mono = false }: TextareaProps) {
  return (
    <AriaTextArea
      rows={rows}
      spellCheck={!mono}
      {...(placeholder !== undefined && { placeholder })}
      className={cx(fieldControl, ariaControlStates, "min-h-target py-2", mono && "font-mono")}
    />
  );
}
