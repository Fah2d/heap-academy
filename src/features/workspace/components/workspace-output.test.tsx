// @vitest-environment jsdom
import { act, cleanup, fireEvent, render as renderBare, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createTranslator } from "next-intl";
import { type ReactElement, type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NearMiss } from "@/grader/compare";
import type { TestResult } from "@/grader/grade";
import type { TestCase, TestCaseId } from "@/grader/test-case";
import { catalogs, MessagesProvider } from "@/messages/testing";
import { failureWords, learnerErrorSuggestion, type NearMissWord } from "@/messages/workspace";
import type { RunId } from "@/runtime/protocol";
import { INITIAL_VIEW, type RuntimeView } from "../client/runtime-view";
import { errorFacts } from "../client/workspace-view";
import { ConsolePanel } from "./console-panel";
import { Hints } from "./hints";
import { LearnerErrorView } from "./learner-error-view";
import { TestsPanel, testNameFont } from "./tests-panel";
import { codeParts } from "./text-with-code";

// T-07: everything a program, a test case or a hint carries is shown as text.
// Markup stays characters, and terminal control sequences are removed.

const MARKUP = `<img src=x onerror="document.title='owned'"><script>document.title='owned'</script>`;
const TITLE_SEQUENCE = "\u001b]0;renamed\u0007";
const CLEAR_SEQUENCE = "\u001b[2J";
const PAYLOAD = `${MARKUP}${TITLE_SEQUENCE}${CLEAR_SEQUENCE}`;

const words = catalogs.en.workspace;
const t = createTranslator({ locale: "en", messages: catalogs.en, namespace: "workspace" });

/** Renders under the English catalog, as the app does. */
const render = (ui: ReactElement) => renderBare(ui, { wrapper: MessagesProvider });

// jsdom draws nothing, so it has no scrollIntoView; the panel calls it to show
// the completion line.
const scrolled = vi.fn<(options?: ScrollIntoViewOptions) => void>();
Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: scrolled });

afterEach(() => {
  cleanup();
  document.title = "";
  scrolled.mockClear();
});

function expectInert(container: HTMLElement) {
  expect(container.querySelectorAll("img, script")).toHaveLength(0);
  expect(container.textContent).not.toContain("\u001b");
  expect(container.textContent).not.toContain("\u0007");
  expect(document.title).not.toBe("owned");
}

const ignore = () => undefined;
const consoleProps = {
  awaitingInput: false,
  batchInput: "",
  onBatchInput: ignore,
  sendInput: () => ({ ok: true }) as const,
  endInput: ignore,
  onGoToLine: ignore,
  workspaceRef: { current: null },
  answered: () => false,
  setAnswered: () => undefined,
};

/** The workspace keeps the count; this holds it as the workspace does. */
function CountedHints({ hints }: { hints: readonly string[] }) {
  const [shown, setShown] = useState(0);
  return (
    <Hints
      hints={hints}
      shown={shown}
      onShow={() => {
        setShown((current) => current + 1);
      }}
    />
  );
}

describe("[NFR-I18N-03] the console on an Arabic page", () => {
  it("lays the program's output out left to right", () => {
    const view: RuntimeView = {
      ...INITIAL_VIEW,
      status: "ready",
      output: [{ stream: "stdout", text: 'print("Done.")\n' }],
    };
    render(
      <div dir="rtl">
        <ConsolePanel {...consoleProps} view={view} />
      </div>,
    );
    expect(screen.getByTestId("console-output").getAttribute("dir")).toBe("ltr");
  });

  // WP-13.2 design review, round 2: the standard error label is the
  // interface's Arabic, in the page's direction and family, so its colon
  // sits at its end.
  it("sets the standard error label right to left, in the page's family", () => {
    const view: RuntimeView = {
      ...INITIAL_VIEW,
      status: "ready",
      output: [{ stream: "stderr", text: "Traceback\n" }],
    };
    renderArabic(<ConsolePanel {...consoleProps} view={view} />);
    const label = screen.getByText(`${catalogs.ar.workspace.errorOutput}:`);
    expect(label.getAttribute("dir")).toBe("rtl");
    expect(label.className.split(/\s+/)).toContain("font-sans");
  });
});

describe("[T-07] the console", () => {
  it("shows standard output and standard error as text, without control sequences", () => {
    const view: RuntimeView = {
      ...INITIAL_VIEW,
      status: "ready",
      output: [
        { stream: "stdout", text: `${PAYLOAD}\n` },
        { stream: "stderr", text: `${PAYLOAD}\n` },
      ],
    };
    const { container } = render(<ConsolePanel {...consoleProps} view={view} />);
    expect(screen.getByTestId("console-output").textContent).toContain(MARKUP);
    expectInert(container);
  });

  it("shows a prompt and Python's error message as text", () => {
    const view: RuntimeView = {
      ...INITIAL_VIEW,
      status: "ready",
      output: [{ stream: "stdout", text: PAYLOAD }],
      result: {
        runId: "run-1" as RunId,
        outcome: { kind: "runtime", message: `ValueError: ${PAYLOAD}`, line: 2 },
        truncated: false,
        durationMs: 5,
      },
    };
    const { container } = render(<ConsolePanel {...consoleProps} view={view} awaitingInput />);
    expect(container.textContent).toContain(`ValueError: ${MARKUP}`);
    // The prompt is the label's text, left to right on any page (NFR-I18N-03).
    const prompt = screen.getByText(MARKUP, { selector: "label > span" });
    expect(prompt.getAttribute("dir")).toBe("ltr");
    expectInert(container);
  });
});

describe("[FR-WSP-08] the answers box", () => {
  it("appears only once Python has said it cannot pause for input", () => {
    for (const status of ["idle", "loading", "failed"] as const) {
      render(<ConsolePanel {...consoleProps} view={{ ...INITIAL_VIEW, status }} />);
      expect(screen.queryByLabelText(words.batchLabel)).toBeNull();
      cleanup();
    }
    render(<ConsolePanel {...consoleProps} view={{ ...INITIAL_VIEW, status: "ready" }} />);
    expect(screen.getByLabelText(words.batchLabel)).toBeTruthy();
  });
});

const hostileTest: TestCase = {
  id: "hostile" as TestCaseId,
  name: MARKUP,
  stdin: `${MARKUP}\n`,
  afterCode: `print(${JSON.stringify(MARKUP)})`,
  expected: MARKUP,
  match: "exact",
  hint: MARKUP,
};

const failed = (error?: Extract<TestResult, { status: "failed" }>["error"]): TestResult => ({
  testCaseId: hostileTest.id,
  status: "failed",
  reason: error === undefined ? "mismatch" : "after_code_error",
  actual: PAYLOAD,
  truncated: false,
  ...(error !== undefined && { error }),
  harnessVersion: "7",
});

const summary = { total: 1, passed: 0, failed: 1, notRun: 0, allPassed: false, timeLimit: false };

describe("[NFR-I18N-03] [NFR-I18N-04] a test case name's family", () => {
  it("is Plex Mono for an English name and the page's sans family for an Arabic one", () => {
    expect(testNameFont("Greets Sara by name")).toBe("font-mono");
    expect(testNameFont("Prints `3`, `2`, `1`")).toBe("font-mono");
    expect(testNameFont("يحيّي سارة باسمها")).toBe("font-sans");
    expect(testNameFont("يطبع `I am learning Python.`")).toBe("font-sans");
  });
});

/** Renders under the Arabic catalog, as an `/ar` page does. */
const renderArabic = (ui: ReactElement) =>
  renderBare(ui, {
    wrapper: ({ children }) => <MessagesProvider locale="ar">{children}</MessagesProvider>,
  });

describe("[NFR-I18N-04] test case texts on an Arabic page", () => {
  const arabicTest: TestCase = {
    ...hostileTest,
    id: "arabic" as TestCaseId,
    name: "`print` يطبع الرسالة",
    hint: 'استخدم `print("Hello")`',
  };
  const englishTest: TestCase = {
    ...hostileTest,
    id: "english" as TestCaseId,
    name: "Prints the message",
    hint: "Use `print`",
  };

  it("draws a name's backticked code as code, so it keeps its order in a right-to-left name", () => {
    renderArabic(
      <TestsPanel
        tests={[arabicTest]}
        languages={{ arabic: { name: "ar", hint: "ar" } }}
        results={[]}
        summary={undefined}
        checking={false}
        checkEnded={false}
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );
    const code = screen.getByText("print", { selector: "code" });
    const name = code.parentElement;
    expect(name?.textContent).toBe("print يطبع الرسالة");
    expect(name?.hasAttribute("lang")).toBe(false);
    expect(name?.hasAttribute("dir")).toBe(false);
    expect(name?.className).toContain("font-sans");
  });

  it("marks an English name and hint as English, left to right", () => {
    renderArabic(
      <TestsPanel
        tests={[englishTest]}
        languages={{ english: { name: "en", hint: "en" } }}
        results={[{ ...failed(), testCaseId: englishTest.id }]}
        summary={summary}
        checking={false}
        checkEnded
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );
    const name = screen.getByText("Prints the message");
    expect(name.getAttribute("lang")).toBe("en");
    expect(name.getAttribute("dir")).toBe("ltr");
    const hint = screen.getByText("print", { selector: "code" }).parentElement;
    expect(hint?.textContent).toBe("Use print");
    expect(hint?.getAttribute("lang")).toBe("en");
    expect(hint?.getAttribute("dir")).toBe("ltr");
  });

  it("marks a name and its hint each by its own language", () => {
    renderArabic(
      <TestsPanel
        tests={[{ ...arabicTest, hint: "Use quotes" }]}
        languages={{ arabic: { name: "ar", hint: "en" } }}
        results={[{ ...failed(), testCaseId: arabicTest.id }]}
        summary={summary}
        checking={false}
        checkEnded
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );
    const name = screen.getByText("print", { selector: "code" }).parentElement;
    expect(name?.hasAttribute("lang")).toBe(false);
    const hint = screen.getByText("Use quotes");
    expect(hint.getAttribute("lang")).toBe("en");
    expect(hint.getAttribute("dir")).toBe("ltr");
  });

  it("marks an English hint as English and leaves an Arabic one to the page", () => {
    renderArabic(
      <Hints
        hints={["تلميح بالعربية", "An English hint"]}
        languages={["ar", "en"]}
        shown={2}
        onShow={ignore}
      />,
    );
    expect(screen.getByText("تلميح بالعربية").hasAttribute("lang")).toBe(false);
    const english = screen.getByText("An English hint");
    expect(english.getAttribute("lang")).toBe("en");
    expect(english.getAttribute("dir")).toBe("ltr");
  });
});

describe("[NFR-I18N-04] backticks in a plain text", () => {
  it("splits each pair into a code part and leaves a lone backtick as typed", () => {
    expect(codeParts("Use `print` and `input`.")).toEqual([
      { code: false, text: "Use " },
      { code: true, text: "print" },
      { code: false, text: " and " },
      { code: true, text: "input" },
      { code: false, text: "." },
    ]);
    expect(codeParts("`x`")).toEqual([{ code: true, text: "x" }]);
    expect(codeParts("a ` b")).toEqual([{ code: false, text: "a ` b" }]);
    expect(codeParts("empty `` pair")).toEqual([{ code: false, text: "empty `` pair" }]);
  });
});

describe("[T-07] the tests panel", () => {
  it("shows a test case's name, input, follow-up code, expected output, actual output and hint as text", () => {
    const { container } = render(
      <TestsPanel
        tests={[hostileTest]}
        results={[failed()]}
        summary={summary}
        checking={false}
        checkEnded
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );
    expect(screen.getAllByText(MARKUP).length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText(words.hint)).toBeTruthy();
    expectInert(container);
  });

  it("shows the name follow-up code missed, and an error message, as text", () => {
    const { container, unmount } = render(
      <TestsPanel
        tests={[hostileTest]}
        results={[failed({ kind: "runtime", message: "NameError", missingName: PAYLOAD })]}
        summary={summary}
        checking={false}
        checkEnded
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );
    expect(container.textContent).toContain(MARKUP);
    expectInert(container);
    unmount();

    const second = render(
      <TestsPanel
        tests={[hostileTest]}
        results={[failed({ kind: "runtime", message: `TypeError: ${PAYLOAD}`, line: 1 })]}
        summary={summary}
        checking={false}
        checkEnded
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );
    expect(second.container.textContent).toContain(`TypeError: ${MARKUP}`);
    expectInert(second.container);
  });
});

describe("[T-07] the error view and hints", () => {
  it("shows an error message as text", () => {
    const { container } = render(
      <LearnerErrorView
        error={{ kind: "syntax", message: MARKUP, line: 3 }}
        strategy="batch"
        onGoToLine={ignore}
      />,
    );
    expect(container.textContent).toContain(MARKUP);
    expectInert(container);
  });

  it("shows a hint as text", async () => {
    const { container } = render(<CountedHints hints={[MARKUP]} />);
    await userEvent.click(screen.getByRole("button"));
    expect(screen.getByText(MARKUP)).toBeTruthy();
    expectInert(container);
  });
});

describe("[FR-WSP-23] the error view explains a common Python error", () => {
  it("puts one sentence on what the error means under Python's message", () => {
    render(
      <LearnerErrorView
        error={{ kind: "runtime", message: "ZeroDivisionError: division by zero", line: 7 }}
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );
    const message = screen.getByText("ZeroDivisionError: division by zero");
    const explanation = screen.getByText(words.pythonErrors.ZeroDivisionError);
    // Read in this order: Python's message, then what it means, then the line.
    expect(message.nextElementSibling).toBe(explanation);
    expect(
      explanation.compareDocumentPosition(
        screen.getByRole("button", { name: t("goToLine", { line: 7 }) }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows the syntax suggestion, not an explanation, for a syntax error that is not about indentation", () => {
    render(
      <LearnerErrorView
        error={{ kind: "syntax", message: "SyntaxError: invalid syntax", line: 3 }}
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );
    expect(
      screen.getByText(learnerErrorSuggestion(t, "syntax", errorFacts(3), "interactive") ?? ""),
    ).toBeTruthy();
  });
});

describe("[FR-GRD-07] the tests panel names a near miss", () => {
  const greets: TestCase = {
    id: "greets" as TestCaseId,
    name: "Greets Sara",
    stdin: "",
    afterCode: "",
    expected: "Hello, Sara!",
    match: "normalized",
    hint: "",
  };
  const showFailure = (actual: string, overrides: Partial<{ truncated: boolean }> = {}) =>
    render(
      <TestsPanel
        tests={[greets]}
        results={[
          {
            testCaseId: greets.id,
            status: "failed",
            reason: "mismatch",
            actual,
            truncated: overrides.truncated ?? false,
            harnessVersion: "7",
          },
        ]}
        summary={summary}
        checking={false}
        checkEnded
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );

  it.each([
    ["hello, sara!", "letter_case"],
    ["Hello,Sara!", "spaces"],
    ["Hello Sara", "punctuation"],
  ] as const)("after %j it says the only difference is %s", (actual, kind) => {
    showFailure(actual);
    expect(
      screen.getByText(`${failureWords(t, "mismatch", 5)} ${words.nearMiss[kind]}`),
    ).toBeTruthy();
  });

  it("never wraps an output, so a wrap cannot hide a missing space", () => {
    showFailure("Hello,Sara!");
    const actual = screen.getByText("Hello,Sara!", { selector: "pre" });
    expect(actual.className).toContain("whitespace-pre ");
    expect(actual.className).not.toContain("whitespace-pre-wrap");
    // It scrolls sideways, so a keyboard can reach it.
    expect(actual.tabIndex).toBe(0);
  });

  it("names a missing last line", () => {
    cleanup();
    render(
      <TestsPanel
        tests={[{ ...greets, expected: "3\n2\n1\nLift off" }]}
        results={[
          {
            testCaseId: greets.id,
            status: "failed",
            reason: "mismatch",
            actual: "3\n2\n1\n",
            truncated: false,
            harnessVersion: "7",
          },
        ]}
        summary={summary}
        checking={false}
        checkEnded
        strategy="interactive"
        onGoToLine={ignore}
      />,
    );
    expect(screen.getByText(new RegExp(words.nearMiss.missing_last_line))).toBeTruthy();
  });

  it("says nothing more when the output is simply different", () => {
    showFailure("Goodbye");
    expect(screen.getByText(failureWords(t, "mismatch", 5))).toBeTruthy();
  });

  it("says nothing more when the output was cut, which is its own reason", () => {
    showFailure("hello, sara!", { truncated: true });
    expect(screen.queryByText(new RegExp(words.nearMiss.letter_case))).toBeNull();
  });
});

// The page's words cover every kind the grader names, and no other.
const nearMissKinds: [NearMiss] extends [NearMissWord]
  ? [NearMissWord] extends [NearMiss]
    ? true
    : never
  : never = true;
void nearMissKinds;

describe("[FR-WSP-05] a check's rows appear one at a time (docs/spec/10-redesign-plan.md section 2)", () => {
  const second: TestCase = { ...hostileTest, id: "second" as TestCaseId, name: "Second case" };
  const both = [hostileTest, second];
  const passedBoth = {
    total: 2,
    passed: 2,
    failed: 0,
    notRun: 0,
    allPassed: true,
    timeLimit: false,
  };
  const passed = (id: TestCaseId): TestResult => ({
    testCaseId: id,
    status: "passed",
    actual: "",
    truncated: false,
    harnessVersion: "7",
  });
  let reduce = false;

  beforeEach(() => {
    reduce = false;
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" && reduce,
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function Panel({ checked, action }: { checked: boolean; action?: ReactNode }) {
    return (
      <TestsPanel
        tests={both}
        results={checked ? [passed(hostileTest.id), passed(second.id)] : []}
        summary={checked ? passedBoth : undefined}
        completion={checked ? "Lesson complete" : undefined}
        action={action}
        checking={false}
        checkEnded={checked}
        strategy="interactive"
        onGoToLine={ignore}
      />
    );
  }

  const statuses = () =>
    [...document.querySelectorAll("[data-test-status]")].map((row) =>
      row.getAttribute("data-test-status"),
    );
  const summaryText = t("summary", { passed: 2, total: 2 });

  it("shows a row every 380 ms, then the summary and the completion, and the bar fills as rows pass", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Panel checked={false} />);
    rerender(<Panel checked />);
    expect(statuses()).toEqual(["passed", "not_run"]);
    expect(screen.queryByRole("heading", { name: summaryText })).toBeNull();
    expect(screen.queryByText("Lesson complete")).toBeNull();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
    expect(document.querySelector("[data-test-status='passed']")?.className).toContain(
      "animate-rise",
    );
    act(() => {
      vi.advanceTimersByTime(380);
    });
    expect(statuses()).toEqual(["passed", "passed"]);
    expect(screen.getByRole("heading", { name: summaryText })).toBeTruthy();
    expect(screen.getByText("Lesson complete").closest("[data-completion]")?.className).toContain(
      "animate-rise-card",
    );
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("2");
    // The completion comes after the rows, so the results stay in view
    // (03-experience.md section 6.6).
    const rows = document.querySelectorAll("[data-test-status]");
    expect(
      rows[rows.length - 1]?.compareDocumentPosition(
        screen.getByText("Lesson complete").closest("[data-completion]") ?? document.body,
      ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // Focus lands on the summary once it is there, and the completion below
    // the rows is scrolled into view, only as far as needed.
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: summaryText }));
    expect(scrolled).toHaveBeenCalledWith({ block: "nearest" });
  });

  it("[FR-WSP-11] puts the next lesson under the completion line, once it is there", () => {
    // docs/spec/13-lesson-declutter-plan.md section 1.5: after a pass, the
    // completion block carries the screen's one main action.
    vi.useFakeTimers();
    const next = <a href="/learn/python-basics/add">Next lesson: Add</a>;
    const { rerender } = render(<Panel checked={false} action={next} />);
    expect(screen.queryByRole("link")).toBeNull();
    rerender(<Panel checked action={next} />);
    expect(screen.queryByRole("link")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(380);
    });
    const link = screen.getByRole("link", { name: "Next lesson: Add" });
    expect(
      screen
        .getByText("Lesson complete")
        .closest("[data-completion]")
        ?.compareDocumentPosition(link),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("[NFR-A11Y-08] shows every row and the summary at once under reduced motion, with no rise", () => {
    reduce = true;
    const { rerender } = render(<Panel checked={false} />);
    rerender(<Panel checked />);
    expect(statuses()).toEqual(["passed", "passed"]);
    expect(screen.getByRole("heading", { name: summaryText })).toBeTruthy();
    expect(document.querySelector(".animate-rise")).toBeNull();
  });

  it("shows results that were there when the panel opened whole, with no replay", () => {
    vi.useFakeTimers();
    render(<Panel checked />);
    expect(statuses()).toEqual(["passed", "passed"]);
    expect(screen.getByRole("heading", { name: summaryText })).toBeTruthy();
    expect(document.querySelector(".animate-rise")).toBeNull();
  });

  const third: TestCase = { ...hostileTest, id: "third" as TestCaseId, name: "Third case" };
  const three = [hostileTest, second, third];
  const passedThree = { ...passedBoth, total: 3, passed: 3 };
  const threeText = t("summary", { passed: 3, total: 3 });

  function Three({
    results,
    summary,
    completion,
    ending,
    action,
    invitation,
    wide = false,
  }: {
    results: TestResult[];
    summary: typeof passedThree | undefined;
    completion?: string;
    ending?: string;
    action?: ReactNode;
    invitation?: ReactNode;
    wide?: boolean;
  }) {
    return (
      <>
        <button type="button">Elsewhere</button>
        <TestsPanel
          tests={three}
          results={results}
          summary={summary}
          checking={summary === undefined && results.length > 0}
          checkEnded={summary !== undefined}
          completion={completion}
          ending={ending}
          action={action}
          invitation={invitation}
          scrollToAction={wide}
          strategy="interactive"
          onGoToLine={ignore}
        />
      </>
    );
  }
  const all = three.map((test) => passed(test.id));

  it("scrolls the completion line into view when it arrives after the summary", () => {
    reduce = true;
    const { rerender } = render(<Three results={[]} summary={undefined} />);
    rerender(<Three results={all} summary={passedThree} />);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: threeText }));
    expect(scrolled).not.toHaveBeenCalled();
    // The pass is kept a moment later, and the line appears below the rows.
    rerender(<Three results={all} summary={passedThree} completion="Lesson complete" />);
    // First to the line, then back as far as the focused summary needs.
    expect(scrolled.mock.contexts).toEqual([
      screen.getByText("Lesson complete").closest("[data-completion]"),
      screen.getByRole("heading", { name: threeText }),
    ]);
    expect(scrolled).toHaveBeenCalledWith({ block: "nearest" });
  });

  /** jsdom lays nothing out: the panel says it has room to scroll 1000 px on. */
  function giveRoom() {
    const panel = document.querySelector<HTMLElement>("[data-scroll-panel]");
    if (panel === null) throw new Error("no panel");
    Object.defineProperty(panel, "scrollHeight", { configurable: true, value: 1250 });
    Object.defineProperty(panel, "clientHeight", { configurable: true, value: 250 });
  }

  it("[FR-WSP-24] from 768 px, scrolls the panel by what completionScroll works out from the boxes", async () => {
    // docs/spec/14-launch-gaps-plan.md section 2.1, with the order and the
    // arithmetic tested in completion-scroll.test.ts. Here: the panel is
    // the nearest ancestor that scrolls, and the boxes are read from the page.
    reduce = true;
    const boxes: Record<string, [number, number]> = {
      panel: [500, 750],
      "data-summary": [400, 427],
      "data-test-status": [440, 480],
      "data-completion": [560, 590],
      "data-completion-action": [610, 654],
      "data-invitation-host": [700, 860],
    };
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      const key = this.hasAttribute("data-scroll-panel")
        ? "panel"
        : Object.keys(boxes).find((name) => this.hasAttribute(name));
      const [top, bottom] = key === undefined ? [0, 0] : (boxes[key] ?? [0, 0]);
      return DOMRect.fromRect({ x: 0, y: top, width: 100, height: bottom - top });
    });
    const action = <a href="/courses/python-basics">Back to the course</a>;
    const invitation = <p>Save your progress</p>;
    const inPanel = (ui: ReactElement) => (
      <div data-scroll-panel style={{ overflowY: "auto" }}>
        {ui}
      </div>
    );
    const { rerender } = render(inPanel(<Three results={[]} summary={undefined} wide />));
    rerender(inPanel(<Three results={all} summary={passedThree} wide />));
    giveRoom();
    rerender(
      inPanel(
        <Three
          results={all}
          summary={passedThree}
          completion="Lesson complete"
          ending="Course complete."
          action={action}
          invitation={invitation}
          wide
        />,
      ),
    );
    // Once the fonts are in (at once here: jsdom has no font loading).
    await act(async () => {
      await Promise.resolve();
    });
    // The end of the block comes into view (860 + 8 - 750), then back as far
    // as the line needs (560 - 118 = 442, 58 above the edge): 60 in all.
    expect(document.querySelector<HTMLElement>("[data-scroll-panel]")?.scrollTop).toBe(60);
    expect(scrolled).not.toHaveBeenCalled();
    // Focus still goes to the summary (section 2.1: focus does not change).
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: threeText }));
    spy.mockRestore();
  });

  it("[FR-WSP-24] below 768 px, keeps the focused summary in view as before, action or not", () => {
    // Section 2.1: below 768 px nothing changes.
    reduce = true;
    const action = <a href="/learn/python-basics/next">Next lesson</a>;
    const { rerender } = render(<Three results={[]} summary={undefined} />);
    rerender(<Three results={all} summary={passedThree} />);
    rerender(
      <Three results={all} summary={passedThree} completion="Lesson complete" action={action} />,
    );
    expect(scrolled.mock.contexts).toEqual([
      document.querySelector("[data-completion]"),
      screen.getByRole("heading", { name: threeText }),
    ]);
  });

  it("[FR-WSP-25] puts the course's line under the completion line and above the action", () => {
    reduce = true;
    const action = <a href="/learn/python-basics/first">Go to your next lesson</a>;
    render(
      <Three
        results={all}
        summary={passedThree}
        completion="Lesson complete"
        ending="1 lesson left in this course."
        action={action}
      />,
    );
    const line = screen.getByText("1 lesson left in this course.");
    expect(line.hasAttribute("data-course-ending")).toBe(true);
    // The size of the summary's heading, not a second --text-2xl line.
    expect(line.className).toContain("text-lg");
    expect(line.className).not.toContain("text-2xl");
    const completion = screen.getByText("Lesson complete").closest("[data-completion]");
    expect(completion?.compareDocumentPosition(line)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      line.compareDocumentPosition(screen.getByRole("link", { name: "Go to your next lesson" })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("[FR-WSP-24] scrolls to the action even when focus did not go to the summary", async () => {
    // Focus left the page's control without a key or a pointer, so it is not
    // taken back; the action still comes into view.
    vi.useFakeTimers();
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      const [top, bottom] = this.hasAttribute("data-scroll-panel")
        ? [500, 750]
        : this.hasAttribute("data-completion-action")
          ? [800, 844]
          : this.hasAttribute("data-completion")
            ? [760, 790]
            : [0, 0];
      return DOMRect.fromRect({ x: 0, y: top, width: 100, height: bottom - top });
    });
    const action = <a href="/learn/python-basics/next">Next lesson</a>;
    const inPanel = (ui: ReactElement) => (
      <div data-scroll-panel style={{ overflowY: "auto" }}>
        {ui}
      </div>
    );
    const { rerender } = render(inPanel(<Three results={[]} summary={undefined} wide />));
    rerender(inPanel(<Three results={all} summary={passedThree} wide />));
    const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
    act(() => {
      elsewhere.focus();
      vi.advanceTimersByTime(760);
    });
    expect(document.activeElement).toBe(elsewhere);
    giveRoom();
    rerender(
      inPanel(
        <Three
          results={all}
          summary={passedThree}
          completion="Lesson complete"
          action={action}
          wide
        />,
      ),
    );
    await act(async () => {
      await Promise.resolve();
    });
    // The action, the block's last element, ends 8 px above the panel's edge.
    expect(document.querySelector<HTMLElement>("[data-scroll-panel]")?.scrollTop).toBe(
      844 + 8 - 750,
    );
    expect(document.activeElement).toBe(elsewhere);
    spy.mockRestore();
  });

  it("does not scroll when the learner acted before the completion line arrived", () => {
    reduce = true;
    const { rerender } = render(<Three results={[]} summary={undefined} />);
    rerender(<Three results={all} summary={passedThree} />);
    const summary = screen.getByRole("heading", { name: threeText });
    expect(document.activeElement).toBe(summary);
    act(() => {
      fireEvent.keyDown(summary, { key: "Tab" });
    });
    rerender(<Three results={all} summary={passedThree} completion="Lesson complete" />);
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("does not scroll when focus never went to the summary, as when the panel opens on results", () => {
    reduce = true;
    const { rerender } = render(<Three results={all} summary={passedThree} />);
    expect(document.activeElement).not.toBe(screen.getByRole("heading", { name: threeText }));
    rerender(<Three results={all} summary={passedThree} completion="Lesson complete" />);
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("reveals every row of three, one per interval, and only then the summary", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Three results={[]} summary={undefined} />);
    rerender(<Three results={all} summary={passedThree} />);
    expect(statuses()).toEqual(["passed", "not_run", "not_run"]);
    act(() => {
      vi.advanceTimersByTime(380);
    });
    expect(statuses()).toEqual(["passed", "passed", "not_run"]);
    expect(screen.queryByRole("heading", { name: threeText })).toBeNull();
    act(() => {
      vi.advanceTimersByTime(380);
    });
    expect(statuses()).toEqual(["passed", "passed", "passed"]);
    expect(screen.getByRole("heading", { name: threeText })).toBeTruthy();
  });

  it("keeps rows whose results streamed in during the check, and reveals only the rest", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Three results={[]} summary={undefined} />);
    rerender(<Three results={all.slice(0, 2)} summary={undefined} />);
    expect(statuses()).toEqual(["passed", "passed", "not_run"]);
    rerender(<Three results={all} summary={passedThree} />);
    // The two rows already seen do not go back to "not run".
    expect(statuses()).toEqual(["passed", "passed", "not_run"]);
    act(() => {
      vi.advanceTimersByTime(380);
    });
    expect(statuses()).toEqual(["passed", "passed", "passed"]);
    expect(screen.getByRole("heading", { name: threeText })).toBeTruthy();
    // Only the row the reveal added rises in; the two seen stay still.
    const rows = [...document.querySelectorAll("[data-test-status]")];
    expect(rows.map((row) => row.classList.contains("animate-rise"))).toEqual([false, false, true]);
  });

  it("[NFR-A11Y-03] gives the summary focus when focus was on a streamed row that is drawn again", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Three results={[]} summary={undefined} />);
    rerender(<Three results={all.slice(0, 2)} summary={undefined} />);
    const row = document.querySelector("[data-test-status='passed'] button");
    if (!(row instanceof HTMLElement)) throw new Error("no row button");
    act(() => {
      row.focus();
    });
    rerender(<Three results={all} summary={passedThree} />);
    act(() => {
      vi.advanceTimersByTime(380);
    });
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: threeText }));
  });

  it("[NFR-A11Y-03] leaves focus where it is when the learner goes on typing while the rows appear", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Three results={[]} summary={undefined} />);
    const editor = screen.getByRole("button", { name: "Elsewhere" });
    act(() => {
      editor.focus();
    });
    rerender(<Three results={all} summary={passedThree} />);
    act(() => {
      fireEvent.keyDown(editor, { key: "a" });
      vi.advanceTimersByTime(760);
    });
    expect(screen.getByRole("heading", { name: threeText })).toBeTruthy();
    expect(document.activeElement).toBe(editor);
  });

  it("[NFR-A11Y-03] leaves focus where the learner moved it while the rows appeared", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Three results={[]} summary={undefined} />);
    rerender(<Three results={all} summary={passedThree} />);
    const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
    act(() => {
      elsewhere.focus();
      vi.advanceTimersByTime(760);
    });
    expect(screen.getByRole("heading", { name: threeText })).toBeTruthy();
    expect(document.activeElement).toBe(elsewhere);
  });
});
