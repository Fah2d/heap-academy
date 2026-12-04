// @vitest-environment jsdom
import {
  act,
  cleanup,
  render as renderInPage,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LessonDocument } from "@/content/markdown";
import type { TestResult } from "@/grader/grade";
import { HARNESS_VERSION } from "@/grader/harness";
import { parseTestCases, type TestCase, type TestCaseId } from "@/grader/test-case";
import {
  arabicFields,
  editorFrame,
  lessonSettings,
  lessonStatus,
  lessonEditor as words,
  structure,
  testCaseList,
  validation,
} from "@/messages/admin";
import { MessagesProvider } from "@/messages/testing";
import type { CheckProgram } from "../client/validate-lesson";
import type { OpenValidationRuntime, PythonState } from "../client/validation-runtime";
import { gradableHash } from "../gradable-hash";
import type { EditorLessonDetail } from "../types";
import { PREVIEW_DELAY_MS } from "./instructions-preview";
import { LessonEditor, type LessonEditorProps, type SaveLesson } from "./lesson-editor";
import type { SetLessonStatus } from "./lesson-status";

// The lesson editor (FR-ADM-04 to FR-ADM-10, NFR-I18N-04;
// docs/spec/10-redesign-plan.md sections 5.1 and 5.2): its header and tabs,
// Save draft and Save and publish through the action with the loaded
// version, the refusals, the unsaved-changes state and warning, the Arabic
// fields, the status moves, and the live preview.

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

// jsdom lays nothing out, and CodeMirror measures text ranges; an empty
// measurement lets the editor run without a layout.
const emptyRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
Range.prototype.getClientRects = () =>
  Object.assign([], { item: () => null }) as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => ({ ...emptyRect, toJSON: () => emptyRect });

/** The editor inside the messages its shared parts (the code editor, the preview) read. */
function render(ui: ReactElement) {
  return renderInPage(ui, { wrapper: MessagesProvider });
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const CHAPTER = "00000000-0000-4000-8000-000000000d01";
const OTHER = "00000000-0000-4000-8000-000000000d02";
const LOADED = "2026-11-22T08:00:00.123456+00:00";
const NEWER = "2026-11-22T08:05:00.654321+00:00";
const STATUS_AT = "2026-11-22T08:06:00.111111+00:00";

const lesson: EditorLessonDetail = {
  id: "00000000-0000-4000-8000-000000000e01",
  courseId: "00000000-0000-4000-8000-000000000c01",
  courseTitle: "Python basics",
  chapterId: CHAPTER,
  chapters: [
    { id: CHAPTER, title: "First steps" },
    { id: OTHER, title: "Loops" },
  ],
  title: "Ask, then answer",
  slug: "ask-then-answer",
  xp: 10,
  status: "draft",
  instructionsMd: "## Ask",
  hints: ["Use input()"],
  starterCode: "# start\n",
  solutionCode: "print(input())\n",
  wrongAnswers: [{ label: "No input", code: 'print("x")' }],
  testCases: [
    {
      id: "t1" as TestCaseId,
      name: "Echoes Ada",
      stdin: "Ada\n",
      afterCode: "",
      expected: "Ada",
      match: "normalized",
      hint: "",
    },
    {
      id: "t2" as TestCaseId,
      name: "Echoes Omar",
      stdin: "Omar\n",
      afterCode: "",
      expected: "Omar",
      match: "normalized",
      hint: "",
    },
  ],
  titleAr: null,
  instructionsMdAr: null,
  hintsAr: null,
  loadedAt: LOADED,
  validatedAt: null,
  completions: 0,
  place: { index: 0, count: 2 },
};

/** What a save of the draft answers. */
const SAVED = { updatedAt: NEWER, status: "draft" as const, validated: false };
/** The clock the tests fix: five minutes after the lesson was last validated, when it was. */
const NOW = Date.parse("2026-11-22T08:10:00.000Z");

const doc = (text: string): LessonDocument => ({
  blocks: [{ kind: "paragraph", children: [{ kind: "text", text }] }],
});

/**
 * The solution prints each test case's expected output; every other program
 * prints "x". Test cases the worker protocol refuses (it parses them with
 * `parseTestCases`) get no result, as from the controller.
 */
const honest: CheckProgram = (source, tests) =>
  Promise.resolve(
    !parseTestCases(tests).ok
      ? undefined
      : tests.map((testCase: TestCase): TestResult => {
          const actual = source === lesson.solutionCode ? `${testCase.expected}\n` : "x\n";
          return actual === `${testCase.expected}\n`
            ? {
                testCaseId: testCase.id,
                status: "passed",
                actual,
                truncated: false,
                harnessVersion: HARNESS_VERSION,
              }
            : {
                testCaseId: testCase.id,
                status: "failed",
                reason: "mismatch",
                actual,
                truncated: false,
                harnessVersion: HARNESS_VERSION,
              };
        }),
  );

/** A Python runtime the test drives: its state, its checks, Stop and closing. */
function fakeRuntime(checkProgram: CheckProgram = honest) {
  let setState: (state: PythonState) => void = () => undefined;
  const runtime = {
    checkProgram: vi.fn(checkProgram),
    stop: vi.fn(),
    retry: vi.fn(),
    dispose: vi.fn(),
  };
  const open = vi.fn<OpenValidationRuntime>((onState) => {
    setState = onState;
    onState("ready");
    return runtime;
  });
  return { runtime, open, setState: (state: PythonState) => act(() => setState(state)) };
}

function setup(
  overrides: {
    save?: SaveLesson;
    setStatus?: SetLessonStatus;
    render?: (markdown: string) => Promise<unknown>;
    python?: ReturnType<typeof fakeRuntime>;
  } & Partial<
    Pick<
      LessonEditorProps,
      "reorder" | "duplicateLesson" | "exportLesson" | "deleteLesson" | "navigate" | "now"
    >
  > = {},
  detail: EditorLessonDetail = lesson,
) {
  const python = overrides.python ?? fakeRuntime();
  const save =
    overrides.save ??
    vi.fn<SaveLesson>((input) =>
      Promise.resolve({
        ok: true,
        value: {
          ...SAVED,
          status: input.publish === true ? "published" : detail.status,
          // The server answers validated for every publish it accepts.
          validated: input.publish === true,
        },
      }),
    );
  const navigate = overrides.navigate ?? vi.fn();
  const refresh = vi.fn();
  const reorder =
    overrides.reorder ?? vi.fn(() => Promise.resolve({ ok: true as const, value: null }));
  const setStatus =
    overrides.setStatus ??
    vi.fn<SetLessonStatus>(() => Promise.resolve({ ok: true, value: { updatedAt: STATUS_AT } }));
  const renderPreview = vi.fn(({ markdown }: { markdown: string }) =>
    overrides.render === undefined
      ? Promise.resolve({ ok: true as const, value: doc(`rendered: ${markdown}`) })
      : (overrides.render(markdown) as Promise<{ ok: true; value: LessonDocument }>),
  );
  const props: LessonEditorProps = {
    lesson: detail,
    initialPreview: doc("saved preview"),
    initialPreviewAr: doc("المعاينة"),
    nonce: "bm9uY2U=",
    save,
    setStatus,
    renderPreview,
    reorder,
    duplicateLesson: overrides.duplicateLesson ?? vi.fn(),
    exportLesson: overrides.exportLesson ?? vi.fn(),
    deleteLesson: overrides.deleteLesson ?? vi.fn(),
    refresh,
    navigate,
    now: overrides.now ?? (() => NOW),
    newTestCaseId: () => "00000000-0000-4000-8000-0000000000a1",
    openRuntime: python.open,
  };
  const { rerender } = render(<LessonEditor {...props} />);
  return {
    save,
    setStatus,
    renderPreview,
    python,
    navigate,
    refresh,
    reorder,
    rerender: (next: EditorLessonDetail) => rerender(<LessonEditor {...props} lesson={next} />),
  };
}

const field = (name: string) => screen.getByRole("textbox", { name });
const saveButton = () => screen.getByRole("button", { name: editorFrame.saveDraft });
const publishButton = () => screen.getByRole("button", { name: editorFrame.saveAndPublish });
const openTab = (name: string) => userEvent.click(screen.getByRole("tab", { name }));

describe("LessonEditor [FR-ADM-04]", () => {
  it("shows the breadcrumb, the title and status, four tabs, and the saved values", () => {
    setup();
    const crumbs = screen.getByRole("navigation", { name: editorFrame.breadcrumbLabel });
    expect(
      within(crumbs).getByRole("link", { name: editorFrame.content }).getAttribute("href"),
    ).toBe("/admin");
    expect(
      within(crumbs).getByRole("link", { name: lesson.courseTitle }).getAttribute("href"),
    ).toBe(`/admin/courses/${lesson.courseId}`);
    expect(screen.getByRole("heading", { level: 1, name: lesson.title })).toBeTruthy();
    expect(screen.getByText(words.statusNow.draft)).toBeTruthy();
    expect(screen.getAllByRole("tab")).toEqual([
      screen.getByRole("tab", { name: editorFrame.english }),
      screen.getByRole("tab", { name: editorFrame.arabicMissing }),
      screen.getByRole("tab", { name: editorFrame.codeAndTests }),
      screen.getByRole("tab", { name: editorFrame.settings }),
    ]);
    expect(
      screen.getByRole("tab", { name: editorFrame.english }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(screen.getByText(editorFrame.allSaved)).toBeTruthy();
    expect(screen.getByText(editorFrame.notValidated, { exact: false })).toBeTruthy();
    expect((field(words.titleLabel) as HTMLInputElement).value).toBe(lesson.title);
    expect(
      (screen.getByRole("combobox", { name: words.chapterLabel }) as HTMLSelectElement).value,
    ).toBe(CHAPTER);
    expect((field(words.hintLabel(1)) as HTMLInputElement).value).toBe("Use input()");
    expect(screen.getAllByRole("textbox", { name: /^Hint \d \(optional\)/ })).toHaveLength(5);
    expect(screen.getByRole("button", { name: testCaseList.title(1, "Echoes Ada") })).toBeTruthy();
    expect(screen.getByTestId("instructions-preview").textContent).toBe("saved preview");
    expect(screen.getByRole("textbox", { name: words.starterLabel }).textContent).toBe("# start");
  });

  it("keeps the fields of the other tabs out of reach until their tab is chosen", async () => {
    setup();
    const inert = (name: string) => field(name).closest("[inert]") !== null;
    expect(inert(words.slugLabel)).toBe(true);
    expect(inert(words.titleLabel)).toBe(false);
    await openTab(editorFrame.settings);
    expect(inert(words.slugLabel)).toBe(false);
    expect(inert(words.titleLabel)).toBe(true);
  });

  it("[FR-ADM-08] links the top bar to the lesson's preview", () => {
    setup();
    const link = screen.getByRole("link", { name: editorFrame.preview });
    expect(link.getAttribute("href")).toBe(`/admin/lessons/${lesson.id}/preview`);
  });

  it("[FR-ADM-10] saves the draft with the version it loaded, then with the new one", async () => {
    const { save } = setup();
    await userEvent.clear(field(words.titleLabel));
    await userEvent.type(field(words.titleLabel), "  Ask first  ");
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: words.chapterLabel }),
      OTHER,
    );
    expect(screen.getByText(editorFrame.unsaved)).toBeTruthy();
    await userEvent.click(saveButton());
    expect(save).toHaveBeenCalledWith({
      id: lesson.id,
      loadedAt: LOADED,
      draft: {
        chapterId: OTHER,
        title: "Ask first",
        slug: lesson.slug,
        xp: 10,
        instructionsMd: lesson.instructionsMd,
        hints: ["Use input()"],
        starterCode: lesson.starterCode,
        solutionCode: lesson.solutionCode,
        wrongAnswers: lesson.wrongAnswers,
        titleAr: null,
        instructionsMdAr: null,
        hintsAr: null,
      },
      testCases: lesson.testCases,
    });
    expect(await screen.findByText(editorFrame.savedDraft)).toBeTruthy();
    expect(screen.getByText(editorFrame.allSaved)).toBeTruthy();
    expect((field(words.titleLabel) as HTMLInputElement).value).toBe("Ask first");
    await userEvent.type(field(words.slugLabel), "-2");
    expect(screen.queryByText(editorFrame.savedDraft)).toBeNull();
    await userEvent.click(saveButton());
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ loadedAt: NEWER }));
  });

  it("[FR-ADM-10] keeps text typed while a save is in flight, and still calls it unsaved", async () => {
    let finish: (value: { ok: true; value: typeof SAVED }) => void = () => undefined;
    const save = vi.fn<SaveLesson>(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    setup({ save });
    await userEvent.clear(field(words.titleLabel));
    await userEvent.type(field(words.titleLabel), "Ask one ");
    await userEvent.click(saveButton());
    await userEvent.type(field(words.titleLabel), "two");
    await act(async () => {
      finish({ ok: true, value: SAVED });
      await Promise.resolve();
    });
    expect((field(words.titleLabel) as HTMLInputElement).value).toBe("Ask one two");
    expect(screen.getByText(editorFrame.unsaved)).toBeTruthy();
    expect(screen.queryByText(editorFrame.savedDraft)).toBeNull();
    await userEvent.click(saveButton());
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        loadedAt: NEWER,
        draft: expect.objectContaining({ title: "Ask one two" }),
      }),
    );
    // React joins every async transition in flight, so a save left pending
    // would keep the next test's Save button pending too.
    await act(async () => {
      finish({ ok: true, value: SAVED });
      await Promise.resolve();
    });
  });

  it("[FR-ADM-10] tidies a field after a save only where it still holds what was saved", async () => {
    let finish: (value: { ok: true; value: typeof SAVED }) => void = () => undefined;
    const save = vi.fn<SaveLesson>(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    setup({ save });
    await userEvent.clear(field(words.titleLabel));
    await userEvent.type(field(words.titleLabel), "  Ask first  ");
    await userEvent.click(saveButton());
    await userEvent.type(field(words.hintLabel(2)), "Then print it");
    await act(async () => {
      finish({ ok: true, value: SAVED });
      await Promise.resolve();
    });
    expect((field(words.titleLabel) as HTMLInputElement).value).toBe("Ask first");
    expect((field(words.hintLabel(2)) as HTMLInputElement).value).toBe("Then print it");
    expect(screen.getByText(editorFrame.unsaved)).toBeTruthy();
  });

  it("names every wrong field and sends nothing", async () => {
    const { save } = setup();
    await userEvent.clear(field(words.titleLabel));
    await userEvent.clear(field(words.xpLabel));
    await userEvent.type(field(words.xpLabel), "70");
    await userEvent.clear(field(words.wrongAnswerLabel(1)));
    await userEvent.click(saveButton());
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByText(words.fieldInvalid.title)).toBeTruthy();
    expect(screen.getByText(words.fieldInvalid.xp)).toBeTruthy();
    expect(screen.getByText(words.fieldInvalid.wrongAnswerLabel)).toBeTruthy();
  });

  it("[FR-ADM-10] refuses a save over a newer version, with a prompt to reload", async () => {
    setup({ save: () => Promise.resolve({ ok: false, error: "stale" }) });
    await userEvent.type(field(words.titleLabel), "!");
    await userEvent.click(saveButton());
    expect(await screen.findByText(words.failure.stale)).toBeTruthy();
    expect(screen.getByRole("button", { name: structure.reload })).toBeTruthy();
    expect(screen.getByText(editorFrame.unsaved)).toBeTruthy();
  });

  it.each(["needs_validation", "published_incomplete", "unavailable", "invalid_input", "made_up"])(
    "explains a refused save: %s",
    async (error) => {
      setup({ save: () => Promise.resolve({ ok: false, error }) });
      await userEvent.click(saveButton());
      const known = Object.hasOwn(words.failure, error)
        ? words.failure[error as keyof typeof words.failure]
        : words.failure.unavailable;
      expect(await screen.findByText(known)).toBeTruthy();
      expect(screen.queryByRole("button", { name: structure.reload })).toBeNull();
    },
  );

  it("marks a taken address on its field, and says so once", async () => {
    setup({ save: () => Promise.resolve({ ok: false, error: "slug_taken" }) });
    await userEvent.click(saveButton());
    expect(await screen.findAllByText(words.failure.slug_taken)).toHaveLength(1);
    expect(field(words.slugLabel).getAttribute("aria-invalid")).toBe("true");
  });

  it("focuses a taken address in the render that marks it, however late the save ends", async () => {
    // A frame that comes at once stands for a slow machine, where the next
    // frame arrives before React has marked the field.
    const frame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    try {
      setup({ save: () => Promise.resolve({ ok: false, error: "slug_taken" }) });
      await userEvent.click(saveButton());
      await screen.findAllByText(words.failure.slug_taken);
      expect(document.activeElement).toBe(field(words.slugLabel));
    } finally {
      frame.mockRestore();
    }
  });

  it("says a save that throws could not be made", async () => {
    setup({ save: () => Promise.reject(new Error("network")) });
    await userEvent.click(saveButton());
    expect(await screen.findByText(words.failure.unavailable)).toBeTruthy();
  });

  it("[FR-ADM-10] asks before the page unloads while anything is unsaved", async () => {
    setup();
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(unload()).toBe(false);
    await userEvent.type(field(words.hintLabel(2)), "Try print()");
    expect(unload()).toBe(true);
  });

  it("adds up to three wrong answers and removes one", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: words.addWrongAnswer }));
    await userEvent.click(screen.getByRole("button", { name: words.addWrongAnswer }));
    expect(screen.queryByRole("button", { name: words.addWrongAnswer })).toBeNull();
    expect(screen.getAllByRole("textbox", { name: /what the mistake is/ })).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: words.removeWrongAnswer(1) }));
    expect(screen.getAllByRole("textbox", { name: /what the mistake is/ })).toHaveLength(2);
    expect(screen.getByRole("button", { name: words.addWrongAnswer })).toBeTruthy();
  });

  it("shows the tab of the first wrong field, in the order the tabs are shown, and focuses it", async () => {
    const { save } = setup();
    await openTab(editorFrame.settings);
    await userEvent.clear(field(words.xpLabel));
    await userEvent.type(field(words.xpLabel), "70");
    await openTab(editorFrame.codeAndTests);
    await userEvent.clear(field(words.wrongAnswerLabel(1)));
    await openTab(editorFrame.english);
    await userEvent.click(saveButton());
    expect(save).not.toHaveBeenCalled();
    // Code and tests comes before Settings, so it is shown, at its wrong field.
    expect(
      screen.getByRole("tab", { name: editorFrame.codeAndTests }).getAttribute("aria-selected"),
    ).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(field(words.wrongAnswerLabel(1))));
  });

  it("[NFR-A11Y-03] keeps focus on the wrong answers when one is added or removed", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: words.addWrongAnswer }));
    await waitFor(() => expect(document.activeElement).toBe(field(words.wrongAnswerLabel(2))));
    await userEvent.click(screen.getByRole("button", { name: words.removeWrongAnswer(1) }));
    await waitFor(() => expect(document.activeElement).toBe(field(words.wrongAnswerLabel(1))));
    await userEvent.click(screen.getByRole("button", { name: words.removeWrongAnswer(1) }));
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: words.addWrongAnswer }),
      ),
    );
  });

  it("[FR-ADM-04] marks a refused code field on the editor itself, with its error, and focuses it", async () => {
    const { save } = setup({}, { ...lesson, solutionCode: "x".repeat(10_001) });
    await userEvent.click(saveButton());
    const solution = screen.getByRole("textbox", { name: words.solutionLabel });
    expect(solution.getAttribute("aria-invalid")).toBe("true");
    const described = (solution.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent);
    expect(described).toContain(words.fieldInvalid.solutionCode);
    expect(described).toContain(words.solutionHint);
    await waitFor(() => expect(document.activeElement).toBe(solution));
    expect(save).not.toHaveBeenCalled();
  });

  it("[FR-ADM-05] saves the test cases as edited, and calls an edit to them unsaved", async () => {
    const { save } = setup();
    await userEvent.click(
      screen.getByRole("button", { name: testCaseList.title(2, "Echoes Omar") }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Move up: Echoes Omar" }));
    expect(screen.getByText(editorFrame.unsaved)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: testCaseList.add }));
    const added = screen.getByRole("group", { name: testCaseList.group(3) });
    await userEvent.type(
      within(added).getByRole("textbox", { name: testCaseList.nameLabel }),
      "Prints nothing for no input",
    );
    await userEvent.click(saveButton());
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        testCases: [
          lesson.testCases[1],
          lesson.testCases[0],
          {
            id: "00000000-0000-4000-8000-0000000000a1",
            name: "Prints nothing for no input",
            stdin: "",
            afterCode: "",
            expected: "",
            match: "normalized",
            hint: "",
          },
        ],
      }),
    );
    expect(await screen.findByText(editorFrame.savedDraft)).toBeTruthy();
    expect(screen.getByText(editorFrame.allSaved)).toBeTruthy();
  });

  it("[FR-ADM-05] opens a test case with a problem, focuses its field, and sends nothing", async () => {
    const { save } = setup({}, {
      ...lesson,
      testCases: [lesson.testCases[0], { ...lesson.testCases[1], name: "", hint: "h".repeat(201) }],
    } as EditorLessonDetail);
    const second = screen.getByRole("button", { name: testCaseList.title(2, "") });
    expect(second.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(saveButton());
    expect(save).not.toHaveBeenCalled();
    expect(second.getAttribute("aria-expanded")).toBe("true");
    const group = screen.getByRole("group", { name: testCaseList.group(2) });
    const name = within(group).getByRole("textbox", { name: testCaseList.nameLabel });
    await waitFor(() => expect(document.activeElement).toBe(name));
    expect(within(group).getByText(testCaseList.problem.nameMissing)).toBeTruthy();
    expect(within(group).getByText("Keep the hint to 200 characters.")).toBeTruthy();
  });

  it("notes that a published lesson's code changes only with a validation", () => {
    setup({}, { ...lesson, status: "published" });
    expect(screen.getByText(words.publishedCodeNote)).toBeTruthy();
  });
});

const validate = () => userEvent.click(screen.getByRole("button", { name: validation.validate }));
const liveStatus = () =>
  screen
    .getAllByRole("status")
    .map((element) => element.textContent)
    .join(" ");

describe("LessonEditor validation [FR-ADM-06, FR-ADM-07]", () => {
  it("starts Python when the editor opens, says while it loads, and closes it with the editor", async () => {
    const python = fakeRuntime();
    python.open.mockImplementation((onState) => {
      onState("loading");
      return python.runtime;
    });
    const { unmount } = render(
      <LessonEditor
        lesson={lesson}
        initialPreview={doc("saved preview")}
        nonce="bm9uY2U="
        initialPreviewAr={doc("")}
        save={vi.fn<SaveLesson>()}
        setStatus={vi.fn<SetLessonStatus>()}
        renderPreview={vi.fn()}
        reorder={vi.fn()}
        duplicateLesson={vi.fn()}
        exportLesson={vi.fn()}
        deleteLesson={vi.fn()}
        refresh={vi.fn()}
        navigate={vi.fn()}
        openRuntime={python.open}
      />,
    );
    expect(python.open).toHaveBeenCalledTimes(1);
    expect(screen.getByText(validation.python.loading)).toBeTruthy();
    act(() => python.open.mock.calls[0]?.[0]("ready"));
    expect(python.runtime.checkProgram).not.toHaveBeenCalled();
    unmount();
    expect(python.runtime.dispose).toHaveBeenCalledTimes(1);
  });

  it("[T-23] runs no program when a published lesson opens", () => {
    const { python } = setup({}, { ...lesson, status: "published" });
    expect(python.runtime.checkProgram).not.toHaveBeenCalled();
  });

  it("[FR-ADM-05] Validate opens a test case with a problem and focuses its field, and runs nothing", async () => {
    const { python } = setup({}, {
      ...lesson,
      testCases: [lesson.testCases[0], { ...lesson.testCases[1], name: "" }],
    } as EditorLessonDetail);
    await validate();
    expect(python.runtime.checkProgram).not.toHaveBeenCalled();
    const group = screen.getByRole("group", { name: testCaseList.group(2) });
    const name = within(group).getByRole("textbox", { name: testCaseList.nameLabel });
    await waitFor(() => expect(document.activeElement).toBe(name));
    expect(within(group).getByText(testCaseList.problem.nameMissing)).toBeTruthy();
    expect(screen.queryByText(validation.unavailable)).toBeNull();
  });

  it("[FR-GRD-05] Validate checks the solution, the starter and the wrong answer, then shows the checklist and each verdict", async () => {
    const { python } = setup();
    await validate();
    // The checklist is in Code and tests, so Validate shows that tab.
    expect(
      screen.getByRole("tab", { name: editorFrame.codeAndTests }).getAttribute("aria-selected"),
    ).toBe("true");
    await waitFor(() => expect(liveStatus()).toContain(validation.status.passed));
    expect(python.runtime.checkProgram.mock.calls.map(([source]) => source)).toEqual([
      lesson.solutionCode,
      lesson.starterCode,
      'print("x")',
    ]);
    await userEvent.click(
      screen.getByRole("button", {
        name: `${testCaseList.title(1, "Echoes Ada")}${validation.titleVerdict(validation.verdict.pass)}`,
      }),
    );
    const first = within(screen.getByRole("group", { name: testCaseList.group(1) }));
    expect(first.getByText(validation.verdict.pass)).toBeTruthy();
    expect(first.getByTestId("solution-output").textContent).toBe("Ada\n");
  });

  it("[FR-ADM-07] [T-22] a save after a passing validation sends its hash; one after a gradable edit does not", async () => {
    const { save } = setup();
    await validate();
    await waitFor(() => expect(liveStatus()).toContain(validation.status.passed));
    await userEvent.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const hash = await gradableHash({
      starterCode: lesson.starterCode,
      solutionCode: lesson.solutionCode,
      wrongAnswers: lesson.wrongAnswers,
      testCases: lesson.testCases,
    });
    expect(vi.mocked(save).mock.calls[0]?.[0].validatedHash).toBe(hash);
    await screen.findByRole("button", { name: editorFrame.saveDraft });

    await userEvent.click(
      screen.getByRole("button", {
        name: `${testCaseList.title(2, "Echoes Omar")}${validation.titleVerdict(validation.verdict.pass)}`,
      }),
    );
    const second = within(screen.getByRole("group", { name: testCaseList.group(2) }));
    await userEvent.type(second.getByLabelText(testCaseList.expectedLabel), "!");
    expect(screen.getByText(validation.outdated)).toBeTruthy();
    await userEvent.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(vi.mocked(save).mock.calls[1]?.[0]).not.toHaveProperty("validatedHash");
  });

  it("[FR-ADM-07] sends no hash for a failed validation, and names the failed rule", async () => {
    const starterPasses: CheckProgram = (source, tests) =>
      honest(source === lesson.starterCode ? lesson.solutionCode : source, tests);
    const { save } = setup({ python: fakeRuntime(starterPasses) });
    await validate();
    await waitFor(() => expect(liveStatus()).toContain(validation.status.failed(1)));
    expect(screen.getByText(validation.starterPasses)).toBeTruthy();
    await userEvent.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(vi.mocked(save).mock.calls[0]?.[0]).not.toHaveProperty("validatedHash");
  });

  it("[FR-GRD-05] opens a test case the solution failed from the checklist and focuses it", async () => {
    const solutionFails: CheckProgram = (source, tests) =>
      honest(source === lesson.solutionCode ? 'print("no")' : source, tests);
    setup({ python: fakeRuntime(solutionFails) });
    await validate();
    await waitFor(() => expect(liveStatus()).toContain(validation.status.failed(1)));
    await userEvent.click(
      screen.getByRole("button", {
        name: validation.openTestCase(validation.testCaseRef(2, "Echoes Omar")),
      }),
    );
    const opened = screen.getByRole("button", {
      name: `${testCaseList.title(2, "Echoes Omar")}${validation.titleVerdict(validation.verdict.fail)}`,
    });
    expect(opened.getAttribute("aria-expanded")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(opened));
  });

  it("[FR-ADM-06] Stop stops the check in progress, and the checklist decides nothing", async () => {
    let finish: (results: TestResult[] | undefined) => void = () => undefined;
    const waiting: CheckProgram = () =>
      new Promise((resolve) => {
        finish = resolve;
      });
    const { python } = setup({ python: fakeRuntime(waiting) });
    await validate();
    expect(liveStatus()).toContain(validation.status.running);
    await userEvent.click(screen.getByRole("button", { name: validation.stop }));
    expect(python.runtime.stop).toHaveBeenCalledTimes(1);
    expect(liveStatus()).toContain(validation.status.stopping);
    await act(async () => {
      finish(undefined);
      await Promise.resolve();
    });
    await waitFor(() => expect(liveStatus()).toContain(validation.status.stopped));
    expect(python.runtime.checkProgram).toHaveBeenCalledTimes(1);
  });

  it("does not wait on a Python that could not start: Validate says nothing was checked at once", async () => {
    const python = fakeRuntime();
    python.open.mockImplementation((onState) => {
      onState("failed");
      return python.runtime;
    });
    setup({ python });
    await validate();
    expect(screen.getByText(validation.unavailableStart)).toBeTruthy();
    expect(python.runtime.checkProgram).not.toHaveBeenCalled();
  });

  it("leaves Validating when the validation itself fails, and passes the error on", async () => {
    const reported = vi.fn();
    const onRejection = (event: PromiseRejectionEvent) => {
      event.preventDefault();
      reported(event.reason);
    };
    window.addEventListener("unhandledrejection", onRejection);
    const unhandled = (reason: unknown) => reported(reason);
    process.on("unhandledRejection", unhandled);
    try {
      // No result for either test case: the checklist cannot be decided, which is a defect.
      setup({ python: fakeRuntime(() => Promise.resolve([])) });
      await validate();
      await waitFor(() => expect(screen.getByText(validation.unavailable)).toBeTruthy());
      await waitFor(() =>
        expect(reported).toHaveBeenCalledWith(new Error("validation_runs_do_not_match")),
      );
    } finally {
      window.removeEventListener("unhandledrejection", onRejection);
      process.off("unhandledRejection", unhandled);
    }
  });

  it("says when Python could not run the programs, and Try again restarts a failed Python", async () => {
    const { python } = setup({ python: fakeRuntime(() => Promise.resolve(undefined)) });
    await validate();
    await waitFor(() => expect(screen.getByText(validation.unavailable)).toBeTruthy());
    python.setState("failed");
    await userEvent.click(screen.getByRole("button", { name: validation.retry }));
    expect(python.runtime.retry).toHaveBeenCalledTimes(1);
  });
});

const passValidation = async () => {
  await validate();
  await waitFor(() => expect(liveStatus()).toContain(validation.status.passed));
};
const expectedHash = () =>
  gradableHash({
    starterCode: lesson.starterCode,
    solutionCode: lesson.solutionCode,
    wrongAnswers: lesson.wrongAnswers,
    testCases: lesson.testCases,
  });
const starterPasses: CheckProgram = (source, tests) =>
  honest(source === lesson.starterCode ? lesson.solutionCode : source, tests);

describe("LessonEditor Save and publish [FR-ADM-07, FR-ADM-09, T-22]", () => {
  it("offers Save draft and Save and publish on a draft, only Save and publish when published, and only Save when archived", () => {
    setup();
    expect(saveButton()).toBeTruthy();
    expect(publishButton()).toBeTruthy();
    cleanup();
    setup({}, { ...lesson, status: "published" });
    expect(screen.queryByRole("button", { name: editorFrame.saveDraft })).toBeNull();
    expect(publishButton()).toBeTruthy();
    cleanup();
    setup({}, { ...lesson, status: "archived" });
    expect(screen.queryByRole("button", { name: editorFrame.saveAndPublish })).toBeNull();
    expect(screen.getByRole("button", { name: editorFrame.saveArchived })).toBeTruthy();
  });

  it("validates in the browser, then saves with the hash of what passed and publishes, in one click", async () => {
    const { save, python, refresh } = setup();
    await userEvent.type(field(words.titleLabel), "!");
    await userEvent.click(publishButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(python.runtime.checkProgram).toHaveBeenCalledTimes(3);
    const sent = vi.mocked(save).mock.calls[0]?.[0];
    expect(sent?.publish).toBe(true);
    expect(sent?.validatedHash).toBe(await expectedHash());
    expect(sent?.draft.title).toBe("Ask, then answer!");
    await waitFor(() => expect(screen.getByText(words.statusNow.published)).toBeTruthy());
    expect(screen.getByText(editorFrame.published)).toBeTruthy();
    expect(screen.queryByRole("button", { name: editorFrame.saveDraft })).toBeNull();
    // The tree reads the new status.
    expect(refresh).toHaveBeenCalled();
  });

  it("does not validate again when a passing validation covers the lesson as it is", async () => {
    const { save, python } = setup();
    await passValidation();
    await userEvent.click(publishButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(python.runtime.checkProgram).toHaveBeenCalledTimes(3);
    expect(vi.mocked(save).mock.calls[0]?.[0].validatedHash).toBe(await expectedHash());
  });

  it("saves a published lesson whose code is still the validated code without running Python, and keeps it published", async () => {
    const published = {
      ...lesson,
      status: "published" as const,
      validatedAt: "2026-11-22T08:05:00.000Z",
    };
    const { save, python } = setup({}, published);
    await userEvent.type(field(words.titleLabel), "!");
    await userEvent.click(publishButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(python.runtime.checkProgram).not.toHaveBeenCalled();
    const sent = vi.mocked(save).mock.calls[0]?.[0];
    expect(sent?.publish).toBeUndefined();
    expect(sent?.draft.title).toBe("Ask, then answer!");
    await waitFor(() => expect(screen.getByText(editorFrame.published)).toBeTruthy());
  });

  it("says Saving on Save and publish while a published lesson saves without validating", async () => {
    const published = {
      ...lesson,
      status: "published" as const,
      validatedAt: "2026-11-22T08:05:00.000Z",
    };
    let answer: (outcome: Awaited<ReturnType<SaveLesson>>) => void = () => undefined;
    setup(
      {
        save: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      },
      published,
    );
    await userEvent.type(field(words.titleLabel), "!");
    await userEvent.click(publishButton());
    expect(await screen.findByRole("button", { name: editorFrame.saving })).toBeTruthy();
    // The save answers, so no transition is left pending for the next test.
    answer({ ok: true, value: { ...SAVED, status: "published" } });
    await waitFor(() => expect(screen.getByText(editorFrame.published)).toBeTruthy());
  });

  it("validates a published lesson whose instructions were cleared, and saves nothing", async () => {
    const published = {
      ...lesson,
      status: "published" as const,
      validatedAt: "2026-11-22T08:05:00.000Z",
    };
    const { save } = setup({}, published);
    await userEvent.clear(field(words.instructionsLabel));
    await userEvent.type(field(words.instructionsLabel), "   ");
    await userEvent.click(publishButton());
    await waitFor(() => expect(screen.getByText(editorFrame.notPublished)).toBeTruthy());
    expect(screen.getByText(validation.rule.complete, { selector: "li" })).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it("validates a published lesson again once its code changed, before it saves", async () => {
    const published = {
      ...lesson,
      status: "published" as const,
      validatedAt: "2026-11-22T08:05:00.000Z",
    };
    const { save, python } = setup({}, published);
    await openTab(editorFrame.codeAndTests);
    await userEvent.type(field(words.wrongAnswerLabel(1)), "!");
    await userEvent.click(publishButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(python.runtime.checkProgram).toHaveBeenCalledTimes(3);
    expect(vi.mocked(save).mock.calls[0]?.[0].publish).toBe(true);
  });

  it("saves nothing when a rule fails, lists the failed rules, and stays on the page", async () => {
    const { save, navigate } = setup({ python: fakeRuntime(starterPasses) });
    await userEvent.click(publishButton());
    await waitFor(() => expect(screen.getByText(editorFrame.notPublished)).toBeTruthy());
    const list = screen.getByText(validation.rule.starter_fails, { selector: "li" });
    expect(list).toBeTruthy();
    // The list is inside the notice that says nothing was saved.
    expect(screen.getByRole("alert").contains(list)).toBe(true);
    expect(save).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByText(words.statusNow.draft)).toBeTruthy();
  });

  it("opens the checklist on Code and tests from the notice, and focuses its heading", async () => {
    setup({ python: fakeRuntime(starterPasses) });
    await openTab(editorFrame.english);
    await userEvent.click(publishButton());
    await userEvent.click(await screen.findByRole("button", { name: editorFrame.openChecklist }));
    expect(
      screen.getByRole("tab", { name: editorFrame.codeAndTests }).getAttribute("aria-selected"),
    ).toBe("true");
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: validation.checklistLabel }),
      ),
    );
  });

  it("[FR-ADM-06] saves nothing when the validation is stopped", async () => {
    let finish: (results: TestResult[] | undefined) => void = () => undefined;
    const waiting: CheckProgram = () =>
      new Promise((resolve) => {
        finish = resolve;
      });
    const { save } = setup({ python: fakeRuntime(waiting) });
    await userEvent.click(publishButton());
    await userEvent.click(await screen.findByRole("button", { name: validation.stop }));
    await act(async () => {
      finish(undefined);
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText(editorFrame.notPublishedStopped)).toBeTruthy());
    expect(save).not.toHaveBeenCalled();
  });

  it("saves nothing when Python could not start", async () => {
    const python = fakeRuntime();
    python.open.mockImplementation((onState) => {
      onState("failed");
      return python.runtime;
    });
    const { save } = setup({ python });
    await userEvent.click(publishButton());
    await waitFor(() => expect(screen.getByText(editorFrame.notPublishedStart)).toBeTruthy());
    expect(save).not.toHaveBeenCalled();
  });

  it("does not publish while a field is wrong: it shows the field's tab and focuses it", async () => {
    const { save, python } = setup();
    await openTab(editorFrame.settings);
    await userEvent.clear(field(words.xpLabel));
    await userEvent.type(field(words.xpLabel), "500");
    await openTab(editorFrame.english);
    await userEvent.click(publishButton());
    expect(
      screen.getByRole("tab", { name: editorFrame.settings }).getAttribute("aria-selected"),
    ).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(field(words.xpLabel)));
    expect(save).not.toHaveBeenCalled();
    expect(python.runtime.checkProgram).not.toHaveBeenCalled();
  });

  it("[FR-ADM-10] refuses a save over a newer version with Reload, and does not publish", async () => {
    setup({ save: () => Promise.resolve({ ok: false, error: "stale" }) });
    await userEvent.click(publishButton());
    expect(await screen.findByText(words.failure.stale)).toBeTruthy();
    expect(screen.getByRole("button", { name: structure.reload })).toBeTruthy();
    expect(screen.getByText(words.statusNow.draft)).toBeTruthy();
  });

  it("Save draft saves without validating and keeps the lesson a draft", async () => {
    const { save, python } = setup();
    await userEvent.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(python.runtime.checkProgram).not.toHaveBeenCalled();
    expect(vi.mocked(save).mock.calls[0]?.[0]).not.toHaveProperty("publish");
    expect(await screen.findByText(editorFrame.savedDraft)).toBeTruthy();
  });

  it("Enter in a field of a draft saves it as it is and never publishes", async () => {
    const { save } = setup();
    await userEvent.type(field(words.titleLabel), "!{Enter}");
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(vi.mocked(save).mock.calls[0]?.[0]).not.toHaveProperty("publish");
  });

  it("[FR-ADM-10] the status moves and Save and publish wait while a save runs", async () => {
    let finish: (value: { ok: true; value: typeof SAVED }) => void = () => undefined;
    const save = vi.fn<SaveLesson>(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    setup({ save });
    await userEvent.type(field(words.titleLabel), "!");
    await userEvent.click(saveButton());
    expect(screen.getByRole("button", { name: editorFrame.saving })).toBeTruthy();
    expect(liveStatus()).not.toContain(lessonStatus.changing);
    await openTab(editorFrame.settings);
    const archive = screen.getByRole("button", { name: lessonStatus.action.archived });
    expect(archive.hasAttribute("disabled")).toBe(true);
    expect(publishButton().hasAttribute("disabled")).toBe(true);
    // React joins every async transition in flight, so a save left pending
    // would keep the next test's buttons pending too.
    await act(async () => {
      finish({ ok: true, value: SAVED });
      await Promise.resolve();
    });
  });

  it("[FR-ADM-10] Save draft waits while a status change runs, and says nothing of saving", async () => {
    let finish: (value: { ok: true; value: { updatedAt: string } }) => void = () => undefined;
    const setStatus = vi.fn<SetLessonStatus>(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    setup({ setStatus });
    await openTab(editorFrame.settings);
    await userEvent.click(screen.getByRole("button", { name: lessonStatus.action.archived }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: lessonStatus.action.archived,
      }),
    );
    await waitFor(() => expect(liveStatus()).toContain(lessonStatus.changing));
    expect(screen.queryByRole("button", { name: editorFrame.saving })).toBeNull();
    expect(saveButton().hasAttribute("disabled")).toBe(true);
    await act(async () => {
      finish({ ok: true, value: { updatedAt: STATUS_AT } });
      await Promise.resolve();
    });
  });
});

describe("LessonEditor validated line [FR-ADM-07]", () => {
  it("says when the lesson was last validated, and moves on once a minute", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let now = NOW;
    setup({ now: () => now }, { ...lesson, validatedAt: "2026-11-22T08:05:00.000Z" });
    expect(screen.getByText(editorFrame.validatedAgo(5), { exact: false })).toBeTruthy();
    now += 60_000;
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText(editorFrame.validatedAgo(6), { exact: false })).toBeTruthy();
  });

  it("says not validated after a change to the code, and validated just now after a pass", async () => {
    setup({}, { ...lesson, validatedAt: "2026-11-22T08:05:00.000Z" });
    await openTab(editorFrame.codeAndTests);
    await userEvent.type(field(words.wrongAnswerLabel(1)), "!");
    expect(screen.getByText(editorFrame.notValidated, { exact: false })).toBeTruthy();
    await passValidation();
    expect(screen.getByText(editorFrame.validatedAgo(0), { exact: false })).toBeTruthy();
  });
  it("says not validated once a code change was saved, even when the code is typed back", async () => {
    const { save } = setup({}, { ...lesson, validatedAt: "2026-11-22T08:05:00.000Z" });
    await openTab(editorFrame.codeAndTests);
    const wrong = field(words.wrongAnswerLabel(1));
    await userEvent.type(wrong, "!");
    await userEvent.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    await userEvent.type(wrong, "{Backspace}");
    expect(screen.getByText(editorFrame.notValidated, { exact: false })).toBeTruthy();
  });
});

describe("LessonEditor Arabic [NFR-I18N-04]", () => {
  it("says the Arabic is missing until its title and instructions are both written", async () => {
    setup();
    await openTab(editorFrame.arabicMissing);
    const title = field(arabicFields.titleLabel);
    expect(title.getAttribute("dir")).toBe("rtl");
    expect(title.getAttribute("lang")).toBe("ar");
    await userEvent.type(title, "اسأل ثم أجب");
    expect(screen.getByRole("tab", { name: editorFrame.arabicMissing })).toBeTruthy();
    await userEvent.type(field(arabicFields.instructionsLabel), "## اسأل");
    expect(screen.getByRole("tab", { name: editorFrame.arabic })).toBeTruthy();
  });

  it("previews the Arabic right to left, beside its field", async () => {
    setup();
    const preview = screen.getByTestId("instructions-preview-ar");
    expect(preview.getAttribute("dir")).toBe("rtl");
    expect(preview.getAttribute("lang")).toBe("ar");
    expect(preview.textContent).toBe("المعاينة");
  });

  it("shows each Arabic hint beside its English line, and saves the Arabic with the draft", async () => {
    const { save } = setup();
    await openTab(editorFrame.arabicMissing);
    const first = field(arabicFields.hintLabel(1));
    const hintHelp = (first.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent);
    expect(hintHelp).toContain(arabicFields.besideEnglish("Use input()"));
    await userEvent.type(field(arabicFields.titleLabel), " اسأل ");
    await userEvent.type(field(arabicFields.instructionsLabel), "## اسأل\n");
    await userEvent.type(first, "استخدم input()");
    await userEvent.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(vi.mocked(save).mock.calls[0]?.[0].draft).toMatchObject({
      titleAr: "اسأل",
      instructionsMdAr: "## اسأل\n",
      hintsAr: ["استخدم input()"],
    });
    expect(await screen.findByText(editorFrame.savedDraft)).toBeTruthy();
    expect(screen.getByText(editorFrame.allSaved)).toBeTruthy();
  });

  it("refuses an Arabic hint with no English hint beside it, and shows the Arabic tab", async () => {
    const { save } = setup();
    await openTab(editorFrame.arabicMissing);
    await userEvent.type(field(arabicFields.hintLabel(3)), "تلميح");
    await openTab(editorFrame.english);
    await userEvent.click(saveButton());
    expect(save).not.toHaveBeenCalled();
    expect(
      screen.getByRole("tab", { name: editorFrame.arabicMissing }).getAttribute("aria-selected"),
    ).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(field(arabicFields.hintLabel(3))));
    expect(screen.getByText(arabicFields.fieldInvalid.hintAr)).toBeTruthy();
  });
});

describe("LessonEditor status [FR-ADM-09]", () => {
  it("asks before taking a published lesson off the site, and says what learners will see", async () => {
    const { setStatus } = setup({}, { ...lesson, status: "published" });
    await openTab(editorFrame.settings);
    await userEvent.click(screen.getByRole("button", { name: lessonStatus.action.draft }));
    const dialog = screen.getByRole("alertdialog", { name: lessonStatus.confirmTitle.draft });
    expect(within(dialog).getByText(lessonStatus.confirmBody.draft)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: lessonStatus.cancel }));
    expect(setStatus).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: lessonStatus.action.draft }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: lessonStatus.action.draft,
      }),
    );
    await waitFor(() =>
      expect(setStatus).toHaveBeenCalledWith({ id: lesson.id, loadedAt: LOADED, status: "draft" }),
    );
    await waitFor(() => expect(screen.getByText(words.statusNow.draft)).toBeTruthy());
    expect(screen.queryByText(words.publishedCodeNote)).toBeNull();
  });

  it("asks before archiving, then asks again before restoring it as a draft", async () => {
    const { setStatus, refresh } = setup();
    await openTab(editorFrame.settings);
    await userEvent.click(screen.getByRole("button", { name: lessonStatus.action.archived }));
    const dialog = screen.getByRole("alertdialog", { name: lessonStatus.confirmTitle.archived });
    expect(within(dialog).getByText(lessonStatus.confirmBody.archived)).toBeTruthy();
    await userEvent.click(
      within(dialog).getByRole("button", { name: lessonStatus.action.archived }),
    );
    await waitFor(() => expect(screen.getByText(words.statusNow.archived)).toBeTruthy());
    expect(setStatus).toHaveBeenLastCalledWith({
      id: lesson.id,
      loadedAt: LOADED,
      status: "archived",
    });
    expect(refresh).toHaveBeenCalled();

    const restore = screen.getByRole("button", { name: lessonStatus.action.restore });
    await waitFor(() => expect(restore.getAttribute("aria-disabled")).toBeNull());
    await userEvent.click(restore);
    const asked = screen.getByRole("alertdialog", { name: lessonStatus.confirmTitle.restore });
    expect(within(asked).getByText(lessonStatus.confirmBody.restore)).toBeTruthy();
    await userEvent.click(within(asked).getByRole("button", { name: lessonStatus.action.restore }));
    await waitFor(() =>
      expect(setStatus).toHaveBeenLastCalledWith({
        id: lesson.id,
        loadedAt: STATUS_AT,
        status: "draft",
      }),
    );
  });

  it("[FR-ADM-10] offers Reload when the status was changed somewhere else", async () => {
    setup({
      setStatus: vi.fn<SetLessonStatus>(() =>
        Promise.resolve({ ok: false, error: "status_not_allowed" }),
      ),
    });
    await openTab(editorFrame.settings);
    await userEvent.click(screen.getByRole("button", { name: lessonStatus.action.archived }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: lessonStatus.action.archived,
      }),
    );
    await waitFor(() =>
      expect(screen.getByText(lessonStatus.failure.status_not_allowed)).toBeTruthy(),
    );
    const group = screen.getByRole("group", { name: lessonStatus.heading });
    expect(within(group).getByRole("button", { name: structure.reload })).toBeTruthy();
  });

  it("[NFR-A11Y-03] says the new status once: focus reads it, and the live region stays out of sight", async () => {
    setup();
    await openTab(editorFrame.settings);
    await userEvent.click(screen.getByRole("button", { name: lessonStatus.action.archived }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: lessonStatus.action.archived,
      }),
    );
    const changed = await screen.findByText(lessonStatus.changed(lessonStatus.name.archived));
    expect(changed.className).toBe("sr-only");
  });

  it("offers no Publish among the status moves: that is Save and publish", async () => {
    setup();
    await openTab(editorFrame.settings);
    const group = screen.getByRole("group", { name: lessonStatus.heading });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([lessonStatus.action.archived]);
  });
});

describe("LessonEditor Settings [FR-ADM-03, FR-ADM-09]", () => {
  it("opens the copy that Duplicate made", async () => {
    const copy = "00000000-0000-4000-8000-000000000e09";
    const duplicateLesson = vi.fn(() =>
      Promise.resolve({ ok: true as const, value: { id: copy, slug: "ask-then-answer-copy" } }),
    );
    const { navigate } = setup({ duplicateLesson });
    await openTab(editorFrame.settings);
    await userEvent.click(screen.getByRole("button", { name: lessonSettings.duplicate }));
    expect(duplicateLesson).toHaveBeenCalledWith({ id: lesson.id });
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/admin/lessons/${copy}`));
  });

  it("deletes a draft no learner completed after the question, then opens its course", async () => {
    const deleteLesson = vi.fn(() => Promise.resolve({ ok: true as const, value: null }));
    const { navigate } = setup({ deleteLesson });
    await openTab(editorFrame.settings);
    await userEvent.click(screen.getByRole("button", { name: lessonSettings.delete }));
    const dialog = screen.getByRole("alertdialog", { name: lessonSettings.deleteTitle });
    await userEvent.click(within(dialog).getByRole("button", { name: lessonSettings.delete }));
    expect(deleteLesson).toHaveBeenCalledWith({ id: lesson.id });
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/admin/courses/${lesson.courseId}`));
  });

  it.each([
    ["a published lesson", { status: "published" as const }],
    ["an archived lesson", { status: "archived" as const }],
    ["a draft that learners completed", { completions: 3 }],
  ])("offers no Delete for %s", (_case, change) => {
    setup({}, { ...lesson, ...change });
    expect(screen.queryByRole("button", { name: lessonSettings.delete })).toBeNull();
  });

  it("moves the lesson down in its chapter, and asks for a save first while anything is unsaved", async () => {
    const { reorder, refresh } = setup();
    await openTab(editorFrame.settings);
    await userEvent.type(field(words.slugLabel), "-2");
    await userEvent.click(screen.getByRole("button", { name: structure.moveDown(lesson.title) }));
    expect(reorder).not.toHaveBeenCalled();
    expect(await screen.findByText(lessonSettings.moveUnsaved)).toBeTruthy();
    await userEvent.clear(field(words.slugLabel));
    await userEvent.type(field(words.slugLabel), lesson.slug);
    await userEvent.click(screen.getByRole("button", { name: structure.moveDown(lesson.title) }));
    expect(reorder).toHaveBeenCalledWith({
      kind: "lesson",
      chapterId: CHAPTER,
      id: lesson.id,
      direction: "down",
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("[FR-ADM-10] takes a newer version read after a move, so the next save is not refused", async () => {
    const { save, rerender } = setup();
    rerender({ ...lesson, loadedAt: NEWER, place: { index: 1, count: 2 } });
    expect(screen.getByText(lessonSettings.place(1, 2))).toBeTruthy();
    await userEvent.type(field(words.titleLabel), "!");
    await userEvent.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(vi.mocked(save).mock.calls[0]?.[0].loadedAt).toBe(NEWER);
  });

  it("[FR-ADM-10] keeps its own version when the lesson read again differs from what it loaded", async () => {
    const { save, rerender } = setup();
    rerender({ ...lesson, title: "Changed in another tab", loadedAt: NEWER });
    await userEvent.type(field(words.titleLabel), "!");
    await userEvent.click(saveButton());
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(vi.mocked(save).mock.calls[0]?.[0].loadedAt).toBe(LOADED);
  });
});

describe("InstructionsPreview [NFR-SEC-07]", () => {
  it("renders the instructions after typing pauses, through the server's renderer", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { renderPreview } = setup();
    const markdown = field(words.instructionsLabel);
    // The English preview comes first; the Arabic one has the same line.
    const updating = screen.getAllByText(words.previewUpdating)[0] as HTMLElement;
    // The line keeps its place, so the preview does not jump, and it is
    // never announced: only a failure is.
    expect(updating.className).toContain("invisible");
    expect(updating.closest("[role=status], [aria-live]")).toBeNull();
    await userEvent.type(markdown, " more");
    expect(updating.className).not.toContain("invisible");
    await act(() => vi.advanceTimersByTimeAsync(PREVIEW_DELAY_MS));
    expect(renderPreview).toHaveBeenLastCalledWith({ markdown: "## Ask more" });
    expect(screen.getByTestId("instructions-preview").textContent).toBe("rendered: ## Ask more");
    expect(updating.className).toContain("invisible");
  });

  it("keeps the last preview and says so when the renderer fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup({ render: () => Promise.resolve({ ok: false, error: "unavailable" }) });
    await userEvent.type(field(words.instructionsLabel), "!");
    await act(() => vi.advanceTimersByTimeAsync(PREVIEW_DELAY_MS));
    // The notice's region is in the page first and its words follow a frame
    // later (`LiveRegion`).
    await waitFor(() => {
      expect(
        screen
          .getAllByRole("status")
          .some((region) => region.textContent.includes(words.previewFailed)),
      ).toBe(true);
    });
    expect(screen.getByTestId("instructions-preview").textContent).toBe("saved preview");
  });

  it("shows the empty state when there is nothing to preview", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup({ render: () => Promise.resolve({ ok: true, value: { blocks: [] } }) });
    await userEvent.clear(field(words.instructionsLabel));
    await act(() => vi.advanceTimersByTimeAsync(PREVIEW_DELAY_MS));
    expect(screen.getByText(words.previewEmpty)).toBeTruthy();
  });
});
