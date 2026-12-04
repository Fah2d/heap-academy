// The lesson workspace's words that are built from facts rather than read
// straight from the catalog (docs/spec/03-experience.md section 6). The words
// themselves are in en.json and ar.json under `workspace`.

import type { Translator } from "./translator";

type WorkspaceWords = Translator<"workspace">;

/** Every kind of learner error the workspace shows (section 6.5; FR-WSP-09). */
export type LearnerErrorKind =
  | "syntax"
  | "runtime"
  | "input_ended"
  | "time_limit"
  | "output_limit"
  | "memory"
  | "stopped"
  | "crashed";

/** What the error words may name: the line, and the limits as numbers. */
export type LearnerErrorFacts = {
  line: number | undefined;
  /** Seconds a program may run. */
  timeLimitSeconds: number;
  /** Characters a program may print. */
  outputLimit: number;
};

/** One heading in plain words for each kind of error (section 6.5). */
export function learnerErrorHeading(
  t: WorkspaceWords,
  kind: LearnerErrorKind,
  facts: LearnerErrorFacts,
): string {
  switch (kind) {
    case "syntax":
      return facts.line === undefined
        ? t("errorHeading.syntax")
        : t("errorHeading.syntaxLine", { line: facts.line });
    case "runtime":
      return facts.line === undefined
        ? t("errorHeading.runtime")
        : t("errorHeading.runtimeLine", { line: facts.line });
    case "time_limit":
      return t("errorHeading.time_limit", { seconds: facts.timeLimitSeconds });
    case "input_ended":
    case "output_limit":
    case "memory":
    case "stopped":
    case "crashed":
      return t(`errorHeading.${kind}`);
  }
}

/** One suggestion for each kind of error, or none (section 6.5). */
export function learnerErrorSuggestion(
  t: WorkspaceWords,
  kind: LearnerErrorKind,
  facts: LearnerErrorFacts,
  strategy: "interactive" | "batch",
): string | undefined {
  switch (kind) {
    case "runtime":
      return undefined;
    case "input_ended":
      return strategy === "batch"
        ? t("errorSuggestion.inputEndedBatch")
        : t("errorSuggestion.inputEndedInteractive");
    case "output_limit":
      return t("errorSuggestion.output_limit", { limit: facts.outputLimit });
    case "syntax":
    case "time_limit":
    case "memory":
    case "stopped":
    case "crashed":
      return t(`errorSuggestion.${kind}`);
  }
}

/** The error types with a sentence of their own (FR-WSP-23; section 6.5). */
export const EXPLAINED_PYTHON_ERRORS = [
  "NameError",
  "UnboundLocalError",
  "TypeError",
  "ValueError",
  "ZeroDivisionError",
  "IndexError",
  "KeyError",
  "AttributeError",
  "RecursionError",
  "ModuleNotFoundError",
  "OverflowError",
  "IndentationError",
  "TabError",
] as const;

export type ExplainedPythonError = (typeof EXPLAINED_PYTHON_ERRORS)[number];

export function isExplainedPythonError(name: string): name is ExplainedPythonError {
  return (EXPLAINED_PYTHON_ERRORS as readonly string[]).includes(name);
}

/**
 * The symbol row above the phone's keyboard in the Code view (FR-WSP-21;
 * section 6.8), in the order the section lists. `shown` is the key's face,
 * which is code and the same in every language; `name` is the catalog key of
 * what assistive technology reads.
 */
export const SYMBOL_KEYS = [
  { insert: "indent", shown: "Tab", name: "indent" },
  { insert: ":", shown: ":", name: "colon" },
  { insert: "(", shown: "(", name: "openParen" },
  { insert: ")", shown: ")", name: "closeParen" },
  { insert: "[", shown: "[", name: "openBracket" },
  { insert: "]", shown: "]", name: "closeBracket" },
  { insert: '"', shown: '"', name: "doubleQuote" },
  { insert: "'", shown: "'", name: "singleQuote" },
  { insert: "=", shown: "=", name: "equals" },
  { insert: "#", shown: "#", name: "hash" },
  { insert: "_", shown: "_", name: "underscore" },
] as const;

/** Why a test case failed (the grader's `FailureReason`, docs/spec/04-content-system.md section 2.2). */
export type FailureReasonWord =
  | "mismatch"
  | "program_error"
  | "after_code_error"
  | "output_limit"
  | "time_limit"
  | "stopped"
  | "crashed";

/** Why a test failed, beyond the comparison (section 2.2). */
export function failureWords(
  t: WorkspaceWords,
  reason: FailureReasonWord,
  timeLimitSeconds: number,
): string {
  return reason === "time_limit"
    ? t("failure.time_limit", { seconds: timeLimitSeconds })
    : t(`failure.${reason}`);
}

/** How a failed comparison almost matched (the grader's `NearMiss`, FR-GRD-07). */
export type NearMissWord = "letter_case" | "spaces" | "punctuation" | "missing_last_line";
