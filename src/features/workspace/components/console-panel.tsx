"use client";

import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { InputRequest } from "@/runtime/controller";
import { OUTPUT_LIMIT, STDIN_LINE_LENGTH_LIMIT } from "@/runtime/protocol";
import { Button, Field, Textarea } from "@/ui";
import { cx } from "@/ui/class-names";
import type { RuntimeView } from "../client/runtime-view";
import { runError, transcript } from "../client/workspace-view";
import { LearnerErrorView } from "./learner-error-view";

/**
 * The console (docs/spec/03-experience.md section 6.3), set directly on the
 * pane with no box of its own (docs/spec/13-lesson-declutter-plan.md section
 * 2.5): output as it is
 * produced, standard error set apart by a label and a border, the input line
 * when the program asks, the batch field where the browser cannot pause a
 * program, the error of the last run, and the line that says output was cut.
 * The error's plain words come before Python's own traceback in the output,
 * so a beginner reads what happened first (WP-8.1 design review, M4).
 * Streaming text is not announced; the end of a run is, by the workspace.
 */
const BATCH_KNOWN: ReadonlySet<RuntimeView["status"]> = new Set([
  "ready",
  "running",
  "awaitingInput",
  "checking",
  "restarting",
]);

export function ConsolePanel({
  view,
  awaitingInput,
  batchInput,
  onBatchInput,
  sendInput,
  endInput,
  onGoToLine,
  workspaceRef,
  answered,
  setAnswered,
}: {
  view: RuntimeView;
  awaitingInput: boolean;
  batchInput: string;
  onBatchInput: (value: string) => void;
  sendInput: (line: string) => InputRequest;
  endInput: () => void;
  onGoToLine: (line: number) => void;
  /** The workspace's root: focus moves to the input line only from inside it. */
  workspaceRef: RefObject<HTMLElement | null>;
  /**
   * Set when the learner sends an answer from the input line, which then
   * goes away until the program asks again. Focus that was in it has fallen
   * to the body, and the next input line takes it back. Held by the
   * workspace, so it outlives this panel when the layout changes at 768 px.
   */
  answered: () => boolean;
  setAnswered: (sent: boolean) => void;
}) {
  const t = useTranslations("workspace");
  const pageDirection = useLocale() === "ar" ? "rtl" : "ltr";
  const result = view.result;
  useEffect(() => {
    if (result !== undefined) setAnswered(false);
  }, [result, setAnswered]);
  const shown = transcript(view.output, awaitingInput);
  const error = result === undefined ? undefined : runError(result.outcome);
  const strategy = view.interactiveInput ? "interactive" : "batch";
  // The answers box appears only once Python has said it cannot pause for
  // input. Before it is ready, or when it failed to start, that is not known.
  const showBatch = BATCH_KNOWN.has(view.status) && !view.interactiveInput;
  const empty = shown.chunks.length === 0 && !awaitingInput && result === undefined;
  // A run that ended on an error with nothing printed shows the error card
  // alone: an empty box above it says nothing (WP-8.1 design review, m6).
  const showBox =
    error === undefined || shown.chunks.length > 0 || awaitingInput || result?.truncated === true;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {showBatch && (
        <Field
          label={t("batchLabel")}
          help={t("batchHint")}
          value={batchInput}
          onChange={onBatchInput}
        >
          <Textarea rows={3} mono />
        </Field>
      )}
      {error !== undefined && (
        <LearnerErrorView error={error} strategy={strategy} onGoToLine={onGoToLine} />
      )}
      {showBox && (
        <div
          tabIndex={0}
          role="region"
          aria-label={t("consoleLabel")}
          className="min-h-(--workspace-console-min) max-md:max-h-(--workspace-console-max) flex-1 overflow-auto focus-visible:-outline-offset-2 in-data-[output=collapsed]:min-h-0"
        >
          {empty ? (
            <p className="text-sm text-text-faint">{t("consoleEmpty")}</p>
          ) : (
            <pre
              dir="ltr"
              data-testid="console-output"
              className="font-mono text-output whitespace-pre-wrap break-words text-text-2"
            >
              {shown.chunks.map((chunk, index) =>
                chunk.stream === "stderr" ? (
                  <span
                    key={index}
                    data-stream="stderr"
                    className="block border-s-2 border-danger ps-2 text-danger"
                  >
                    {/* The label is the interface's words, in its own
                        direction and family inside the left-to-right output,
                        so an Arabic label keeps its colon at its end. */}
                    <span dir={pageDirection} className="font-sans text-text-muted">
                      {t("errorOutput")}:
                    </span>{" "}
                    {chunk.text}
                  </span>
                ) : (
                  <span
                    key={index}
                    data-stream={chunk.stream}
                    className={cx(chunk.stream === "input" && "font-semibold")}
                  >
                    {chunk.text}
                  </span>
                ),
              )}
            </pre>
          )}
          {awaitingInput && (
            <InputLine
              prompt={shown.prompt}
              sendInput={(line) => {
                const sent = sendInput(line);
                if (sent.ok) setAnswered(true);
                return sent;
              }}
              endInput={endInput}
              workspaceRef={workspaceRef}
              afterAnswer={answered}
            />
          )}
          {result?.truncated === true && (
            <p className="mbs-2 text-base text-text-muted">
              {t("truncated", { limit: OUTPUT_LIMIT })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function InputLine({
  prompt,
  sendInput,
  endInput,
  workspaceRef,
  afterAnswer,
}: {
  prompt: string | undefined;
  sendInput: (line: string) => InputRequest;
  endInput: () => void;
  workspaceRef: RefObject<HTMLElement | null>;
  /** Whether this run's last answer was sent from an input line. */
  afterAnswer: () => boolean;
}) {
  const t = useTranslations("workspace");
  const [answer, setAnswer] = useState("");
  const [refused, setRefused] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    // Only when focus is in the workspace (section 6.3): a learner reading
    // elsewhere on the page is not pulled away. After an answer, focus was in
    // the input line that went away, so it is on the body.
    const root = workspaceRef.current;
    const active = document.activeElement;
    const fell = afterAnswer() && (active === null || active === document.body);
    if (root !== null && (root.contains(active) || fell)) field.current?.focus();
  }, [workspaceRef, afterAnswer]);

  return (
    <form
      className="flex flex-wrap items-center gap-2 mbs-1"
      onSubmit={(event) => {
        event.preventDefault();
        const sent = sendInput(answer);
        // A refused answer stays in the field, with the reason.
        setRefused(!sent.ok);
        if (sent.ok) setAnswer("");
      }}
    >
      <label htmlFor={id} className="font-mono text-code whitespace-pre-wrap text-text">
        {/* The program's prompt reads left to right on an Arabic page too
            (NFR-I18N-03), so its question mark stays at its end. */}
        {prompt === undefined ? (
          <span className="font-sans text-base text-text-muted">{t("answerLabel")}</span>
        ) : (
          <span dir="ltr">{prompt}</span>
        )}
      </label>
      <input
        ref={field}
        id={id}
        value={answer}
        maxLength={STDIN_LINE_LENGTH_LIMIT}
        aria-invalid={refused}
        aria-describedby={refused ? `${id}-refused` : undefined}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className="min-h-target min-w-(--console-answer-min) flex-1 rounded-control border border-border-control bg-bg px-3 font-mono text-code text-text aria-invalid:border-danger"
        onChange={(event) => {
          setAnswer(event.target.value);
        }}
      />
      <Button variant="secondary" type="submit">
        {t("send")}
      </Button>
      <Button variant="secondary" onPress={endInput}>
        {t("endInput")}
      </Button>
      {refused && (
        <p id={`${id}-refused`} className="w-full text-base text-danger">
          {t("answerRefused", { limit: STDIN_LINE_LENGTH_LIMIT })}
        </p>
      )}
    </form>
  );
}
