// @vitest-environment jsdom
import { act, cleanup, fireEvent, render as renderBare, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { createTranslator } from "next-intl";
import type { ReactElement } from "react";
import { catalogs, MessagesProvider } from "@/messages/testing";
import type { RunId } from "@/runtime/protocol";
import type { WorkspaceEvent, WorkspaceState } from "@/runtime/workspace-chart";
import { INITIAL_VIEW, type RuntimeView } from "../client/runtime-view";
import { runAnnouncement } from "../client/workspace-view";
import { HOME_PROGRAM } from "./home-program";

// The home page's live editor (FR-LND-01), with the runtime and the editor
// replaced: the program is on screen before the editor's code arrives,
// Python is not started until the typed program runs on its own or the
// visitor runs or edits, and a Run pressed before then is kept until Python
// is starting. e2e/home-editor-journey.spec.ts
// runs the real program in the real worker.

const runtime = vi.hoisted(() => ({
  view: undefined as unknown as RuntimeView,
  chart: undefined as unknown as WorkspaceState,
  dispatch: vi.fn<(event: WorkspaceEvent) => void>(),
  /** Every `enabled` the hook was called with, in order. */
  enabled: [] as boolean[],
  source: undefined as string | undefined,
  supported: true,
}));

vi.mock("../client/use-runtime", () => ({
  useRuntime: (
    program: (interactive: boolean) => { source: string },
    options: { enabled: boolean },
  ) => {
    runtime.enabled.push(options.enabled);
    runtime.source = program(false).source;
    return {
      view: runtime.view,
      chart: runtime.chart,
      dispatch: runtime.dispatch,
      sendInput: () => ({ ok: true }),
      endInput: () => undefined,
      lastCheckedSource: () => undefined,
    };
  },
}));
vi.mock("../client/browser-support", () => ({ supportsPython: () => runtime.supported }));
vi.mock("./code-editor", () => ({
  CodeEditor: ({
    value,
    onChange,
    labelledBy,
  }: {
    value: string;
    onChange: (next: string) => void;
    labelledBy: string;
  }) => (
    <textarea
      data-editor
      aria-labelledby={labelledBy}
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  ),
}));

const { HomeEditor, resetHeroTyping } = await import("./home-editor");

const words = catalogs.en.workspace;
const homeWords = catalogs.en.catalog.homeEditor;
const t = createTranslator({ locale: "en", messages: catalogs.en, namespace: "workspace" });

/** Renders under the English catalog, as the app does. */
const render = (ui: ReactElement) => renderBare(ui, { wrapper: MessagesProvider });

const idle: WorkspaceState = { runtime: { name: "idle" }, lesson: "untouched" };
const loading: WorkspaceState = {
  runtime: { name: "loading", pending: null },
  lesson: "untouched",
};

beforeEach(() => {
  runtime.view = INITIAL_VIEW;
  runtime.chart = idle;
  runtime.dispatch.mockClear();
  runtime.enabled = [];
  runtime.source = undefined;
  runtime.supported = true;
});

afterEach(cleanup);

const runButton = () => screen.getByRole("button", { name: new RegExp(`^${words.run}`) });

describe("the home page's live editor", () => {
  it("[FR-LND-01] shows the program in the editor's box at once, and the real editor once the page has loaded", async () => {
    render(<HomeEditor nonce="nonce" />);
    expect(screen.getByRole("heading", { level: 2, name: homeWords.heading })).toBeTruthy();
    // jsdom's document has finished loading, so the editor is asked for at once.
    const editor = await screen.findByRole("textbox", { name: homeWords.heading });
    expect((editor as HTMLTextAreaElement).value).toBe(HOME_PROGRAM);
    expect(runtime.source).toBe(HOME_PROGRAM);
  });

  it("[FR-LND-01] [NFR-PERF-01] does not start Python when the page opens", () => {
    render(<HomeEditor nonce="nonce" />);
    expect(runtime.enabled.every((enabled) => !enabled)).toBe(true);
    expect(runtime.dispatch).not.toHaveBeenCalled();
    expect(screen.queryByText(words.starting)).toBeNull();
  });

  it("[FR-LND-01] [FR-WSP-17] Run starts Python and runs once it is starting", async () => {
    const { rerender } = render(<HomeEditor nonce="nonce" />);
    await userEvent.click(runButton());
    expect(runtime.enabled.at(-1)).toBe(true);
    expect(runButton().textContent).toContain(words.runPending);
    expect(runtime.dispatch).not.toHaveBeenCalledWith({ type: "RUN" });

    // useRuntime has made the controller and sent LESSON_OPENED.
    runtime.chart = loading;
    rerender(<HomeEditor nonce="nonce" />);
    expect(runtime.dispatch).toHaveBeenCalledWith({ type: "RUN" });
    expect(runtime.dispatch.mock.calls.filter(([event]) => event.type === "RUN")).toHaveLength(1);
  });

  it("[FR-LND-01] an edit starts Python and runs the edited program", async () => {
    render(<HomeEditor nonce="nonce" />);
    const editor = await screen.findByRole("textbox", { name: homeWords.heading });
    fireEvent.change(editor, { target: { value: 'print("mine")\n' } });
    expect(runtime.enabled.at(-1)).toBe(true);
    expect(runtime.dispatch).toHaveBeenCalledWith({ type: "CODE_EDITED" });
    expect(runtime.source).toBe('print("mine")\n');
  });

  it("[FR-LND-01] runs at once when Python is ready", async () => {
    runtime.chart = { runtime: { name: "ready" }, lesson: "untouched" };
    render(<HomeEditor nonce="nonce" />);
    await userEvent.click(runButton());
    expect(runtime.dispatch).toHaveBeenCalledWith({ type: "RUN" });
  });

  it("[FR-LND-01] [NFR-A11Y-04] says once how the run ended", () => {
    runtime.chart = { runtime: { name: "ready" }, lesson: "untouched" };
    runtime.view = {
      ...INITIAL_VIEW,
      status: "ready",
      output: [{ stream: "stdout", text: "Hello, Sara!\n" }],
      result: { runId: "run-1" as RunId, outcome: { kind: "ok" }, truncated: false, durationMs: 3 },
      ended: "run",
    } as RuntimeView;
    render(<HomeEditor nonce="nonce" />);
    const said = runAnnouncement(t, runtime.view.result!, 1);
    expect(screen.getAllByRole("status").map((region) => region.textContent)).toContain(said);
    expect(screen.getByText("Hello, Sara!")).toBeTruthy();
  });

  it("[FR-LND-01] [FR-SYS-02] says the browser cannot run Python, with no Run that does nothing", async () => {
    runtime.supported = false;
    // The support check runs once per page load, so this test loads the module afresh.
    vi.resetModules();
    const { HomeEditor: FreshEditor } = await import("./home-editor");
    render(<FreshEditor nonce="nonce" />);
    expect(screen.getByText(words.unsupportedTitle)).toBeTruthy();
    // No program is shown, so no heading names one.
    expect(screen.queryByRole("heading", { name: homeWords.heading })).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(`^${words.run}`) })).toBeNull();
  });

  it("[FR-LND-01] keeps the box one height before and after the editor loads (NFR-PERF-01)", async () => {
    const { container } = render(<HomeEditor nonce="nonce" />);
    await act(async () => {
      await screen.findByRole("textbox", { name: homeWords.heading });
    });
    const box = container.querySelector("[data-home-editor] > div:nth-child(2)");
    expect(box?.className).toContain("h-(--home-editor-size)");
  });
});

describe("the home page's live editor when the editor's code cannot be fetched", () => {
  it("[FR-LND-01] keeps the program and Run, says the editor did not load, and leaves the page", async () => {
    vi.resetModules();
    vi.doMock("./code-editor", () => {
      throw new Error("chunk failed");
    });
    const { HomeEditor: FreshEditor } = await import("./home-editor");
    // React reports the caught error on the console; the test reads the page.
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    onTestFinished(() => {
      quiet.mockRestore();
      vi.doUnmock("./code-editor");
    });
    render(<FreshEditor nonce="nonce" />);
    expect(await screen.findByText(homeWords.editorFailed)).toBeTruthy();
    // The words above the program no longer offer a change it cannot take.
    expect(screen.getByRole("heading", { level: 2, name: homeWords.headingRunOnly })).toBeTruthy();
    expect(screen.getByText(homeWords.introRunOnly)).toBeTruthy();
    expect(screen.queryByText(homeWords.intro)).toBeNull();
    expect(
      screen.getByText(
        (_, element) => element?.tagName === "PRE" && element.textContent === HOME_PROGRAM,
      ),
    ).toBeTruthy();
    expect(runButton()).toBeTruthy();
    await userEvent.click(runButton());
    expect(runtime.enabled.at(-1)).toBe(true);
  });
});

describe("the home page's hero typing (docs/spec/10-redesign-plan.md section 2)", () => {
  // The browser's view and motion preference, replaced: the test says when
  // the editor comes into view and whether motion is reduced.
  let seen: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
  let reduce = false;

  beforeEach(() => {
    seen = undefined;
    reduce = false;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          seen = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" && reduce,
    }));
    resetHeroTyping();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const editorValue = () =>
    (screen.getByRole("textbox", { name: homeWords.heading }) as HTMLTextAreaElement).value;

  const comeIntoView = () => {
    act(() => {
      seen?.([{ isIntersecting: true }]);
    });
  };

  it("[FR-LND-01] types the program once in view, then runs it for real", async () => {
    render(<HomeEditor nonce="nonce" />);
    await screen.findByRole("textbox", { name: homeWords.heading });
    expect(editorValue()).toBe("");
    vi.useFakeTimers();
    comeIntoView();
    act(() => {
      vi.advanceTimersByTime(45 * 5);
    });
    expect(editorValue()).toBe(HOME_PROGRAM.slice(0, 5));
    // Typing is not an edit: Python is not started by it.
    expect(runtime.enabled.every((enabled) => !enabled)).toBe(true);
    act(() => {
      vi.advanceTimersByTime(45 * HOME_PROGRAM.length);
    });
    expect(editorValue()).toBe(HOME_PROGRAM);
    // The Run is kept until Python is starting (FR-WSP-17).
    expect(runtime.enabled.at(-1)).toBe(true);
    expect(runButton().textContent).toContain(words.runPending);
  });

  it("[FR-LND-01] any focus in the editor stops the typing and leaves the whole program editable, not run", async () => {
    render(<HomeEditor nonce="nonce" />);
    const editor = await screen.findByRole("textbox", { name: homeWords.heading });
    vi.useFakeTimers();
    comeIntoView();
    act(() => {
      vi.advanceTimersByTime(45 * 3);
    });
    fireEvent.focus(editor);
    expect(editorValue()).toBe(HOME_PROGRAM);
    act(() => {
      vi.advanceTimersByTime(45 * HOME_PROGRAM.length * 2);
    });
    expect(runtime.enabled.every((enabled) => !enabled)).toBe(true);
    fireEvent.change(editor, { target: { value: 'print("mine")' } });
    expect(runtime.source).toBe('print("mine")');
  });

  it("[FR-LND-01] a click in the editor stops the typing too", async () => {
    render(<HomeEditor nonce="nonce" />);
    const editor = await screen.findByRole("textbox", { name: homeWords.heading });
    comeIntoView();
    fireEvent.pointerDown(editor);
    expect(editorValue()).toBe(HOME_PROGRAM);
  });

  it("[FR-LND-01] a key in the editor stops the typing too", async () => {
    render(<HomeEditor nonce="nonce" />);
    const editor = await screen.findByRole("textbox", { name: homeWords.heading });
    comeIntoView();
    fireEvent.keyDown(editor, { key: "a" });
    expect(editorValue()).toBe(HOME_PROGRAM);
  });

  it("[FR-LND-01] [FR-WSP-17] Run during the typing ends it with the whole program, so it is not run a second time", async () => {
    const { container } = render(<HomeEditor nonce="nonce" />);
    await screen.findByRole("textbox", { name: homeWords.heading });
    vi.useFakeTimers();
    comeIntoView();
    act(() => {
      vi.advanceTimersByTime(45 * 3);
    });
    fireEvent.click(runButton());
    expect(editorValue()).toBe(HOME_PROGRAM);
    expect(container.querySelector("[data-typing]")).toBeNull();
    // No tick is left to finish the typing and run it again.
    expect(vi.getTimerCount()).toBe(0);
  });

  it("[FR-LND-01] leaves no timer behind when the page goes before the typing ends", async () => {
    const { unmount } = render(<HomeEditor nonce="nonce" />);
    await screen.findByRole("textbox", { name: homeWords.heading });
    vi.useFakeTimers();
    comeIntoView();
    act(() => {
      vi.advanceTimersByTime(45 * 3);
    });
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("[FR-LND-01] [FR-SYS-02] watches nothing and types nothing in a browser that cannot run Python", async () => {
    runtime.supported = false;
    // The support check runs once per page load, so this test loads the module afresh.
    vi.resetModules();
    const fresh = await import("./home-editor");
    fresh.resetHeroTyping();
    render(<fresh.HomeEditor nonce="nonce" />);
    expect(screen.getByText(words.unsupportedTitle)).toBeTruthy();
    expect(seen).toBeUndefined();
    expect(runtime.enabled.every((enabled) => !enabled)).toBe(true);
  });

  it("[FR-LND-01] [NFR-A11Y-08] under reduced motion the program appears at once, with no caret blinking", async () => {
    reduce = true;
    const { container } = render(<HomeEditor nonce="nonce" />);
    await screen.findByRole("textbox", { name: homeWords.heading });
    comeIntoView();
    expect(editorValue()).toBe(HOME_PROGRAM);
    expect(container.querySelector("[data-typing]")).toBeNull();
    expect(runtime.enabled.at(-1)).toBe(true);
  });

  it("[FR-LND-01] plays once per page load: a second visit shows the whole program", async () => {
    reduce = true;
    render(<HomeEditor nonce="nonce" />);
    await screen.findByRole("textbox", { name: homeWords.heading });
    comeIntoView();
    cleanup();
    runtime.enabled = [];
    seen = undefined;
    render(<HomeEditor nonce="nonce" />);
    await screen.findByRole("textbox", { name: homeWords.heading });
    expect(editorValue()).toBe(HOME_PROGRAM);
    expect(seen).toBeUndefined();
    expect(runtime.enabled.every((enabled) => !enabled)).toBe(true);
  });

  it("[FR-LND-01] shows the caret while the typing is still to come", async () => {
    const { container } = render(<HomeEditor nonce="nonce" />);
    await screen.findByRole("textbox", { name: homeWords.heading });
    expect(container.querySelector("[data-typing]")).not.toBeNull();
  });
});
