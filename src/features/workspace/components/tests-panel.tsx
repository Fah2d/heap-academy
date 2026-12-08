"use client";

import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { nearMiss } from "@/grader/compare";
import type { CheckSummary, TestResult } from "@/grader/grade";
import type { TestCase } from "@/grader/test-case";
import { failureWords } from "@/messages/workspace";
import { Disclosure, type Locale, ProgressBar, Status, type StatusState, textLanguage } from "@/ui";
import { cx } from "@/ui/class-names";
import { CheckmarkFilled } from "@/ui/icons";
import { consoleText } from "@/domain/workspace/console-text";
import { completionScroll, type Span } from "../client/completion-scroll";
import { useStaggeredReveal } from "../client/staggered-reveal";
import { testError, TIME_LIMIT_SECONDS } from "../client/workspace-view";
import { LearnerErrorView } from "./learner-error-view";
import { TextWithCode } from "./text-with-code";

// Arabic letters, in the Arabic block and its supplements and presentation forms.
const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/**
 * The family a test case name is set in. DESIGN.md sets names in Plex Mono,
 * which has no Arabic letters; its fallbacks draw Arabic as separate
 * monospaced glyphs. A name written in Arabic (WP-10.3) takes the page's sans
 * family instead, which is Plex Sans Arabic on Arabic pages.
 */
export function testNameFont(name: string): "font-mono" | "font-sans" {
  return ARABIC_SCRIPT.test(name) ? "font-sans" : "font-mono";
}

/** The nearest ancestor that scrolls its content on the block axis. */
function scrollParent(element: Element): Element | null {
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
}

/**
 * An element's box as it will be once nothing is rising into place: the
 * completion line and the last row may still be moving up by their `translate`
 * when the panel scrolls (DESIGN.md section 7), and a box measured mid-rise
 * would leave them cut at the edge once they settle.
 */
function settledBox(element: Element): Span {
  const box = element.getBoundingClientRect();
  const [, y = "0"] = getComputedStyle(element).translate.split(" ");
  const rise = Number.parseFloat(y) || 0;
  return { top: box.top - rise, bottom: box.bottom - rise };
}

/** Room kept below an element brought into view at the panel's bottom edge. */
const SCROLL_MARGIN_PX = 8;

const STATE: Record<TestResult["status"], StatusState> = {
  passed: "pass",
  failed: "fail",
  not_run: "not-run",
};

// The catalog key of each status's words.
const LABEL = {
  passed: "passed",
  failed: "failedTest",
  not_run: "notRun",
} as const satisfies Record<TestResult["status"], string>;

/**
 * The tests panel (docs/spec/03-experience.md section 6.4; FR-WSP-05). Before
 * the first Check it lists what will be checked, each "Not run". After a
 * Check its summary is focused, and announced by the workspace's live region;
 * each test case is a disclosure, and the first failure is open. Expected and
 * actual output are shown as text (T-07); when they almost match, the one
 * difference is named in words (FR-GRD-07).
 */
export function TestsPanel({
  tests,
  languages,
  results,
  summary,
  completion,
  ending,
  action,
  community,
  invitation,
  checking,
  checkEnded,
  strategy,
  onGoToLine,
  scrollToAction = false,
}: {
  tests: readonly TestCase[];
  /** The language of each test case's name and hint, by ID; absent, the page's. */
  languages?: Readonly<Record<string, { name: Locale; hint: Locale }>> | undefined;
  results: readonly TestResult[];
  summary: CheckSummary | undefined;
  /** The completion line once a check passed and the pass is kept (section 6.6). */
  completion?: string | undefined;
  /**
   * The line on the course under the completion line: lessons left, or the
   * course complete (docs/spec/14-launch-gaps-plan.md section 2.2). Absent
   * when the next lesson follows, and in a preview.
   */
  ending?: string | undefined;
  /**
   * The screen's one main action after a pass: the next lesson, the first
   * lesson not completed, or back to the course (section 2.2;
   * docs/spec/13-lesson-declutter-plan.md section 1.5). Absent in a preview.
   */
  action?: ReactNode;
  /**
   * The line that offers the community, under the action once the course is
   * complete (docs/spec/14-launch-gaps-plan.md section 3.4). Absent while its
   * address is not set.
   */
  community?: ReactNode;
  /** The invitation to save progress, below the completion line (FR-AUTH-07). */
  invitation?: ReactNode;
  checking: boolean;
  /** The last thing that ended was a check, so its summary is new. */
  checkEnded: boolean;
  strategy: "interactive" | "batch";
  onGoToLine: (line: number) => void;
  /**
   * From 768 px, where the panel scrolls on its own: after a pass it scrolls
   * to the action (docs/spec/14-launch-gaps-plan.md section 2.1). Below
   * 768 px nothing changes: the focused summary stays in view.
   */
  scrollToAction?: boolean;
}) {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const summaryRef = useRef<HTMLHeadingElement>(null);
  const completionRef = useRef<HTMLParagraphElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const blockRef = useRef<HTMLDivElement>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  const byId = new Map(results.map((result) => [result.testCaseId, result]));
  const firstFailure = results.find((result) => result.status === "failed")?.testCaseId;
  // A check's rows appear one at a time, then its summary (docs/spec/10-redesign-plan.md
  // section 2). Before a check, or while one runs, every row is as it is.
  // How many rows had their results while the check ran: those were seen as
  // they streamed in, and stay. Kept as derived state, updated while rendering.
  const [streamed, setStreamed] = useState(0);
  if (summary === undefined && results.length !== streamed) setStreamed(results.length);
  const reveal = useStaggeredReveal(summary, tests.length, streamed);
  const shownCount = summary === undefined ? tests.length : reveal.shown;
  const complete = summary !== undefined && reveal.shown >= tests.length;
  const passedShown = tests
    .slice(0, shownCount)
    .filter((test) => byId.get(test.id)?.status === "passed").length;

  // Focus moves to the summary when a check's summary appears while the panel
  // is shown, not each time the panel mounts: React Aria mounts only the
  // selected tab, and arrow keys in the tab list would otherwise lose their place.
  // While the rows appear the learner may already be doing something else,
  // such as typing in the editor: focus moves only if they have not pressed a
  // key or a pointer since the check ended, and focus is still where it was.
  // A row that streamed in is drawn again when the check completes, so focus
  // on it falls to the page; that is not the learner's move.
  const shownSummary = useRef(summary);
  const focusWhenEnded = useRef<Element | null>(null);
  const actedSinceEnded = useRef(false);
  const showCompletion = useRef(false);
  useEffect(() => {
    if (summary === undefined) return;
    focusWhenEnded.current = document.activeElement;
    actedSinceEnded.current = false;
    showCompletion.current = false;
    const acted = () => {
      actedSinceEnded.current = true;
    };
    document.addEventListener("keydown", acted, true);
    document.addEventListener("pointerdown", acted, true);
    return () => {
      document.removeEventListener("keydown", acted, true);
      document.removeEventListener("pointerdown", acted, true);
    };
  }, [summary]);
  useEffect(() => {
    if (!complete) return;
    const before = focusWhenEnded.current;
    const now = document.activeElement;
    const stillThere = now === before || (before?.isConnected === false && now === document.body);
    if (
      summary !== undefined &&
      summary !== shownSummary.current &&
      checkEnded &&
      !actedSinceEnded.current
    ) {
      if (stillThere) summaryRef.current?.focus();
      showCompletion.current = true;
    }
    shownSummary.current = summary;
  }, [summary, checkEnded, complete]);
  // The completion block sits below the rows and can arrive a moment after
  // them, once the pass is kept. The panel then scrolls at once (nothing
  // glides). From 768 px, with an action: to the end of the block, back as
  // far as the lesson-complete line needs, then as far as the action needs,
  // and on past a line the top edge would cut (`completionScroll`). Otherwise,
  // as before: just far enough to show the line, then back as far as the
  // focused summary needs.
  useEffect(() => {
    if (!complete || completion === undefined || !showCompletion.current) return;
    showCompletion.current = false;
    // The learner pressed a key or a pointer while the pass was being kept:
    // the panel stays where they left it.
    if (actedSinceEnded.current) return;
    const root = rootRef.current;
    const panel = root === null ? null : scrollParent(root);
    const line = completionRef.current;
    const action = actionRef.current;
    const last = blockRef.current?.lastElementChild;
    if (
      !scrollToAction ||
      root === null ||
      panel === null ||
      line === null ||
      action === null ||
      last == null
    ) {
      line?.scrollIntoView({ block: "nearest" });
      summaryRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }
    // Measured once the site's fonts are in: a font that arrives after the
    // scroll would reflow the lines and leave one cut at the edge. When they
    // are already in, which is the usual case after a check, this is at once.
    let live = true;
    const fonts = typeof document.fonts === "undefined" ? Promise.resolve() : document.fonts.ready;
    void fonts.then(() => {
      if (!live || actedSinceEnded.current) return;
      const summary = root.querySelector(":scope > h3");
      const bar = root.querySelector(":scope > [role='progressbar']");
      // The summary and its bar are one line: the bar is never left alone at
      // the top (WP-14.2 design review, MINOR A).
      const lines = [
        ...(summary === null
          ? []
          : [{ top: settledBox(summary).top, bottom: settledBox(bar ?? summary).bottom }]),
        ...[...root.querySelectorAll(":scope > ol > li")].map(settledBox),
      ];
      panel.scrollTop += completionScroll({
        panel: panel.getBoundingClientRect(),
        last: settledBox(last),
        completion: settledBox(line),
        action: settledBox(action),
        lines,
        margin: SCROLL_MARGIN_PX,
        room: {
          up: panel.scrollTop,
          down: panel.scrollHeight - panel.clientHeight - panel.scrollTop,
        },
      });
    });
    return () => {
      live = false;
    };
  }, [complete, completion, scrollToAction]);

  return (
    <div ref={rootRef} className="flex flex-col gap-3">
      {!complete ? (
        <p className="text-base text-text-muted">
          {checking || summary !== undefined
            ? t("checking")
            : tests.length === 0
              ? t("noTests")
              : t("testsBefore")}
        </p>
      ) : (
        <h3
          ref={summaryRef}
          tabIndex={-1}
          data-summary={summary.allPassed ? "passed" : "failed"}
          className="scroll-mbs-3 text-lg font-semibold text-text outline-none focus-visible:outline-2"
        >
          {t("summary", { passed: summary.passed, total: summary.total })}
        </h3>
      )}
      {summary !== undefined && (
        // Its width eases as each passed row appears.
        <ProgressBar
          label={t("passedLabel")}
          labelVisibility="hidden"
          value={passedShown}
          maxValue={Math.max(tests.length, 1)}
          valueLabel={t("summary", { passed: passedShown, total: tests.length })}
        />
      )}
      <ol className="flex flex-col gap-1">
        {tests.map((test, index) => {
          const shown = index < shownCount;
          const result = shown ? byId.get(test.id) : undefined;
          const status = result?.status ?? "not_run";
          const title = (
            // The name wraps in its own column beside the status, so every
            // row starts its name at the same place (WP-9.1 design review, m4).
            <span className="flex min-w-0 items-baseline gap-x-3">
              <span className="shrink-0">
                <Status state={STATE[status]} label={t(LABEL[status])} />
              </span>
              {/* An English name in an Arabic lesson, where no Arabic was written,
                  is marked English and keeps its own direction. */}
              <span
                {...textLanguage(languages?.[test.id]?.name ?? locale, locale)}
                className={`min-w-0 ${testNameFont(test.name)} text-sm break-words text-text`}
              >
                <TextWithCode text={test.name} />
              </span>
            </span>
          );
          return (
            <li
              key={test.id}
              data-test-status={status}
              className={cx(
                // Only the rows the reveal adds rise in; a row seen while the
                // check ran stays still.
                shown &&
                  index >= streamed &&
                  summary !== undefined &&
                  reveal.staggered &&
                  "animate-rise",
              )}
            >
              {result === undefined || result.status === "not_run" ? (
                <div className="flex min-h-target items-center ps-6">{title}</div>
              ) : (
                <Disclosure
                  key={`${test.id}-${complete ? "done" : "running"}`}
                  title={title}
                  level={4}
                  defaultExpanded={complete && test.id === firstFailure}
                >
                  <TestDetails
                    test={test}
                    hintLanguage={languages?.[test.id]?.hint ?? locale}
                    result={result}
                    strategy={strategy}
                    onGoToLine={onGoToLine}
                  />
                </Disclosure>
              )}
            </li>
          );
        })}
      </ol>
      {complete && completion !== undefined && (
        // From 768 px, room after the block, never brought into view: with it
        // the panel can always scroll one line further, past a summary or
        // row its top edge would cut in half (`completionScroll`).
        <div ref={blockRef} data-completion-block className="flex flex-col gap-3 md:pbe-8">
          {/* DESIGN.md section 7: the pass icon and the words with the XP, at
              --text-2xl, below the rows so the results stay in view
              (03-experience.md section 6.6). It rises into place (section 2). */}
          <p
            ref={completionRef}
            data-completion
            // Room below the line when it is scrolled into view below 768 px
            // and in the preview, so its last fraction of a pixel is not left
            // under the edge.
            className="flex animate-rise-card scroll-mbe-2 items-center gap-2 text-2xl font-semibold text-text"
          >
            <span className="text-success">
              <CheckmarkFilled size={20} aria-hidden="true" />
            </span>
            {completion}
          </p>
          {/* The course's standing, the size of the summary's heading, not a
              second 26 px line (docs/spec/14-launch-gaps-plan.md section 2.2). */}
          {ending !== undefined && (
            <p data-course-ending className="text-lg font-semibold text-text">
              {ending}
            </p>
          )}
          {action != null && (
            <div ref={actionRef} data-completion-action>
              {action}
            </div>
          )}
          {community != null && <div data-completion-community>{community}</div>}
          {invitation != null && (
            // Focus lands here when the learner hides the invitation, and goes on
            // to the summary, which is seen and read out.
            <div
              tabIndex={-1}
              data-invitation-host
              className="outline-none"
              onFocus={(event) => {
                if (event.target === event.currentTarget) summaryRef.current?.focus();
              }}
            >
              {invitation}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Block({ label, text, empty }: { label: string; text: string; empty: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-text-muted">{label}</span>
      {text === "" ? (
        <p className="text-sm text-text-muted">{empty}</p>
      ) : (
        // Never wrapped: a wrap where a space differs would hide the one
        // difference a near miss names (FR-GRD-07). Long lines scroll.
        <pre
          tabIndex={0}
          role="group"
          aria-label={label}
          className="scroll-visible overflow-x-auto rounded-control bg-bg-deep p-2 font-mono text-code whitespace-pre text-text focus-visible:-outline-offset-2 md:bg-surface"
        >
          {text}
        </pre>
      )}
    </div>
  );
}

function TestDetails({
  test,
  hintLanguage,
  result,
  strategy,
  onGoToLine,
}: {
  test: TestCase;
  hintLanguage: Locale;
  result: Exclude<TestResult, { status: "not_run" }>;
  strategy: "interactive" | "batch";
  onGoToLine: (line: number) => void;
}) {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const failed = result.status === "failed";
  // Only a plain mismatch: an error or a cut output is the reason itself.
  const almost =
    failed && result.reason === "mismatch" && !result.truncated
      ? nearMiss(result.actual, test.expected, test.match)
      : undefined;
  return (
    <div className="flex flex-col gap-3 text-sm">
      {failed && (
        <p className="text-base text-text">
          {failureWords(t, result.reason, TIME_LIMIT_SECONDS)}
          {result.error?.missingName !== undefined && (
            <> {t("needsName", { name: consoleText(result.error.missingName) })}</>
          )}
          {almost !== undefined && <> {t(`nearMiss.${almost}`)}</>}
        </p>
      )}
      <Block label={t("input")} text={test.stdin} empty={t("noInput")} />
      {test.afterCode !== "" && <Block label={t("thenThisRuns")} text={test.afterCode} empty="" />}
      <Block label={t("expected")} text={test.expected} empty={t("nothingPrinted")} />
      <Block label={t("actual")} text={consoleText(result.actual)} empty={t("nothingPrinted")} />
      {failed && result.truncated && (
        <p className="text-sm text-text-muted">{t("truncatedShort")}</p>
      )}
      {failed && result.error !== undefined && result.error.missingName === undefined && (
        <LearnerErrorView
          error={testError(result.error)}
          strategy={strategy}
          onGoToLine={onGoToLine}
          headingLevel={5}
        />
      )}
      {failed && test.hint !== "" && (
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-text-muted">{t("hint")}</span>
          <p {...textLanguage(hintLanguage, locale)} className="text-base text-text">
            <TextWithCode text={test.hint} />
          </p>
        </div>
      )}
    </div>
  );
}
