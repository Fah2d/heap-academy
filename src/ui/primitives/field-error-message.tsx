import { ErrorFilled } from "../icons";
import { fieldError } from "./field-parts";

/**
 * The error line under a control that is not a React Aria text field: the
 * native select, the code editor, a file input. It looks as `Field`'s own
 * (DESIGN.md section 4.5). The control names this line's `id` in its
 * `aria-describedby`.
 */
export function FieldErrorMessage({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className={fieldError}>
      <span aria-hidden="true" className="inline-flex pbs-1">
        <ErrorFilled size={16} />
      </span>
      <span>{children}</span>
    </p>
  );
}
