"use client";

import { useId } from "react";
import { CodeEditor } from "@/features/workspace";
import { lessonEditor as words } from "@/messages/admin";
import { Button, Field, FieldErrorMessage, Input } from "@/ui";

// The code fields of the lesson editor's Code and tests tab
// (docs/spec/03-experience.md section 7.4; FR-ADM-04).

export type WrongAnswerRow = { key: number; label: string; code: string };

/**
 * A code editor with its visible label, hint and error, in the order a text
 * field has them. The editor's text area carries the invalid state and is
 * described by the hint and the error, so focus lands on it and both are read.
 */
export function CodeField({
  label,
  hint,
  invalid,
  nonce,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  invalid: string | undefined;
  nonce: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const labelId = useId();
  const hintId = useId();
  const errorId = useId();
  const describedBy = [
    hint === undefined ? undefined : hintId,
    invalid === undefined ? undefined : errorId,
  ]
    .filter((id) => id !== undefined)
    .join(" ");
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span id={labelId} className="text-base font-medium text-text">
        {label}
      </span>
      <CodeEditor
        labelledBy={labelId}
        {...(describedBy === "" ? {} : { describedBy })}
        invalid={invalid !== undefined}
        nonce={nonce}
        value={value}
        onChange={onChange}
      />
      {hint !== undefined && (
        <p id={hintId} className="text-sm text-text-muted">
          {hint}
        </p>
      )}
      {invalid !== undefined && <FieldErrorMessage id={errorId}>{invalid}</FieldErrorMessage>}
    </div>
  );
}

export function WrongAnswer({
  number,
  row,
  nonce,
  labelInvalid,
  codeInvalid,
  onChange,
  onRemove,
}: {
  number: number;
  row: WrongAnswerRow;
  nonce: string;
  labelInvalid: boolean;
  codeInvalid: boolean;
  onChange: (next: Partial<WrongAnswerRow>) => void;
  onRemove: () => void;
}) {
  return (
    <div
      data-wrong-answer={row.key}
      className="flex flex-col gap-3 rounded-panel border border-border p-4"
    >
      <Field
        label={words.wrongAnswerLabel(number)}
        value={row.label}
        onChange={(label) => onChange({ label })}
        isInvalid={labelInvalid}
        errorMessage={words.fieldInvalid.wrongAnswerLabel}
      >
        <Input />
      </Field>
      <CodeField
        label={words.wrongAnswerCodeLabel(number)}
        invalid={codeInvalid ? words.fieldInvalid.wrongAnswerCode : undefined}
        nonce={nonce}
        value={row.code}
        onChange={(code) => onChange({ code })}
      />
      <div>
        <Button
          variant="destructive"
          aria-label={words.removeWrongAnswer(number)}
          onPress={onRemove}
        >
          {words.removeShort}
        </Button>
      </div>
    </div>
  );
}
