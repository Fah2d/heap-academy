// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render as renderBare,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createTranslator } from "next-intl";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LessonId } from "@/domain/ids";
import { EXAMPLE_LESSON } from "@/grader/example-lesson";
import { catalogs, MessagesProvider } from "@/messages/testing";
import type { RunId } from "@/runtime/protocol";
import { SOURCE_LIMIT } from "@/runtime/protocol";
import type { WorkspaceEvent, WorkspaceState } from "@/runtime/workspace-chart";
import { NARROW_QUERY } from "../client/phone-layout";
import { INITIAL_VIEW, type RuntimeView } from "../client/runtime-view";
import { runAnnouncement } from "../client/workspace-view";
import type { LearnerLesson } from "./workspace";

const words = catalogs.en.workspace;
const t = createTranslator({ locale: "en", messages: catalogs.en, namespace: "workspace" });

/** Renders under the English catalog, as the app does. */
const render = (ui: ReactElement) => renderBare(ui, { wrapper: MessagesProvider });

// The workspace's own rules, with the runtime, the editor and the device
// store replaced: the shortcuts and their labels (FR-WSP-12), what the live
// region says (NFR-A11Y-04), reset with undo (FR-WSP-10), a refused program
// (FR-WSP-04), and the batch field's lines (FR-WSP-08). The journeys in
// e2e/workspace-runtime.spec.ts drive the real runtime.

const runtime = vi.hoisted(() => ({
  view: undefined as unknown as RuntimeView,
  chart: undefined as unknown as WorkspaceState,
  dispatch: vi.fn<(event: WorkspaceEvent) => void>(),
  program: undefined as unknown as (interactive: boolean) => { stdin: string[] | undefined },
  /** The source the last check started with, as the hook reports it. */
  checkedSource: undefined as string | undefined,
}));

vi.mock("../client/use-runtime", () => ({
  useRuntime: (program: typeof runtime.program) => {
    runtime.program = program;
    return {
      view: runtime.view,
      chart: runtime.chart,
      dispatch: runtime.dispatch,
      sendInput: () => ({ ok: true }),
      endInput: () => undefined,
      lastCheckedSource: () => runtime.checkedSource,
    };
  },
}));
// The device's progress store, answering as the test says.
const progress = vi.hoisted(() => ({
  first: true,
  durability: "device" as "device" | "memory",
  /** When set, `record` answers only once the test calls it. */
  hold: undefined as undefined | ((answer: () => void) => void),
  record: vi.fn<(completion: { lessonId: string; completedAt: number; code: string }) => void>(),
  /** What the root layout hands down: the invitation for a guest, null when signed in. */
  invitation: null as unknown,
  /** How many times the workspace asked for the device's progress. */
  asked: 0,
  /** The IndexedDB factory each code store was built with. */
  codeFactories: [] as unknown[],
  /** The code the device kept from the learner's last visit, if any. */
  saved: undefined as string | undefined,
  /** The lessons completed, as the device and the account answer; undefined until they do. */
  completed: new Set<string>() as ReadonlySet<string> | undefined,
  /** Whether the workspace asked for the completions with the device turned on. */
  completionsEnabled: [] as boolean[],
}));
// What the sync says is still waiting, as the test sets it.
const sync = vi.hoisted(() => {
  let unsynced = false;
  let listener = () => {};
  return {
    unsynced: () => unsynced,
    set: (next: boolean) => {
      unsynced = next;
      listener();
    },
    subscribe: (changed: () => void) => {
      listener = changed;
      return () => {};
    },
  };
});
vi.mock("@/features/progress", () => ({
  syncStatus: sync,
  deviceProgress: () => {
    progress.asked += 1;
    return {
      record: (completion: { lessonId: string; completedAt: number; code: string }) => {
        progress.record(completion);
        const first = progress.first;
        const hold = progress.hold;
        if (hold === undefined) return Promise.resolve(first);
        return new Promise<boolean>((resolve) => {
          hold(() => {
            resolve(first);
          });
        });
      },
      durability: () => Promise.resolve(progress.durability),
    };
  },
  useGuestInvitation: () => progress.invitation,
  useDeviceCompletions: (_store: unknown, enabled = true) => {
    progress.completionsEnabled.push(enabled);
    return enabled ? progress.completed : undefined;
  },
}));
vi.mock("../client/browser-support", () => ({ supportsPython: () => true }));
vi.mock("../client/saved-code", () => ({
  savedCodeKey: (course: string, lesson: string) => `${course}/${lesson}`,
  createCodeStore: (factory: unknown) => {
    progress.codeFactories.push(factory);
    return {
      load: () => Promise.resolve(progress.saved),
      save: () => Promise.resolve(),
    };
  },
}));
// The last symbol the workspace asked the editor to insert (FR-WSP-21).
const inserted = vi.hoisted(() => ({ last: undefined as unknown }));
vi.mock("./code-editor", () => ({
  CodeEditor: ({
    value,
    onChange,
    labelledBy,
    insert,
  }: {
    value: string;
    onChange: (next: string) => void;
    labelledBy: string;
    insert?: unknown;
  }) => {
    inserted.last = insert;
    return (
      <textarea
        aria-labelledby={labelledBy}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    );
  },
}));

const { Workspace } = await import("./workspace");
const { STOP_FACE_DELAY_MS } = await import("../client/stop-face");

const lesson = {
  id: "00000000-0000-4000-8000-00000000e001" as LessonId,
  xp: 10,
  course: { slug: "python-basics", title: "Python basics" },
  slug: "say-hello",
  title: EXAMPLE_LESSON.title,
  starterCode: EXAMPLE_LESSON.starter,
  hints: [],
  tests: EXAMPLE_LESSON.testCases,
  neighbours: { previous: null, next: null },
  // A lesson before this one, not completed: a pass here leaves one lesson.
  courseLessons: [
    { id: "00000000-0000-4000-8000-00000000e000", slug: "welcome" },
    { id: "00000000-0000-4000-8000-00000000e001", slug: "say-hello" },
  ],
};

function show() {
  return render(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
}

const editor = () => screen.getByRole("textbox", { name: words.work });
const button = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });

// jsdom has no media queries; each test says how wide the screen is.
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
let narrow = false;
// jsdom draws nothing, so it has no scrollIntoView; the tests panel calls it
// to show the completion line.
Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });

beforeEach(() => {
  narrow = false;
  // Motion is reduced here, so a check's rows and summary show at once; the
  // one-row-at-a-time reveal has its own tests (workspace-output.test.tsx).
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: (query === NARROW_QUERY && narrow) || query === REDUCED_MOTION,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  runtime.view = { ...INITIAL_VIEW, status: "ready" };
  runtime.chart = { runtime: { name: "ready" }, lesson: "untouched" };
  runtime.dispatch.mockReset();
  progress.first = true;
  progress.durability = "device";
  progress.record.mockReset();
  progress.hold = undefined;
  progress.invitation = null;
  progress.asked = 0;
  progress.codeFactories = [];
  progress.saved = undefined;
  progress.completed = new Set();
  progress.completionsEnabled = [];
  runtime.checkedSource = undefined;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("[FR-WSP-12] shortcuts", () => {
  // docs/spec/13-lesson-declutter-plan.md sections 2.3 and 2.4: the keys are
  // in a tooltip and in `aria-keyshortcuts`, never printed in the button.
  it("Run and Check name their keys for assistive technology, and show them in a tooltip only", async () => {
    show();
    expect(button(words.run).getAttribute("aria-keyshortcuts")).toBe("Control+Enter");
    expect(button(words.check).getAttribute("aria-keyshortcuts")).toBe("Control+Shift+Enter");
    expect(button(words.run).textContent).toBe(words.run);
    expect(button(words.check).textContent).toBe(words.check);
    expect(document.querySelector("[data-workspace] kbd")).toBeNull();

    act(() => {
      editor().focus();
    });
    await userEvent.tab();
    expect(document.activeElement).toBe(button(words.run));
    const runTip = await screen.findByRole("tooltip");
    expect(runTip.textContent).toBe(t("shortcut", { keys: "other", shift: "no" }));
    expect(runTip.querySelector('[dir="ltr"]')).not.toBeNull();
    expect(button(words.run).getAttribute("aria-describedby")).toContain(runTip.id);

    await userEvent.tab();
    expect(document.activeElement).toBe(button(words.check));
    await waitFor(() => {
      expect(screen.getByRole("tooltip").textContent).toBe(
        t("shortcut", { keys: "other", shift: "yes" }),
      );
    });
  });

  it("Ctrl Enter runs, Ctrl Shift Enter checks, and a held key presses nothing more", () => {
    show();
    fireEvent.keyDown(editor(), { key: "Enter", ctrlKey: true });
    fireEvent.keyDown(editor(), { key: "Enter", ctrlKey: true, shiftKey: true });
    const held = fireEvent.keyDown(editor(), { key: "Enter", ctrlKey: true, repeat: true });
    expect(runtime.dispatch.mock.calls.map(([event]) => event.type)).toEqual(["RUN", "CHECK"]);
    // The held key is still kept from the editor, which would add a line.
    expect(held).toBe(false);
  });
});

describe("[NFR-A11Y-04] the live region", () => {
  it("says a run's outcome once it has ended, and a check's summary", () => {
    const { rerender } = show();
    const region = () =>
      screen.getAllByRole("status").find((element) => element.textContent !== "");
    expect(region()).toBeUndefined();

    const result = {
      runId: "run-1" as RunId,
      outcome: { kind: "ok" } as const,
      truncated: false,
      durationMs: 3,
    };
    runtime.view = {
      ...runtime.view,
      output: [{ stream: "stdout", text: "hi\n" }],
      result,
      ended: "run",
    };
    rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(region()?.textContent).toBe(runAnnouncement(t, result, 1));

    runtime.view = {
      ...runtime.view,
      summary: { total: 2, passed: 1, failed: 1, notRun: 0, allPassed: false, timeLimit: false },
      ended: "check",
    };
    rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(region()?.textContent).toBe(t("summary", { passed: 1, total: 2 }));
  });
});

describe("[FR-WSP-10] reset with undo", () => {
  it("puts the starter code back after a confirmation, and Undo restores the code before it", async () => {
    show();
    const reset = button(words.reset);
    expect(reset.getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(editor(), { target: { value: "print('mine')" } });
    expect(reset.getAttribute("aria-disabled")).toBeNull();

    await userEvent.click(reset);
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: words.resetConfirm }),
    );
    expect(editor()).toHaveProperty("value", EXAMPLE_LESSON.starter);
    expect(screen.getByText(words.resetDone)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: words.undo }));
    expect(editor()).toHaveProperty("value", "print('mine')");
    expect(screen.queryByText(words.resetDone)).toBeNull();
  });
});

describe("[FR-WSP-04] a program the worker would refuse", () => {
  it("is not sent, and the reason is said until the code changes", async () => {
    show();
    fireEvent.change(editor(), { target: { value: "#".repeat(SOURCE_LIMIT + 1) } });
    await userEvent.click(button(words.run));
    expect(runtime.dispatch.mock.calls.map(([event]) => event.type)).toEqual(["CODE_EDITED"]);
    expect(await screen.findByText(t("tooLarge.source", { limit: SOURCE_LIMIT }))).toBeTruthy();
    fireEvent.change(editor(), { target: { value: "print()" } });
    expect(screen.queryByText(t("tooLarge.source", { limit: SOURCE_LIMIT }))).toBeNull();
  });
});

describe("[FR-WSP-08] the batch field", () => {
  it("gives one answer per line, and the line break after the last adds none", async () => {
    runtime.view = { ...runtime.view, interactiveInput: false };
    show();
    const field = screen.getByLabelText(words.batchLabel);
    await act(async () => {
      fireEvent.change(field, { target: { value: "3\n4\n" } });
      await Promise.resolve();
    });
    expect(runtime.program(false).stdin).toEqual(["3", "4"]);
    expect(runtime.program(true).stdin).toBeUndefined();
  });
});

describe("[FR-WSP-22] hints across the 768 px step", () => {
  // A tablet turned, or a window narrowed, rebuilds the layout; the hints the
  // learner has opened stay open (WP-9.1 design review, M2).
  it("keeps a revealed hint when the screen crosses 768 px, and does not move the focus", async () => {
    const listeners = new Set<() => void>();
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === NARROW_QUERY && narrow,
      addEventListener: (_type: "change", listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: "change", listener: () => void) => listeners.delete(listener),
    }));
    render(
      <Workspace
        lesson={{ ...lesson, hints: ["Keep it in a variable."] }}
        instructions={null}
        nonce="nonce"
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: words.showHint }));
    expect(screen.getByText("Keep it in a variable.")).toBeTruthy();
    const run = button(words.run);
    run.focus();
    act(() => {
      narrow = true;
      listeners.forEach((listener) => {
        listener();
      });
    });
    expect(screen.getByText("Keep it in a variable.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: words.showHint })).toBeNull();
    expect(document.activeElement?.closest("h3")).toBeNull();
  });
});

describe("[FR-WSP-13] below 768 px", () => {
  const views = () => within(screen.getByRole("tablist", { name: words.views }));
  const tab = (name: string) => views().getByRole("tab", { name });

  it("[FR-WSP-21] shows the symbol row in the Code view only, and its keys reach the editor", async () => {
    narrow = true;
    show();
    expect(screen.queryByRole("group", { name: words.symbolRow.label })).toBeNull();
    await userEvent.click(tab(words.viewCode));
    const row = screen.getByRole("group", { name: words.symbolRow.label });
    await userEvent.click(within(row).getByRole("button", { name: "Colon" }));
    expect(inserted.last).toEqual({ text: ":", request: 1 });
    await userEvent.click(within(row).getByRole("button", { name: "Tab" }));
    expect(inserted.last).toEqual({ text: { indent: true }, request: 2 });
    await userEvent.click(tab(words.viewOutput));
    expect(screen.queryByRole("group", { name: words.symbolRow.label })).toBeNull();
  });

  it("[FR-WSP-21] shows no symbol row at 768 px and wider", () => {
    show();
    expect(screen.queryByRole("group", { name: words.symbolRow.label })).toBeNull();
  });
  // A view that is not selected stays in the page, hidden and inert.
  const shown = (element: Element) => element.closest("[inert]") === null;
  const lessonAction = () => screen.getByRole("button", { name: words.toCode, hidden: true });
  const consoleTab = () => screen.getByRole("tab", { name: words.console, hidden: true });
  const testsTab = () => screen.getByRole("tab", { name: words.tests, hidden: true });
  const hiddenEditor = () => screen.getByRole("textbox", { name: words.work, hidden: true });

  it("shows one of three views, the Lesson first, with the others inert", () => {
    narrow = true;
    show();
    expect(
      views()
        .getAllByRole("tab")
        .map((element) => element.textContent),
    ).toEqual([
      words.viewLesson + words.viewLesson,
      words.viewCode + words.viewCode,
      words.viewOutput + words.viewOutput,
    ]);
    expect(tab(words.viewLesson).getAttribute("aria-selected")).toBe("true");
    expect(shown(lessonAction())).toBe(true);
    expect(shown(hiddenEditor())).toBe(false);
    expect(shown(consoleTab())).toBe(false);
    expect(
      document.querySelector(`[role="tabpanel"][aria-labelledby="${tab(words.viewLesson).id}"]`),
    ).not.toBeNull();
  });

  it("ends the Lesson view with one action that shows the Code view and focuses its tab", async () => {
    narrow = true;
    show();
    await userEvent.click(lessonAction());
    expect(shown(hiddenEditor())).toBe(true);
    expect(shown(lessonAction())).toBe(false);
    expect(document.activeElement).toBe(tab(words.viewCode));
  });

  it("moves between views with the arrow keys", async () => {
    narrow = true;
    show();
    act(() => {
      tab(words.viewLesson).focus();
    });
    await userEvent.keyboard("{ArrowRight}");
    expect(tab(words.viewCode).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab(words.viewCode));
    expect(shown(hiddenEditor())).toBe(true);
  });

  it("Run shows the Output view with the console, Check the Output view with the tests", async () => {
    narrow = true;
    show();
    await userEvent.click(button(words.run));
    expect(tab(words.viewOutput).getAttribute("aria-selected")).toBe("true");
    expect(shown(consoleTab())).toBe(true);
    expect(consoleTab().getAttribute("aria-selected")).toBe("true");
    await userEvent.click(tab(words.viewLesson));
    await userEvent.click(button(words.check));
    expect(tab(words.viewOutput).getAttribute("aria-selected")).toBe("true");
    expect(testsTab().getAttribute("aria-selected")).toBe("true");
    expect(runtime.dispatch.mock.calls.map(([event]) => event.type)).toEqual(["RUN", "CHECK"]);
  });

  it("a shortcut in the editor shows the Output view, keeps focus in the workspace, and works again", async () => {
    narrow = true;
    show();
    await userEvent.click(tab(words.viewCode));
    act(() => {
      hiddenEditor().focus();
    });
    fireEvent.keyDown(hiddenEditor(), { key: "Enter", ctrlKey: true });
    expect(tab(words.viewOutput).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab(words.viewOutput));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Enter", ctrlKey: true });
    expect(runtime.dispatch.mock.calls.map(([event]) => event.type)).toEqual(["RUN", "RUN"]);
  });

  it("Go to line on an error shows the Code view", async () => {
    narrow = true;
    runtime.view = {
      ...runtime.view,
      result: {
        runId: "run-1" as RunId,
        outcome: { kind: "syntax", message: "invalid syntax", line: 2 },
        truncated: false,
        durationMs: 3,
      },
      ended: "run",
    };
    show();
    await userEvent.click(tab(words.viewOutput));
    await userEvent.click(screen.getByRole("button", { name: t("goToLine", { line: 2 }) }));
    expect(tab(words.viewCode).getAttribute("aria-selected")).toBe("true");
    expect(shown(hiddenEditor())).toBe(true);
  });

  // docs/spec/13-lesson-declutter-plan.md section 2.3: the phone's bar holds
  // the same one Run or Stop button, and Check.
  it("keeps Run and Check in the bar in every view, with no icons or keys, and no Stop beside them", async () => {
    narrow = true;
    show();
    for (const name of [words.viewLesson, words.viewCode, words.viewOutput]) {
      await userEvent.click(tab(name));
      expect(shown(button(words.run))).toBe(true);
      expect(shown(button(words.check))).toBe(true);
      expect(screen.queryByRole("button", { name: words.stop })).toBeNull();
    }
    expect(button(words.run).textContent).toBe(words.run);
    expect(button(words.run).querySelector("svg")).toBeNull();
  });

  it("places the bar above the on-screen keyboard from the visual viewport", () => {
    narrow = true;
    const listeners = new Map<string, () => void>();
    const viewport = {
      height: 460,
      offsetTop: 0,
      addEventListener: (type: string, listener: () => void) => {
        listeners.set(type, listener);
      },
      removeEventListener: (type: string) => {
        listeners.delete(type);
      },
    };
    vi.stubGlobal("visualViewport", viewport);
    const height = vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(800);
    const { container, unmount } = show();
    const root = container.querySelector<HTMLElement>("[data-workspace]");
    expect(root?.style.getPropertyValue("--keyboard-inset")).toBe("340px");
    viewport.height = 800;
    act(() => {
      listeners.get("resize")?.();
    });
    expect(root?.style.getPropertyValue("--keyboard-inset")).toBe("0px");
    unmount();
    expect(listeners.size).toBe(0);
    height.mockRestore();
  });

  it("says a run's outcome from any view", () => {
    narrow = true;
    const { rerender } = show();
    const result = {
      runId: "run-1" as RunId,
      outcome: { kind: "ok" } as const,
      truncated: false,
      durationMs: 3,
    };
    runtime.view = { ...runtime.view, output: [], result, ended: "run" };
    rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    const region = screen
      .getAllByRole("status")
      .find((element) => element.textContent === runAnnouncement(t, result, 0));
    expect(region).toBeDefined();
    expect(region?.closest("[inert], [hidden]")).toBeNull();
  });

  it("is not built at 768 px and wider", () => {
    show();
    expect(screen.queryByRole("tablist", { name: words.views })).toBeNull();
    expect(screen.queryByRole("button", { name: words.toCode })).toBeNull();
  });
});

describe("[FR-WSP-06] [FR-PRG-01] [NFR-REL-01] the completion moment", () => {
  const passedAll = {
    total: 2,
    passed: 2,
    failed: 0,
    notRun: 0,
    allPassed: true,
    timeLimit: false,
  };
  const passedOne = {
    total: 2,
    passed: 1,
    failed: 1,
    notRun: 0,
    allPassed: false,
    timeLimit: false,
  };
  const line = () => document.querySelector("[data-completion]")?.textContent ?? null;
  const regions = () => screen.getAllByRole("status").map((element) => element.textContent);
  const completionRegion = () =>
    document.querySelector("[data-completion-announcement]")?.textContent ?? "";
  const again = (ended: "run" | "check", rerender: (ui: React.ReactElement) => void) => {
    runtime.view = { ...runtime.view, ended };
    rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
  };

  async function check(summary: typeof passedAll, rerender: (ui: React.ReactElement) => void) {
    fireEvent.change(editor(), { target: { value: 'print("mine")' } });
    await userEvent.click(button(words.check));
    runtime.checkedSource = 'print("mine")';
    runtime.view = { ...runtime.view, summary, ended: "check" };
    await act(async () => {
      rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
      await Promise.resolve();
    });
  }

  it("keeps a pass on the device with the checked code, and shows the XP of a first pass", async () => {
    const { rerender } = show();
    await check(passedAll, rerender);
    expect(progress.record).toHaveBeenCalledOnce();
    expect(progress.record.mock.calls[0]?.[0]).toMatchObject({
      lessonId: lesson.id,
      code: 'print("mine")',
    });
    await waitFor(() => {
      expect(line()).toBe(t("completeFirst", { xp: 10 }));
    });
    // Two regions: the summary is not said again when the completion arrives.
    expect(regions()).toContain(t("summary", { passed: 2, total: 2 }));
    expect(regions()).not.toContain(
      `${t("summary", { passed: 2, total: 2 })}. ${t("completeFirst", { xp: 10 })}`,
    );
    // The course's line is read with it (docs/spec/14-launch-gaps-plan.md section 2.2).
    expect(completionRegion()).toBe(
      `${t("completeFirst", { xp: 10 })} ${t("lessonsLeft", { count: 1 })}`,
    );
  });

  it("keeps the code the check started with, not the code typed since", async () => {
    const { rerender } = show();
    await check(passedAll, rerender);
    fireEvent.change(editor(), { target: { value: 'print("later")' } });
    expect(progress.record.mock.calls[0]?.[0].code).toBe('print("mine")');
    runtime.checkedSource = 'print("started late")';
    runtime.view = { ...runtime.view, summary: { ...passedAll }, ended: "check" };
    await act(async () => {
      rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
      await Promise.resolve();
    });
    expect(progress.record.mock.calls[1]?.[0].code).toBe('print("started late")');
  });

  it("shows the XP line even when a run starts before the device answers", async () => {
    let answer: (() => void) | undefined;
    progress.hold = (release) => {
      answer = release;
    };
    const { rerender } = show();
    await check(passedAll, rerender);
    again("run", rerender);
    await act(async () => {
      answer?.();
      await Promise.resolve();
    });
    again("check", rerender);
    await waitFor(() => {
      expect(line()).toBe(t("completeFirst", { xp: 10 }));
    });
    expect(progress.record).toHaveBeenCalledOnce();
  });

  it("shows the notice when a write is refused during the visit", async () => {
    const { rerender } = show();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(words.memoryTitle)).toBeNull();
    progress.durability = "memory";
    await check(passedAll, rerender);
    expect(await screen.findByText(words.memoryTitle)).toBeTruthy();
  });

  it("says a repeat pass earns no XP again", async () => {
    progress.first = false;
    const { rerender } = show();
    await check(passedAll, rerender);
    await waitFor(() => {
      expect(line()).toBe(words.completeAgain);
    });
    expect(screen.queryAllByText(t("completeFirst", { xp: 10 }))).toEqual([]);
  });

  it("keeps one pass once, however often the same result renders", async () => {
    const { rerender } = show();
    await check(passedAll, rerender);
    again("run", rerender);
    again("check", rerender);
    expect(progress.record).toHaveBeenCalledOnce();
  });

  it("keeps nothing and says nothing of completion when a test fails", async () => {
    const { rerender } = show();
    await check(passedOne, rerender);
    expect(progress.record).not.toHaveBeenCalled();
    expect(line()).toBeNull();
    expect(regions()).toContain(t("summary", { passed: 1, total: 2 }));
    expect(completionRegion()).toBe("");
  });

  it("drops the completion line when a later check fails", async () => {
    const { rerender } = show();
    await check(passedAll, rerender);
    await waitFor(() => {
      expect(line()).toBe(t("completeFirst", { xp: 10 }));
    });
    runtime.view = { ...runtime.view, summary: { ...passedOne }, ended: "check" };
    rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(line()).toBeNull();
  });

  const INVITATION = "Save your progress here";
  const invitation = () => screen.queryByText(INVITATION);

  it("[FR-AUTH-07] invites a guest below a first completion, without a dialog", async () => {
    progress.invitation = <p>{INVITATION}</p>;
    const { rerender } = show();
    expect(invitation()).toBeNull();
    await check(passedAll, rerender);
    await waitFor(() => {
      expect(invitation()).not.toBeNull();
    });
    const host = invitation()?.closest("[data-invitation-host]");
    expect(host?.getAttribute("tabindex")).toBe("-1");
    // Below the completion line, in the tests panel, and nothing is modal.
    const completion = document.querySelector("[data-completion]");
    expect(completion?.compareDocumentPosition(host!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(button(words.check).hasAttribute("disabled")).toBe(false);
  });

  it("[FR-AUTH-07] does not invite after a repeat pass", async () => {
    progress.invitation = <p>{INVITATION}</p>;
    progress.first = false;
    const { rerender } = show();
    await check(passedAll, rerender);
    await waitFor(() => {
      expect(line()).toBe(words.completeAgain);
    });
    expect(invitation()).toBeNull();
  });

  it("[FR-AUTH-07] does not invite a signed-in learner, for whom the layout hands down nothing", async () => {
    progress.invitation = null;
    const { rerender } = show();
    await check(passedAll, rerender);
    await waitFor(() => {
      expect(line()).toBe(t("completeFirst", { xp: 10 }));
    });
    expect(document.querySelector("[data-invitation-host]")).toBeNull();
  });

  it("[FR-AUTH-07] does not say progress is saved on the device when it is kept only in memory", async () => {
    progress.invitation = <p>{INVITATION}</p>;
    progress.durability = "memory";
    const { rerender } = show();
    await check(passedAll, rerender);
    await waitFor(() => {
      expect(line()).toBe(t("completeFirst", { xp: 10 }));
    });
    expect(invitation()).toBeNull();
  });

  it("drops the invitation with the completion line when a later check fails", async () => {
    progress.invitation = <p>{INVITATION}</p>;
    const { rerender } = show();
    await check(passedAll, rerender);
    await waitFor(() => {
      expect(invitation()).not.toBeNull();
    });
    runtime.view = { ...runtime.view, summary: { ...passedOne }, ended: "check" };
    rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(invitation()).toBeNull();
  });

  it("says when the device keeps nothing past this tab", async () => {
    progress.durability = "memory";
    show();
    expect(await screen.findByText(words.memoryTitle)).toBeTruthy();
    expect(screen.getByText(words.memoryBody)).toBeTruthy();
  });

  it("[FR-PRG-06] says while a completed lesson is not saved to the account", async () => {
    show();
    expect(screen.queryByText(words.unsyncedTitle)).toBeNull();
    act(() => sync.set(true));
    expect(await screen.findByText(words.unsyncedTitle)).toBeTruthy();
    act(() => sync.set(false));
    expect(screen.queryByText(words.unsyncedTitle)).toBeNull();
  });

  it("shows no storage notice when the device keeps progress", async () => {
    show();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(words.memoryTitle)).toBeNull();
  });
});

describe("[FR-WSP-11] previous and next in the instructions", () => {
  // docs/spec/13-lesson-declutter-plan.md section 1.5.
  const between = {
    ...lesson,
    hints: ["Keep it in a variable."],
    neighbours: {
      previous: { slug: "welcome", title: "Welcome" },
      next: { slug: "add", title: "Add two numbers" },
    },
  };
  const nextName = t.markup("neighbour", {
    direction: words.next,
    name: "Add two numbers",
    title: (chunks) => chunks,
  });
  const showBetween = () =>
    render(<Workspace lesson={between} instructions={<p>Read me</p>} nonce="nonce" />);

  it("end the instructions, after the hints, from 768 px", () => {
    showBetween();
    const instructions = screen.getByRole("region", { name: words.instructions });
    const nav = within(instructions).getByRole("navigation", { name: words.lessons });
    const hintControl = within(instructions).getByRole("button", { name: words.showHint });
    expect(hintControl.compareDocumentPosition(nav)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(nav).getAllByRole("link")).toHaveLength(2);
    // No row of its own under the work: one navigation in the page.
    expect(screen.getAllByRole("navigation", { name: words.lessons })).toHaveLength(1);
  });

  it("end the Lesson view below 768 px, under the way to the code, and only there", async () => {
    narrow = true;
    showBetween();
    const toCode = screen.getByRole("button", { name: words.toCode });
    const nav = screen.getByRole("navigation", { name: words.lessons });
    expect(toCode.compareDocumentPosition(nav)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(nav.closest("[role='tabpanel']")).toBe(toCode.closest("[role='tabpanel']"));
    // A view that is not selected stays in the page, inert: in the Output
    // view, previous and next go with the Lesson view.
    expect(nav.closest("[inert]")).toBeNull();
    await userEvent.click(screen.getByRole("tab", { name: words.viewOutput }));
    expect(nav.closest("[inert]")).not.toBeNull();
    expect(screen.getAllByRole("navigation", { name: words.lessons, hidden: true })).toHaveLength(
      1,
    );
  });

  it("after a pass, the next lesson is the completion block's action", async () => {
    const { rerender } = showBetween();
    expect(screen.getAllByRole("link", { name: nextName })).toHaveLength(1);
    fireEvent.change(editor(), { target: { value: 'print("mine")' } });
    await userEvent.click(button(words.check));
    runtime.checkedSource = 'print("mine")';
    runtime.view = {
      ...runtime.view,
      summary: { total: 2, passed: 2, failed: 0, notRun: 0, allPassed: true, timeLimit: false },
      ended: "check",
    };
    await act(async () => {
      rerender(<Workspace lesson={between} instructions={<p>Read me</p>} nonce="nonce" />);
      await Promise.resolve();
    });
    const output = screen.getByRole("region", { name: words.output });
    const action = within(output).getByRole("link", { name: nextName });
    expect(action.getAttribute("href")).toBe("/learn/python-basics/add");
    expect(action.className).toContain("bg-accent");
    const nav = screen.getByRole("navigation", { name: words.lessons });
    expect(within(nav).getByRole("link", { name: nextName }).className).not.toContain("accent");
  });

  it("[FR-WSP-25] has no Next action after a pass at the course's last lesson", async () => {
    const last = { ...between, neighbours: { previous: between.neighbours.previous, next: null } };
    const { rerender } = render(<Workspace lesson={last} instructions={null} nonce="nonce" />);
    fireEvent.change(editor(), { target: { value: 'print("mine")' } });
    await userEvent.click(button(words.check));
    runtime.checkedSource = 'print("mine")';
    runtime.view = {
      ...runtime.view,
      summary: { total: 2, passed: 2, failed: 0, notRun: 0, allPassed: true, timeLimit: false },
      ended: "check",
    };
    await act(async () => {
      rerender(<Workspace lesson={last} instructions={null} nonce="nonce" />);
      await Promise.resolve();
    });
    expect(document.querySelector("[data-completion]")).not.toBeNull();
    const output = screen.getByRole("region", { name: words.output });
    expect(within(output).queryByRole("link", { name: new RegExp(`^${words.next}`) })).toBeNull();
  });
});

describe("[FR-WSP-25] what follows a pass (docs/spec/14-launch-gaps-plan.md section 2.2)", () => {
  const WELCOME = "00000000-0000-4000-8000-00000000e000";
  const ADD = "00000000-0000-4000-8000-00000000e002";
  const passedAll = {
    total: 2,
    passed: 2,
    failed: 0,
    notRun: 0,
    allPassed: true,
    timeLimit: false,
  };
  // Three lessons; this one is in the middle, so it has a next lesson.
  const middle = {
    ...lesson,
    neighbours: {
      previous: { slug: "welcome", title: "Welcome" },
      next: { slug: "add", title: "Add two numbers" },
    },
    courseLessons: [
      { id: WELCOME, slug: "welcome" },
      { id: lesson.id, slug: "say-hello" },
      { id: ADD, slug: "add" },
    ],
  };
  // The same course, at its last lesson.
  const last = {
    ...lesson,
    neighbours: { previous: { slug: "add", title: "Add two numbers" }, next: null },
    courseLessons: [
      { id: WELCOME, slug: "welcome" },
      { id: ADD, slug: "add" },
      { id: lesson.id, slug: "say-hello" },
    ],
  };
  const output = () => screen.getByRole("region", { name: words.output });
  const ending = () => document.querySelector("[data-course-ending]")?.textContent ?? null;
  const completionRegion = () =>
    document.querySelector("[data-completion-announcement]")?.textContent ?? "";
  const nextName = new RegExp(`^${words.next}`);

  async function pass(
    shown: LearnerLesson,
    rerender: (ui: React.ReactElement) => void,
    community?: string,
  ) {
    fireEvent.change(editor(), { target: { value: 'print("mine")' } });
    await userEvent.click(button(words.check));
    runtime.checkedSource = 'print("mine")';
    runtime.view = { ...runtime.view, summary: passedAll, ended: "check" };
    await act(async () => {
      rerender(
        <Workspace lesson={shown} instructions={null} nonce="nonce" community={community} />,
      );
      await Promise.resolve();
    });
  }

  it("offers the next lesson, with no line on the course, while lessons remain and one follows", async () => {
    const { rerender } = render(<Workspace lesson={middle} instructions={null} nonce="nonce" />);
    await pass(middle, rerender);
    await waitFor(() => {
      expect(within(output()).getByRole("link", { name: nextName })).toBeTruthy();
    });
    expect(ending()).toBeNull();
    expect(completionRegion()).toBe(t("completeFirst", { xp: 10 }));
  });

  it("after the last lesson with lessons left, says how many and offers the first not completed", async () => {
    // The second lesson is completed, the first is not.
    progress.completed = new Set([ADD]);
    const { rerender } = render(<Workspace lesson={last} instructions={null} nonce="nonce" />);
    await pass(last, rerender);
    await waitFor(() => {
      expect(ending()).toBe(t("lessonsLeft", { count: 1 }));
    });
    const action = within(output()).getByRole("link", {
      name: catalogs.en.catalog.common.action.continue,
    });
    expect(action.getAttribute("href")).toBe("/learn/python-basics/welcome");
    expect(action.className).toContain("bg-accent");
    expect(within(output()).queryByRole("link", { name: nextName })).toBeNull();
    expect(completionRegion()).toBe(
      `${t("completeFirst", { xp: 10 })} ${t("lessonsLeft", { count: 1 })}`,
    );
  });

  it("completes the course at the pass that completes it, wherever the lesson sits, and goes back to the course", async () => {
    // The two others are completed; this lesson is not yet in the list.
    progress.completed = new Set([WELCOME, ADD]);
    const { rerender } = render(<Workspace lesson={middle} instructions={null} nonce="nonce" />);
    await pass(middle, rerender);
    const complete = t("courseComplete", { total: 3, course: "Python basics" });
    await waitFor(() => {
      expect(ending()).toBe(complete);
    });
    const action = within(output()).getByRole("link", { name: words.backToCourse });
    expect(action.getAttribute("href")).toBe("/courses/python-basics");
    expect(action.className).toContain("bg-accent");
    // No Next action, though the lesson has a next one.
    expect(within(output()).queryByRole("link", { name: nextName })).toBeNull();
    expect(completionRegion()).toBe(`${t("completeFirst", { xp: 10 })} ${complete}`);
  });

  it("completes the course again at a later pass of a completed course", async () => {
    progress.first = false;
    progress.completed = new Set([WELCOME, lesson.id, ADD]);
    const { rerender } = render(<Workspace lesson={middle} instructions={null} nonce="nonce" />);
    await pass(middle, rerender);
    await waitFor(() => {
      expect(ending()).toBe(t("courseComplete", { total: 3, course: "Python basics" }));
    });
    expect(document.querySelector("[data-completion]")?.textContent).toBe(t("completeAgain"));
    expect(within(output()).getByRole("link", { name: words.backToCourse })).toBeTruthy();
  });

  it("[FR-AUTH-07] keeps a guest's invitation at the end of the block, after the action", async () => {
    progress.invitation = <p>Save your progress here</p>;
    progress.completed = new Set([WELCOME, ADD]);
    const { rerender } = render(<Workspace lesson={last} instructions={null} nonce="nonce" />);
    await pass(last, rerender);
    const invitation = await screen.findByText("Save your progress here");
    const action = within(output()).getByRole("link", { name: words.backToCourse });
    expect(action.compareDocumentPosition(invitation)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  describe("[FR-SYS-03] the community after a course", () => {
    // docs/spec/14-launch-gaps-plan.md section 3.4.
    const COMMUNITY = "https://join.heapacademy.dev/";
    const shellWords = catalogs.en.shell;
    const communityName = shellWords.newTab.replace("{label}", shellWords.footer.community);
    const communityLine = () => document.querySelector("[data-completion-community]");

    it("offers the community under the action once the course is complete, when it is set", async () => {
      progress.invitation = <p>Save your progress here</p>;
      progress.completed = new Set([WELCOME, ADD]);
      const { rerender } = render(
        <Workspace lesson={middle} instructions={null} nonce="nonce" community={COMMUNITY} />,
      );
      await pass(middle, rerender, COMMUNITY);
      await waitFor(() => {
        expect(communityLine()).not.toBeNull();
      });
      expect(communityLine()?.textContent).toBe(
        `${words.courseCompleteCommunity}${shellWords.footer.community}`,
      );
      const link = within(output()).getByRole("link", { name: communityName });
      expect(link.getAttribute("href")).toBe(COMMUNITY);
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link.className).toContain("min-h-target");
      // Under the action, and before a guest's invitation, which keeps its place at the end.
      const action = within(output()).getByRole("link", { name: words.backToCourse });
      expect(action.compareDocumentPosition(link)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      const invitation = screen.getByText("Save your progress here");
      expect(link.compareDocumentPosition(invitation)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it("[NFR-I18N-03] offers it in Arabic on an Arabic page", async () => {
      progress.completed = new Set([WELCOME, ADD]);
      const arabicShell = catalogs.ar.shell;
      // A new element each time, so the rerender reads the runtime's new view.
      const shown = () => (
        <MessagesProvider locale="ar">
          <Workspace lesson={middle} instructions={null} nonce="nonce" community={COMMUNITY} />
        </MessagesProvider>
      );
      const { rerender } = renderBare(shown());
      fireEvent.change(screen.getByRole("textbox", { name: catalogs.ar.workspace.work }), {
        target: { value: 'print("mine")' },
      });
      await userEvent.click(
        screen.getByRole("button", { name: new RegExp(`^${catalogs.ar.workspace.check}`) }),
      );
      runtime.checkedSource = 'print("mine")';
      runtime.view = { ...runtime.view, summary: passedAll, ended: "check" };
      await act(async () => {
        rerender(shown());
        await Promise.resolve();
      });
      await waitFor(() => {
        expect(communityLine()).not.toBeNull();
      });
      expect(communityLine()?.textContent).toBe(
        `${catalogs.ar.workspace.courseCompleteCommunity}${arabicShell.footer.community}`,
      );
      const link = screen.getByRole("link", {
        name: arabicShell.newTab.replace("{label}", arabicShell.footer.community),
      });
      expect(link.getAttribute("href")).toBe(COMMUNITY);
    });

    it("shows nothing in its place when the community is not set", async () => {
      progress.completed = new Set([WELCOME, ADD]);
      const { rerender } = render(<Workspace lesson={middle} instructions={null} nonce="nonce" />);
      await pass(middle, rerender);
      await waitFor(() => {
        expect(ending()).toBe(t("courseComplete", { total: 3, course: "Python basics" }));
      });
      expect(communityLine()).toBeNull();
      expect(screen.queryByText(words.courseCompleteCommunity)).toBeNull();
      // The action is the block's last line.
      const action = within(output()).getByRole("link", { name: words.backToCourse });
      expect(
        document.querySelector("[data-completion-block]")?.lastElementChild?.contains(action),
      ).toBe(true);
    });

    it("is not offered while lessons remain, at the last lesson or before it", async () => {
      progress.completed = new Set([ADD]);
      const first = render(
        <Workspace lesson={last} instructions={null} nonce="nonce" community={COMMUNITY} />,
      );
      await pass(last, first.rerender, COMMUNITY);
      await waitFor(() => {
        expect(ending()).toBe(t("lessonsLeft", { count: 1 }));
      });
      expect(communityLine()).toBeNull();
      first.unmount();

      progress.completed = new Set();
      const second = render(
        <Workspace lesson={middle} instructions={null} nonce="nonce" community={COMMUNITY} />,
      );
      await pass(middle, second.rerender, COMMUNITY);
      await waitFor(() => {
        expect(within(output()).getByRole("link", { name: nextName })).toBeTruthy();
      });
      expect(communityLine()).toBeNull();
    });
  });

  it("waits for the device's completions before it shows the block", async () => {
    progress.completed = undefined;
    const { rerender } = render(<Workspace lesson={last} instructions={null} nonce="nonce" />);
    await pass(last, rerender);
    expect(progress.record).toHaveBeenCalledOnce();
    expect(document.querySelector("[data-completion]")).toBeNull();
    expect(completionRegion()).toBe("");
    // The device answers: the pass that completes the course says so at once.
    progress.completed = new Set([WELCOME, ADD]);
    await act(async () => {
      rerender(<Workspace lesson={last} instructions={null} nonce="nonce" />);
      await Promise.resolve();
    });
    expect(ending()).toBe(t("courseComplete", { total: 3, course: "Python basics" }));
  });
});

describe("[FR-ADM-08] the admin's preview", () => {
  const preview = { backHref: "/admin/lessons/x", backLabel: "Back to the lesson editor" };
  const passedAll = {
    total: 2,
    passed: 2,
    failed: 0,
    notRun: 0,
    allPassed: true,
    timeLimit: false,
  };
  const showPreview = () =>
    render(<Workspace lesson={lesson} instructions={null} nonce="nonce" preview={preview} />);

  it("says it is a preview, and its back link goes to the editor", () => {
    showPreview();
    expect(screen.getByText(words.previewBody)).toBeTruthy();
    const back = screen.getByRole("link", { name: preview.backLabel });
    expect(back.getAttribute("href")).toBe(preview.backHref);
    expect(screen.queryByRole("link", { name: lesson.course.title })).toBeNull();
    expect(screen.queryByRole("navigation", { name: words.lessons })).toBeNull();
  });

  it("[FR-WSP-11] has no previous, no next and no Next action, even for a lesson with neighbours", async () => {
    // The guards themselves: a preview of a lesson that has neighbours (code review, MINOR).
    const between = {
      ...lesson,
      neighbours: {
        previous: { slug: "welcome", title: "Welcome" },
        next: { slug: "add", title: "Add two numbers" },
      },
    };
    const { rerender } = render(
      <Workspace lesson={between} instructions={null} nonce="nonce" preview={preview} />,
    );
    expect(screen.queryByRole("navigation", { name: words.lessons })).toBeNull();
    await userEvent.click(button(words.check));
    runtime.view = { ...runtime.view, summary: passedAll, ended: "check" };
    await act(async () => {
      rerender(<Workspace lesson={between} instructions={null} nonce="nonce" preview={preview} />);
      await Promise.resolve();
    });
    expect(document.querySelector("[data-completion]")?.textContent).toBe(words.previewComplete);
    expect(screen.queryByRole("link", { name: new RegExp(`^${words.next}`) })).toBeNull();
  });

  it("records no pass and asks nothing of the device, and says so when every test passes", async () => {
    progress.invitation = <p>Save your progress here</p>;
    progress.durability = "memory";
    const { rerender } = showPreview();
    await userEvent.click(button(words.check));
    runtime.view = { ...runtime.view, summary: passedAll, ended: "check" };
    await act(async () => {
      rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" preview={preview} />);
      await Promise.resolve();
    });
    expect(document.querySelector("[data-completion]")?.textContent).toBe(words.previewComplete);
    expect(progress.record).not.toHaveBeenCalled();
    expect(progress.asked).toBe(0);
    // The completions are not read from the device either, and no course line shows.
    expect(progress.completionsEnabled.every((enabled) => !enabled)).toBe(true);
    expect(document.querySelector("[data-course-ending]")).toBeNull();
    expect(document.querySelector("[data-completion-action]")).toBeNull();
    // No storage warning and no invitation: the banner already says nothing is kept.
    expect(screen.queryByText(words.memoryTitle)).toBeNull();
    expect(screen.queryByText("Save your progress here")).toBeNull();
  });

  it("turns Check off for a draft with no test case yet, and the tests panel says why", async () => {
    render(
      <Workspace
        lesson={{ ...lesson, tests: [] }}
        instructions={null}
        nonce="nonce"
        preview={preview}
      />,
    );
    expect(button(words.check).hasAttribute("disabled")).toBe(true);
    fireEvent.keyDown(editor(), { key: "Enter", ctrlKey: true, shiftKey: true });
    expect(runtime.dispatch).not.toHaveBeenCalledWith({ type: "CHECK" });
    await userEvent.click(screen.getByRole("tab", { name: words.tests }));
    expect(screen.getByText(words.noTests)).toBeTruthy();
    expect(button(words.run).hasAttribute("disabled")).toBe(false);
  });

  it("keeps code in memory only, so a learner's saved code is never read or replaced", () => {
    // A browser with IndexedDB, which jsdom does not have.
    vi.stubGlobal("indexedDB", { open: () => undefined });
    showPreview();
    expect(progress.codeFactories).toEqual([undefined]);
  });

  it("a learner's workspace keeps code on the device", () => {
    vi.stubGlobal("indexedDB", { open: () => undefined });
    show();
    expect(progress.codeFactories).toHaveLength(1);
    expect(progress.codeFactories[0]).toBe(indexedDB);
  });
});

// docs/spec/13-lesson-declutter-plan.md section 2.3: Run and Stop are one
// button, which turns into Stop once a run or a check has gone on for
// STOP_FACE_DELAY_MS, so focus never moves when it changes.
describe("[FR-WSP-07] [NFR-A11Y-03] one Run or Stop button", () => {
  const again = (view: ReturnType<typeof show>) => {
    view.rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
  };
  const going = (view: ReturnType<typeof show>, name: "running" | "checking" | "awaitingInput") => {
    runtime.chart = { runtime: { name }, lesson: "untouched" };
    again(view);
  };
  const ended = (view: ReturnType<typeof show>, name: "ready" | "restarting") => {
    runtime.chart =
      name === "ready"
        ? { runtime: { name }, lesson: "untouched" }
        : { runtime: { name, pending: null, reason: "stopped" }, lesson: "untouched" };
    again(view);
  };
  const wait = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };
  const stop = () => screen.queryByRole("button", { name: words.stop });

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a run that ends at 100 ms never shows Stop", () => {
    const view = show();
    const run = button(words.run);
    going(view, "running");
    wait(100);
    expect(stop()).toBeNull();
    ended(view, "ready");
    wait(STOP_FACE_DELAY_MS);
    expect(stop()).toBeNull();
    expect(button(words.run)).toBe(run);
  });

  it("a run still going at 300 ms shows Stop on the same element, which keeps focus", () => {
    const view = show();
    const run = button(words.run);
    act(() => {
      run.focus();
    });
    going(view, "running");
    wait(STOP_FACE_DELAY_MS - 1);
    // Before the delay it is Run in its pending form: a second press stops nothing.
    expect(stop()).toBeNull();
    expect(run.getAttribute("aria-disabled")).toBe("true");
    wait(1);
    expect(stop()).toBe(run);
    expect(document.activeElement).toBe(run);
    expect(run.getAttribute("aria-disabled")).toBeNull();
    // The keys belong to Run only.
    expect(run.hasAttribute("aria-keyshortcuts")).toBe(false);
    fireEvent.keyDown(run, { key: "Enter", ctrlKey: true });
    expect(runtime.dispatch).not.toHaveBeenCalled();
  });

  it("Stop pressed sends STOP and turns the button back into Run, with focus still on it", () => {
    const view = show();
    const run = button(words.run);
    going(view, "running");
    wait(STOP_FACE_DELAY_MS);
    act(() => {
      run.focus();
    });
    fireEvent.keyDown(run, { key: "Enter" });
    fireEvent.keyUp(run, { key: "Enter" });
    expect(runtime.dispatch.mock.calls.map(([event]) => event.type)).toEqual(["STOP"]);
    ended(view, "restarting");
    expect(stop()).toBeNull();
    expect(button(words.run)).toBe(run);
    expect(document.activeElement).toBe(run);
    ended(view, "ready");
    expect(button(words.run)).toBe(run);
    expect(run.getAttribute("aria-keyshortcuts")).toBe("Control+Enter");
    expect(document.activeElement).toBe(run);
  });

  it("waits the plan's 300 ms", () => {
    expect(STOP_FACE_DELAY_MS).toBe(300);
  });

  // Learners run code again and again: the delay holds for every run, not
  // only the first.
  it("waits the delay again on the next run, after a run that showed Stop", () => {
    const view = show();
    going(view, "running");
    wait(STOP_FACE_DELAY_MS);
    expect(stop()).not.toBeNull();
    ended(view, "ready");
    expect(stop()).toBeNull();
    going(view, "running");
    expect(stop()).toBeNull();
    wait(STOP_FACE_DELAY_MS - 1);
    expect(stop()).toBeNull();
    wait(1);
    expect(stop()).not.toBeNull();
  });

  it("a program waiting for input counts as running, and so does a check", () => {
    const view = show();
    going(view, "awaitingInput");
    wait(STOP_FACE_DELAY_MS);
    expect(stop()).not.toBeNull();
    ended(view, "ready");
    going(view, "checking");
    wait(STOP_FACE_DELAY_MS);
    expect(stop()).not.toBeNull();
  });
});

// docs/spec/13-lesson-declutter-plan.md section 2.2.
describe("[FR-WSP-10] the editor's bar", () => {
  it("shows the label, and Reset as an icon-only ghost button named from the catalog", () => {
    show();
    const label = screen.getByRole("heading", { level: 2, name: words.work });
    expect(label.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["text-xs", "font-medium", "text-text-dim"]),
    );
    expect(label.className).not.toContain("sr-only");
    const reset = button(words.reset);
    expect(reset.getAttribute("aria-label")).toBe(words.reset);
    expect(reset.textContent).toBe("");
    expect(reset.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["size-target", "border-transparent"]),
    );
  });

  it("says the code from the last visit is back, in a status, until the first edit", async () => {
    progress.saved = "print('from last time')";
    show();
    const line = await screen.findByText(words.restored);
    expect(line.getAttribute("role")).toBe("status");
    fireEvent.change(editor(), { target: { value: "print('new')" } });
    expect(screen.queryByText(words.restored)).toBeNull();
  });

  it("drops the line at the first Run, and at the first Check", async () => {
    progress.saved = "print('from last time')";
    const view = show();
    await screen.findByText(words.restored);
    await userEvent.click(button(words.run));
    expect(screen.queryByText(words.restored)).toBeNull();
    view.unmount();
    show();
    await screen.findByText(words.restored);
    await userEvent.click(button(words.check));
    expect(screen.queryByText(words.restored)).toBeNull();
  });
});

// docs/spec/13-lesson-declutter-plan.md section 2.5.
describe("[FR-WSP-01] the output area from 768 px", () => {
  const root = () => document.querySelector("[data-workspace]");

  it("is collapsed until the first Run, then stays expanded", async () => {
    const view = show();
    expect(root()?.getAttribute("data-output")).toBe("collapsed");
    await userEvent.click(button(words.run));
    expect(root()?.getAttribute("data-output")).toBe("expanded");
    // The run ends and its output is cleared by a later edit: it stays expanded.
    runtime.view = { ...INITIAL_VIEW, status: "ready" };
    view.rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(root()?.getAttribute("data-output")).toBe("expanded");
  });

  it("expands when the Tests tab is chosen, and stays so back on the Console", async () => {
    show();
    await userEvent.click(screen.getByRole("tab", { name: words.tests }));
    expect(root()?.getAttribute("data-output")).toBe("expanded");
    await userEvent.click(screen.getByRole("tab", { name: words.console }));
    expect(root()?.getAttribute("data-output")).toBe("expanded");
  });

  it("expands for a request for input that arrives without a press", () => {
    const view = show();
    runtime.chart = { runtime: { name: "awaitingInput" }, lesson: "untouched" };
    view.rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(root()?.getAttribute("data-output")).toBe("expanded");
  });

  it("expands for an error that arrives without a press", () => {
    const view = show();
    runtime.view = {
      ...runtime.view,
      result: {
        runId: "run-1" as RunId,
        outcome: { kind: "syntax", message: "SyntaxError: invalid syntax", line: 1 },
        truncated: false,
        durationMs: 2,
      },
      ended: "run",
    };
    view.rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(root()?.getAttribute("data-output")).toBe("expanded");
  });

  const passedAll = {
    total: 2,
    passed: 2,
    failed: 0,
    notRun: 0,
    allPassed: true,
    timeLimit: false,
  };

  it("[FR-WSP-24] shares the height with the editor after a check that passed, and stays so", async () => {
    // docs/spec/14-launch-gaps-plan.md section 2.1.
    const view = show();
    await userEvent.click(button(words.check));
    expect(root()?.getAttribute("data-output")).toBe("expanded");
    runtime.view = { ...runtime.view, summary: passedAll, ended: "check" };
    view.rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(root()?.getAttribute("data-output")).toBe("passed");
    // A later run, and a later check that fails, keep it until the page is left.
    runtime.view = {
      ...runtime.view,
      summary: { ...passedAll, passed: 1, failed: 1, allPassed: false },
    };
    view.rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    runtime.view = { ...INITIAL_VIEW, status: "ready", ended: "run" };
    view.rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(root()?.getAttribute("data-output")).toBe("passed");
  });

  it("[FR-WSP-24] stays expanded, not passed, after a check that failed", async () => {
    const view = show();
    await userEvent.click(button(words.check));
    runtime.view = {
      ...runtime.view,
      summary: { ...passedAll, passed: 1, failed: 1, allPassed: false },
      ended: "check",
    };
    view.rerender(<Workspace lesson={lesson} instructions={null} nonce="nonce" />);
    expect(root()?.getAttribute("data-output")).toBe("expanded");
  });

  it("[FR-WSP-24] is passed in the admin's preview too", async () => {
    const preview = { backHref: "/admin/lessons/x", backLabel: "Back" };
    const view = render(
      <Workspace lesson={lesson} instructions={null} nonce="nonce" preview={preview} />,
    );
    await userEvent.click(button(words.check));
    runtime.view = { ...runtime.view, summary: passedAll, ended: "check" };
    view.rerender(
      <Workspace lesson={lesson} instructions={null} nonce="nonce" preview={preview} />,
    );
    expect(root()?.getAttribute("data-output")).toBe("passed");
  });

  it("does not collapse below 768 px, where the Output view is a whole view", () => {
    narrow = true;
    show();
    expect(root()?.hasAttribute("data-output")).toBe(false);
  });

  it("shows the console's one line with no box, 14 px in --text-faint", () => {
    show();
    const empty = screen.getByText(words.consoleEmpty);
    expect(empty.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["text-sm", "text-text-faint"]),
    );
    const box = screen.getByRole("region", { name: words.consoleLabel });
    expect(box.className).not.toMatch(/\bborder\b|bg-surface|rounded/);
  });
});
