"use client";

import type { ReactNode } from "react";
import {
  FieldError,
  Label,
  Text,
  TextField,
  type TextFieldProps as AriaTextFieldProps,
} from "react-aria-components";
import { ErrorFilled } from "../icons";
import { errorSentence, fieldError, fieldHelp, fieldLabel } from "./field-parts";

type BaseProps = Omit<
  AriaTextFieldProps,
  "className" | "style" | "children" | "isInvalid" | "validate" | "validationBehavior"
> & {
  /** The visible label. Placeholder text is never the only label. */
  label: string;
  /** A line under the control that helps fill it in. */
  help?: string;
  /** The control: an `Input` or a `Textarea`. */
  children: ReactNode;
  /** The sentence that says why the value is wrong, or nothing when it is right. */
  validate?: (value: string) => string | null | undefined;
};

/**
 * A text field: label, control, help, and error, tied together by React Aria
 * so the control is named by the label and described by the help and the
 * error. An invalid field always carries the sentence that says why, so it is
 * never marked by color alone (DESIGN.md section 4.5):
 *
 * - A field its owner marks invalid must be given `errorMessage`.
 * - A field made invalid by `validate` shows the sentence `validate` returns.
 * - Validation is React Aria's `aria` behavior, so `isRequired` marks the
 *   field required and never adds the browser's own message.
 */
export type FieldProps = BaseProps &
  (
    | { isInvalid?: false; errorMessage?: string }
    | {
        isInvalid: true;
        /** The sentence shown below the control when it is invalid. */
        errorMessage: string;
      }
  );

export function Field({ label, help, errorMessage, children, ...props }: FieldProps) {
  return (
    <TextField {...props} validationBehavior="aria" className="flex flex-col gap-2">
      <Label className={fieldLabel}>{label}</Label>
      {children}
      {help !== undefined && (
        <Text slot="description" className={fieldHelp}>
          {help}
        </Text>
      )}
      <FieldError className={fieldError}>
        {({ validationErrors }) => (
          <>
            <span aria-hidden="true" className="inline-flex pbs-1">
              <ErrorFilled size={16} />
            </span>
            <span>{errorSentence(errorMessage ?? validationErrors.join(" "))}</span>
          </>
        )}
      </FieldError>
    </TextField>
  );
}
