"use client";

import { useId } from "react";
import { cx } from "../class-names";
import { ErrorFilled } from "../icons";
import { errorSentence, fieldControl, fieldError, fieldHelp, fieldLabel } from "./field-parts";

export type SelectChoice = { value: string; label: string };

type BaseProps = {
  /** The visible label. */
  label: string;
  value: string;
  options: readonly SelectChoice[];
  onChange: (value: string) => void;
  /** A line under the control that helps choose. */
  help?: string;
  name?: string;
  isDisabled?: boolean;
  isRequired?: boolean;
};

/** As `Field`: an invalid select always carries the sentence that says why. */
export type SelectProps = BaseProps &
  (
    | { isInvalid?: false; errorMessage?: never }
    | {
        isInvalid: true;
        errorMessage: string;
      }
  );

// The browser's own control marks its states with attributes, not React
// Aria's data attributes.
const states =
  "min-h-target hover:border-text-dim aria-invalid:border-danger aria-invalid:hover:border-danger disabled:border-border disabled:bg-bg disabled:text-text-faint";

/**
 * A choice from a short list, as the browser's own select: every keyboard,
 * screen reader and phone already knows how to use it. It wears the same
 * label, help, and error as `Field`.
 */
export function Select({
  label,
  value,
  options,
  onChange,
  help,
  name,
  isDisabled = false,
  isRequired = false,
  isInvalid = false,
  errorMessage,
}: SelectProps) {
  const id = useId();
  const helpId = useId();
  const errorId = useId();
  const sentence = isInvalid ? errorSentence(errorMessage ?? "") : null;
  const describedBy = [help !== undefined && helpId, sentence !== null && errorId]
    .filter((part): part is string => typeof part === "string")
    .join(" ");
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={fieldLabel}>
        {label}
      </label>
      <select
        id={id}
        name={name}
        value={value}
        disabled={isDisabled}
        aria-required={isRequired || undefined}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy === "" ? undefined : describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={cx(fieldControl, states)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {help !== undefined && (
        <p id={helpId} className={fieldHelp}>
          {help}
        </p>
      )}
      {sentence !== null && (
        <p id={errorId} className={fieldError}>
          <span aria-hidden="true" className="inline-flex pbs-1">
            <ErrorFilled size={16} />
          </span>
          <span>{sentence}</span>
        </p>
      )}
    </div>
  );
}
