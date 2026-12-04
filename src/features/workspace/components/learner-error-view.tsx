"use client";

import { useTranslations } from "next-intl";
import { learnerErrorHeading, learnerErrorSuggestion } from "@/messages/workspace";
import { Button } from "@/ui";
import { ErrorFilled } from "@/ui/icons";
import { errorExplanation, errorFacts, type LearnerError } from "../client/workspace-view";

/**
 * The one component for every learner error (docs/spec/03-experience.md
 * section 6.5; FR-WSP-09): a heading in plain words, Python's message, the
 * line as a button that moves the editor's cursor there, and one suggestion:
 * for a common Python error, one sentence on what it means (FR-WSP-23).
 * Every text is rendered by React as text (T-07).
 */
export function LearnerErrorView({
  error,
  strategy,
  onGoToLine,
  headingLevel = 3,
}: {
  error: LearnerError;
  strategy: "interactive" | "batch";
  onGoToLine: (line: number) => void;
  headingLevel?: 3 | 5;
}) {
  const t = useTranslations("workspace");
  const facts = errorFacts(error.line);
  // What a common Python error means takes the suggestion's place, read
  // right after Python's message (FR-WSP-23; section 6.5).
  const explanation = errorExplanation(t, error);
  const suggestion =
    explanation === undefined ? learnerErrorSuggestion(t, error.kind, facts, strategy) : undefined;
  const Heading = headingLevel === 3 ? "h3" : "h5";
  return (
    <div
      data-learner-error={error.kind}
      className="flex flex-col gap-2 rounded-panel border border-border-control bg-surface p-4"
    >
      <Heading className="flex items-center gap-2 text-base font-semibold text-text">
        <span aria-hidden="true" className="inline-flex text-danger">
          <ErrorFilled size={16} />
        </span>
        <span className="sr-only">{t("errorKind")}: </span>
        {learnerErrorHeading(t, error.kind, facts)}
      </Heading>
      {error.message !== undefined && error.message !== "" && (
        <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-code text-text">
          {error.message}
        </pre>
      )}
      {explanation !== undefined && <p className="text-base text-text">{explanation}</p>}
      {error.line !== undefined && (
        <div>
          <Button
            variant="secondary"
            onPress={() => {
              if (error.line !== undefined) onGoToLine(error.line);
            }}
          >
            {t("goToLine", { line: error.line })}
          </Button>
        </div>
      )}
      {suggestion !== undefined && <p className="text-base text-text-muted">{suggestion}</p>}
    </div>
  );
}
