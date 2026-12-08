"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { LessonId } from "@/domain/ids";
import { afterPass } from "@/domain/workspace/after-pass";
import type { Neighbours } from "@/domain/workspace/neighbours";
import { ariaKeyShortcuts, workspaceShortcut } from "@/domain/workspace/shortcuts";
import {
  deviceProgress,
  type Durability,
  syncStatus,
  useDeviceCompletions,
  useGuestInvitation,
} from "@/features/progress";
import type { CheckSummary } from "@/grader/grade";
import type { TestCase } from "@/grader/test-case";
import { SOURCE_LIMIT, STDIN_LINE_LENGTH_LIMIT, STDIN_LINE_LIMIT } from "@/runtime/protocol";
import { localizedPath } from "@/messages/routing";
import { canStart, canStop, isRemembered } from "@/runtime/workspace-chart";
import { Button, ExternalLink, Link, type Locale, Notice, Play, Tabs, Tooltip } from "@/ui";
import { cx } from "@/ui/class-names";
import { Checkmark, StopFilledAlt } from "@/ui/icons";
import { supportsPython } from "../client/browser-support";
import { keyboardInset, narrowScreen, PHONE_VIEWS, type PhoneView } from "../client/phone-layout";
import { createCodeStore, type CodeStore, savedCodeKey } from "../client/saved-code";
import { type Program, useRuntime } from "../client/use-runtime";
import { runAnnouncement, type TooLarge, tooLarge, transcript } from "../client/workspace-view";
import { useStopFace } from "../client/stop-face";
import { coursePath, learnPath } from "../paths";
import { CodeEditor } from "./code-editor";
import { ConsolePanel } from "./console-panel";
import { Hints } from "./hints";
import { inputLines } from "./input-lines";
import { LessonNav, NeighbourLabel } from "./lesson-nav";
import { PythonStatus } from "./python-status";
import { ResetCode } from "./reset-code";
import { SymbolRow, type SymbolInsert } from "./symbol-row";
import { TestsPanel } from "./tests-panel";

export type WorkspaceLesson = {
  /** The lesson's ID, which its completion is kept under (FR-PRG-07). */
  id: LessonId;
  /** What a first pass earns (FR-WSP-06). */
  xp: number;
  course: { slug: string; title: string };
  slug: string;
  title: string;
  starterCode: string;
  hints: readonly string[];
  tests: readonly TestCase[];
  /**
   * The language of each hint, by place, and of each test case's name and
   * hint, by ID, where it may differ from the page's: an Arabic lesson shows
   * the English text where no Arabic was written (NFR-I18N-04). Absent, every
   * text is in the page's language, as in the admin's preview.
   */
  languages?: TextLanguages;
  neighbours: Neighbours;
  /**
   * Every published lesson of the course, in order, which decides what
   * follows a pass (docs/spec/14-launch-gaps-plan.md section 2.2). Required
   * for a learner (`WorkspaceProps`); the admin's preview has none, as it
   * shows no action after a pass.
   */
  courseLessons?: readonly CourseLesson[];
};

export type CourseLesson = { id: string; slug: string };

/** The lesson a learner's workspace shows: with the course's lessons. */
export type LearnerLesson = WorkspaceLesson & { courseLessons: readonly CourseLesson[] };

/** A learner's workspace needs the course's lessons; the admin's preview does not. */
type WorkspaceProps = {
  /** The rendered instructions, from the server. */
  instructions: ReactNode;
  nonce: string;
  /**
   * The community's address, where the owner has set one: offered under the
   * action once the course is complete (docs/spec/14-launch-gaps-plan.md
   * section 3.4). Absent, nothing is shown in its place.
   */
  community?: string | undefined;
} & (
  | { lesson: LearnerLesson; preview?: undefined }
  | {
      lesson: WorkspaceLesson;
      /** Set only by the admin's preview, which records nothing. */
      preview: WorkspacePreview;
    }
);

/** The language of each hint and test case text, where it may differ from the page's. */
export type TextLanguages = {
  hints: readonly Locale[];
  tests: Readonly<Record<string, { name: Locale; hint: Locale }>>;
};

/**
 * The admin's preview of a lesson (docs/spec/03-experience.md section 7.7;
 * FR-ADM-08): the same workspace, which keeps nothing on the device and
 * records no completion, with a banner that says so.
 */
export type WorkspacePreview = {
  /** Where the back link goes: the lesson's editor. */
  backHref: string;
  backLabel: string;
};

/** How long typing pauses before the code is saved on the device. */
const SAVE_DELAY_MS = 400;

type OutputTab = "console" | "tests";

export { inputLines } from "./input-lines";

/** Neither value below changes while the page is open. */
const subscribeToNothing = () => () => undefined;
let support: boolean | undefined;
// Worked out once: the check builds a worker, so it does not run on every render.
const isSupported = () => (support ??= supportsPython(window));
const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// The screen's width and the on-screen keyboard change while the page is open.
const subscribeToNarrow = (onChange: () => void) => narrowScreen(window).subscribe(onChange);
const isNarrow = () => narrowScreen(window).snapshot();

const isPhoneView = (key: unknown): key is PhoneView =>
  PHONE_VIEWS.some((phoneView) => phoneView === key);

/**
 * The lesson workspace. At 768 px and wider (docs/spec/03-experience.md
 * section 6.1; FR-WSP-01): the instructions, ending with previous and next,
 * beside the work, the editor above the actions and the output; the page does
 * not scroll, each pane does. Below 768 px (section 6.8; FR-WSP-13): a tab
 * list shows one of three views, Lesson, Code and Output, and Run or Stop and
 * Check sit in a bar fixed above the on-screen keyboard. The server renders the
 * wide layout, whose regions follow one another below 768 px, until the
 * browser knows the screen's width.
 */
export function Workspace(props: WorkspaceProps) {
  const { lesson, instructions, nonce, preview, community } = props;
  const courseLessons = props.preview === undefined ? props.lesson.courseLessons : [];
  const t = useTranslations("workspace");
  const tCommon = useTranslations("catalog.common");
  const tShell = useTranslations("shell");
  const locale = useLocale();
  const previewing = preview !== undefined;
  const root = useRef<HTMLDivElement>(null);
  const editorLabel = useId();
  const key = savedCodeKey(lesson.course.slug, lesson.slug);

  // The browser and the system's keys are known only in the browser; the
  // server renders as if neither were known yet.
  const supported = useSyncExternalStore(subscribeToNothing, isSupported, () => undefined);
  const apple = useSyncExternalStore(subscribeToNothing, isApple, () => false);
  // Undefined on the server and in the first render: the width is not known.
  const narrow = useSyncExternalStore<boolean | undefined>(
    subscribeToNarrow,
    isNarrow,
    () => undefined,
  );
  const [phoneView, setPhoneView] = useState<PhoneView>("lesson");
  const shownView = useRef(phoneView);
  const actionBar = useRef<HTMLDivElement>(null);
  // Whether the learner's last answer came from the console's input line,
  // held here so it outlives the console when the layout changes at 768 px.
  const answered = useRef(false);
  const wasAnswered = useCallback(() => answered.current, []);
  const setAnswered = useCallback((sent: boolean) => {
    answered.current = sent;
  }, []);
  const [code, setCode] = useState(lesson.starterCode);
  const [restored, setRestored] = useState(false);
  // How many hints are open; kept here, as the layout is rebuilt at 768 px.
  const [hintsShown, setHintsShown] = useState(0);
  const [beforeReset, setBeforeReset] = useState<string | undefined>(undefined);
  const [batchInput, setBatchInput] = useState("");
  const [tab, setTab] = useState<OutputTab>("console");
  // From 768 px the output area is collapsed until something is shown in it,
  // then stays at its full height until the page is left
  // (docs/spec/13-lesson-declutter-plan.md section 2.5).
  const [outputOpened, setOutputOpened] = useState(false);
  // After a check that passed every test the output takes half the work
  // column, for the rest of the visit (docs/spec/14-launch-gaps-plan.md
  // section 2.1).
  const [outputPassed, setOutputPassed] = useState(false);
  const [refusal, setRefusal] = useState<TooLarge | undefined>(undefined);
  const [goToLine, setGoToLine] = useState<{ line: number; request: number } | undefined>();
  const [insertion, setInsertion] = useState<
    { text: string | { indent: true }; request: number } | undefined
  >();
  const insertSymbol = (symbol: SymbolInsert) => {
    setInsertion((previous) => ({
      text: symbol === "indent" ? { indent: true } : symbol,
      request: (previous?.request ?? 0) + 1,
    }));
  };

  const store = useRef<CodeStore | undefined>(undefined);
  const edited = useRef(false);
  const pendingSave = useRef<number | undefined>(undefined);
  const latestCode = useRef(code);
  const [completion, setCompletion] = useState<{ summary: CheckSummary; first: boolean }>();
  const [durability, setDurability] = useState<Durability>("device");
  const recorded = useRef<CheckSummary | undefined>(undefined);
  const unsynced = useSyncExternalStore(syncStatus.subscribe, syncStatus.unsynced, () => false);
  // The lessons completed, on the device and in the account alike, as the
  // lesson bar's fraction counts them (section 2.2).
  const completedIds = useDeviceCompletions(deviceProgress, !previewing);

  // The saved code is on the device, so it is read only here. A preview keeps
  // code in memory only, so it never reads or replaces a learner's saved code.
  useEffect(() => {
    const codeStore = createCodeStore(
      previewing || typeof indexedDB === "undefined" ? undefined : indexedDB,
    );
    store.current = codeStore;
    let active = true;
    void codeStore.load(key).then((saved) => {
      // Typing that began before the saved code arrived wins.
      if (!active || saved === undefined || edited.current) return;
      latestCode.current = saved;
      setCode(saved);
      setRestored(saved !== lesson.starterCode);
    });
    return () => {
      active = false;
    };
  }, [key, lesson.starterCode, previewing]);

  const saveNow = useCallback(() => {
    if (pendingSave.current !== undefined) window.clearTimeout(pendingSave.current);
    pendingSave.current = undefined;
    void store.current?.save(key, latestCode.current);
  }, [key]);

  // What is typed is saved when typing pauses, and at once when the page is hidden.
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "hidden" && pendingSave.current !== undefined) saveNow();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      if (pendingSave.current !== undefined) saveNow();
    };
  }, [saveNow]);

  const program = useCallback(
    (interactive: boolean): Program => ({
      source: code,
      stdin: interactive ? undefined : inputLines(batchInput),
      tests: lesson.tests,
    }),
    [code, batchInput, lesson.tests],
  );
  const { view, chart, dispatch, sendInput, endInput, lastCheckedSource } = useRuntime(program, {
    enabled: supported === true,
  });

  const replaceCode = (next: string) => {
    setRefusal(undefined);
    latestCode.current = next;
    setCode(next);
    if (pendingSave.current !== undefined) window.clearTimeout(pendingSave.current);
    pendingSave.current = window.setTimeout(saveNow, SAVE_DELAY_MS);
    dispatch({ type: "CODE_EDITED" });
  };

  const edit = (next: string) => {
    if (next === latestCode.current) return;
    edited.current = true;
    setRestored(false);
    setBeforeReset(undefined);
    replaceCode(next);
  };

  // Whether the device keeps what is saved, known only in the browser (FR-PRG-01).
  // A preview asks nothing of the device: its banner says nothing is kept.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    if (!previewing) {
      void deviceProgress()
        .durability()
        .then((known) => {
          if (mounted.current) setDurability(known);
        });
    }
    return () => {
      mounted.current = false;
    };
  }, [previewing]);

  // A check that passed every test is kept on the device at once, once per
  // summary (NFR-REL-01). The store says whether it is the lesson's first
  // pass, which alone earns its XP (FR-WSP-06).
  useEffect(() => {
    const summary = view.summary;
    // A preview records nothing (FR-ADM-08); its line says so.
    if (previewing || view.ended !== "check" || summary?.allPassed !== true) return;
    if (recorded.current === summary) return;
    recorded.current = summary;
    const progress = deviceProgress();
    void progress
      .record({ lessonId: lesson.id, completedAt: Date.now(), code: lastCheckedSource() ?? "" })
      .then(async (first) => {
        // A later answer is harmless: the line shows only beside its own summary.
        if (mounted.current) setCompletion({ summary, first });
        const known = await progress.durability();
        if (mounted.current) setDurability(known);
      });
  }, [view.ended, view.summary, lesson.id, lastCheckedSource, previewing]);

  // A guest is invited to save progress below a lesson's first completion,
  // when the device keeps it (FR-AUTH-07): in memory the warning above the
  // editor already says what is lost, and "saved on this device" would be false.
  const guestInvitation = useGuestInvitation();
  const invitation =
    completion !== undefined &&
    completion.summary === view.summary &&
    completion.first &&
    durability === "device" &&
    !previewing
      ? guestInvitation
      : null;

  // What follows this pass (docs/spec/14-launch-gaps-plan.md section 2.2),
  // once the pass is kept and the device has said what else is completed.
  // The lesson just passed is counted whether or not the list has it yet.
  const passKept = previewing
    ? view.ended === "check" && view.summary?.allPassed === true
    : completion !== undefined && completion.summary === view.summary;
  const ending =
    !passKept || (!previewing && completedIds === undefined)
      ? undefined
      : afterPass({
          lessons: courseLessons,
          completedIds: completedIds ?? new Set(),
          passedId: lesson.id,
          next: lesson.neighbours.next,
          preview: previewing,
        });

  const completionText =
    ending === undefined
      ? undefined
      : previewing
        ? t("previewComplete")
        : completion?.first === true
          ? t("completeFirst", { xp: lesson.xp })
          : t("completeAgain");

  const endingText =
    ending?.kind === "lessonsLeft"
      ? t("lessonsLeft", { count: ending.left })
      : ending?.kind === "courseComplete"
        ? t("courseComplete", { total: ending.total, course: lesson.course.title })
        : undefined;

  // After a pass the screen's one main action, in the completion block
  // (docs/spec/13-lesson-declutter-plan.md section 1.5): the next lesson;
  // after the last lesson in order, the first one not completed; once every
  // lesson is completed, the course page. A preview has none.
  const passAction = (() => {
    switch (ending?.kind) {
      case undefined:
      case "preview":
        return null;
      case "next":
        return (
          <Link
            href={localizedPath(locale, learnPath(lesson.course.slug, ending.lesson.slug))}
            variant="action"
          >
            <NeighbourLabel direction={t("next")} lesson={ending.lesson} />
          </Link>
        );
      case "lessonsLeft":
        return (
          <Link
            href={localizedPath(locale, learnPath(lesson.course.slug, ending.target.slug))}
            variant="action"
          >
            {tCommon("action.continue")}
          </Link>
        );
      case "courseComplete":
        return (
          <Link href={localizedPath(locale, coursePath(lesson.course.slug))} variant="action">
            {t("backToCourse")}
          </Link>
        );
      default: {
        const never: never = ending;
        return never;
      }
    }
  })();

  // Under the action once the course is complete, when the community's
  // address is set (docs/spec/14-launch-gaps-plan.md section 3.4): a label,
  // then the link out underlined in the muted color, as the lesson's other
  // ways on that are not its next step.
  const communityLine =
    ending?.kind === "courseComplete" && community !== undefined ? (
      <div className="flex flex-wrap items-center gap-x-3">
        <p className="text-sm text-text-dim">{t("courseCompleteCommunity")}</p>
        <ExternalLink
          href={community}
          variant="muted"
          name={tShell("newTab", { label: tShell("footer.community") })}
        >
          {tShell("footer.community")}
        </ExternalLink>
      </div>
    ) : null;

  const runtime = chart.runtime;
  const pending = "pending" in runtime ? runtime.pending : null;
  const canPress = (type: "RUN" | "CHECK") => canStart(chart) || isRemembered(runtime.name, type);
  // Only a draft in the admin's preview can have no test case: the worker
  // refuses a check of none, so Check is off and the tests panel says why.
  const noTests = lesson.tests.length === 0;
  const press = (action: "run" | "check") => {
    const type = action === "run" ? "RUN" : "CHECK";
    if (!canPress(type) || (action === "check" && noTests)) return;
    // The worker would refuse it and nothing would happen, so say why instead.
    // Check sends no typed-in input.
    const over = tooLarge(
      code,
      action === "run" && !view.interactiveInput ? inputLines(batchInput) : undefined,
    );
    setRefusal(over);
    // The line about the code from the last visit goes at the first Run or
    // Check (docs/spec/13-lesson-declutter-plan.md section 2.2).
    setRestored(false);
    // From 768 px the output area takes its full height from the first Run
    // or Check, and keeps it (section 2.5).
    setOutputOpened(true);
    // Below 768 px, Run and Check show the Output view: the console or the tests.
    setPhoneView("output");
    if (over !== undefined) return;
    setTab(action === "run" ? "console" : "tests");
    dispatch({ type });
  };

  // Said once when a run or a check ends, never chunk by chunk (NFR-A11Y-04).
  // A new run or check empties it first, so the same words are said again.
  const awaitingInput = runtime.name === "awaitingInput";
  const announcement =
    view.ended === "run" && view.result !== undefined
      ? runAnnouncement(t, view.result, transcript(view.output, false).lines)
      : view.ended === "check" && view.summary !== undefined
        ? t("summary", { passed: view.summary.passed, total: view.summary.total })
        : "";

  const moveTo = (line: number) => {
    setPhoneView("code");
    setGoToLine((previous) => ({ line, request: (previous?.request ?? 0) + 1 }));
  };

  // Something has been shown in the output: a run, a check, an error, or a
  // request for input. Kept as derived state, updated while rendering.
  const outputShown =
    tab === "tests" ||
    refusal !== undefined ||
    runtime.name === "running" ||
    runtime.name === "checking" ||
    awaitingInput ||
    view.output.length > 0 ||
    view.result !== undefined ||
    view.summary !== undefined;
  if (outputShown && !outputOpened) setOutputOpened(true);
  if (view.ended === "check" && view.summary?.allPassed === true && !outputPassed) {
    setOutputPassed(true);
  }

  // One button is Run or Stop (section 2.3): Stop once a run or a check has
  // gone on for a moment. It is one element, so focus stays on it.
  const stopFace = useStopFace(canStop(chart));

  const passed = chart.lesson === "passed";
  const strategy = view.interactiveInput ? "interactive" : "batch";
  const runLabel = pending === "run" ? t("runPending") : t("run");
  const checkLabel = pending === "check" ? t("checkPending") : t("check");

  // The three views exist only when the workspace can run Python.
  const phone = narrow === true && supported !== false;

  // Below 768 px the action bar sits on the on-screen keyboard, and the page
  // keeps room for the bar at its end. Both are CSS variables written as the
  // visual viewport and the bar change, with no render. The bar's size is
  // written on the body, which pads its end by it (base.css), so the room is
  // kept after the site's footer and the bar never covers the footer's links.
  useEffect(() => {
    const element = root.current;
    const bar = actionBar.current;
    if (!phone || element === null || bar === null) return;
    const viewport = window.visualViewport;
    const placeBar = () => {
      element.style.setProperty(
        "--keyboard-inset",
        `${keyboardInset(document.documentElement.clientHeight, viewport)}px`,
      );
    };
    placeBar();
    viewport?.addEventListener("resize", placeBar);
    viewport?.addEventListener("scroll", placeBar);
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => {
            document.body.style.setProperty(
              "--action-bar-size",
              `${Math.ceil(bar.getBoundingClientRect().height)}px`,
            );
          });
    observer?.observe(bar);
    return () => {
      viewport?.removeEventListener("resize", placeBar);
      viewport?.removeEventListener("scroll", placeBar);
      observer?.disconnect();
      element.style.removeProperty("--keyboard-inset");
      document.body.style.removeProperty("--action-bar-size");
    };
  }, [phone]);

  // When the view changes under the focus (Run from the editor's shortcut, Go
  // to line from the output), the focused element is now hidden and inert,
  // and the browser would drop focus to the page. The selected tab takes it,
  // so the learner keeps a place in the workspace and the shortcuts still work.
  useEffect(() => {
    if (shownView.current === phoneView) return;
    shownView.current = phoneView;
    if (!phone) return;
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active !== document.body &&
      active.closest("[inert]") === null
    )
      return;
    root.current
      ?.querySelector<HTMLElement>('[role="tablist"] [role="tab"][aria-selected="true"]')
      ?.focus();
  }, [phone, phoneView]);

  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    // React passes events up through portals, so a key pressed in the
    // reset dialog arrives here too; only keys pressed in the page count.
    if (!(event.target instanceof Node) || root.current?.contains(event.target) !== true) return;
    if (event.nativeEvent.isComposing) return;
    const keys = {
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      repeat: false,
      isComposing: false,
    };
    const action = workspaceShortcut(keys, apple);
    if (action === undefined) return;
    // Before the editor sees it: CodeMirror would add a line for Ctrl
    // Enter. A held key is kept from the editor too, but presses nothing.
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) press(action);
  };

  // The lesson's title and the way back are the header's compact bar on the
  // learner's page (docs/spec/03-experience.md section 4; src/app/@bar). The
  // admin's preview sits in the dashboard's frame, so it has its own row.
  const title = previewing ? (
    // The way back and the title share a row, as in the learner's bar, so the
    // editor keeps the height at 720 px (WP-9.1 design review, m1).
    <div className="flex flex-col gap-2 border-be border-border px-gutter py-3 md:col-span-2">
      <div className="flex flex-wrap items-center gap-x-5">
        <Link href={preview.backHref} variant="standalone">
          {preview.backLabel}
        </Link>
        <h1 className="text-lg font-semibold text-text">{lesson.title}</h1>
      </div>
      <Notice kind="information" kindLabel={t("previewKind")}>
        {t("previewBody")}
      </Notice>
    </div>
  ) : null;

  // A preview has no previous or next: the lesson may be the course's only
  // draft, and its neighbours' public addresses may not exist yet.
  const nav = previewing ? null : (
    <LessonNav course={lesson.course.slug} neighbours={lesson.neighbours} />
  );

  // The instructions column (docs/spec/13-lesson-declutter-plan.md section
  // 1): the lesson, its hints, then previous and next at the end, pushed to
  // the bottom of the pane when the lesson is short. From 1280 px the column
  // is centred in its pane. On a phone the way to the editor comes before
  // previous and next.
  const lessonColumn = (toCode?: ReactNode) => (
    <div className="flex w-full max-w-instructions flex-1 flex-col gap-lesson-group xl:mx-auto">
      <h2 id="workspace-instructions" className="sr-only">
        {t("instructions")}
      </h2>
      {instructions}
      <Hints
        hints={lesson.hints}
        languages={lesson.languages?.hints}
        shown={hintsShown}
        onShow={() => {
          setHintsShown((current) => Math.min(current + 1, lesson.hints.length));
        }}
      />
      {toCode}
      {nav}
    </div>
  );

  // The editor's bar (docs/spec/13-lesson-declutter-plan.md section 2.2):
  // one 48 px row with the label, the line about the code from the last
  // visit, and Reset as an icon at the end. The line is always present, so
  // its words are announced when they appear.
  const editorPart = (
    <>
      <div className="flex min-h-7 flex-wrap items-center gap-x-3">
        <h2 id={editorLabel} className="text-xs font-medium text-text-dim">
          {t("work")}
        </h2>
        {/* It takes the room left and wraps inside it, so Reset stays at the
            end of the row at 320 px. */}
        <p role="status" className="min-w-0 flex-1 text-xs text-text-faint">
          {restored ? t("restored") : ""}
        </p>
        <div className="ms-auto">
          <ResetCode
            disabled={code === lesson.starterCode}
            onReset={() => {
              setBeforeReset(latestCode.current);
              setRestored(false);
              replaceCode(lesson.starterCode);
            }}
          />
        </div>
      </div>
      {durability === "memory" && (
        <Notice kind="warning" kindLabel={t("warningKind")}>
          <strong className="font-semibold">{t("memoryTitle")}</strong> {t("memoryBody")}
        </Notice>
      )}
      {unsynced && (
        <Notice kind="warning" kindLabel={t("warningKind")} announce="polite">
          <strong className="font-semibold">{t("unsyncedTitle")}</strong> {t("unsyncedBody")}
        </Notice>
      )}
      {/* Always present, so the words are announced when they appear. */}
      <div role="status" className={beforeReset === undefined ? "sr-only" : "text-base text-text"}>
        {beforeReset === undefined ? "" : t("resetDone")}
      </div>
      {beforeReset !== undefined && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            onPress={() => {
              const previous = beforeReset;
              setBeforeReset(undefined);
              replaceCode(previous);
            }}
          >
            {t("undo")}
          </Button>
        </div>
      )}
      <div className="grid min-h-(--workspace-editor-min) flex-1 md:min-h-0">
        <CodeEditor
          labelledBy={editorLabel}
          value={code}
          onChange={edit}
          nonce={nonce}
          fill
          bare
          goToLine={goToLine}
          insert={insertion}
        />
      </div>
    </>
  );

  // Run or Stop, then Check (docs/spec/13-lesson-declutter-plan.md section
  // 2.3). Run is the only bordered button. The shortcuts are in each
  // button's tooltip and `aria-keyshortcuts`, not printed on it (section
  // 2.4). Below 768 px the bar has no icons, so it fits one row at 320 px. In
  // the Code view the symbol row ends the bar, so it sits right on the
  // keyboard (FR-WSP-21).
  const shortcut = (shift: "yes" | "no") => (
    <span dir="ltr">{t("shortcut", { keys: apple ? "apple" : "other", shift })}</span>
  );
  const actions = (
    <div
      ref={actionBar}
      className={cx(
        "flex flex-wrap items-center gap-3 px-gutter",
        phone
          ? "fixed inset-x-0 inset-be-(--keyboard-inset) z-10 border-bs border-border bg-bg py-3"
          : cx(
              "py-3 md:border-bs md:border-border md:bg-bg-deep",
              narrow === undefined && "max-md:hidden",
            ),
      )}
    >
      <Tooltip content={shortcut("no")} isDisabled={stopFace}>
        <Button
          variant="secondary"
          {...(!phone && {
            icon: stopFace ? <StopFilledAlt size={16} /> : <Play size={16} />,
          })}
          isPending={!stopFace && !canPress("RUN")}
          {...(!stopFace && { keyShortcuts: ariaKeyShortcuts("run", apple) })}
          onPress={() => {
            if (stopFace) dispatch({ type: "STOP" });
            else press("run");
          }}
        >
          {stopFace ? t("stop") : runLabel}
        </Button>
      </Tooltip>
      <Tooltip content={shortcut("yes")}>
        <Button
          variant={passed ? "secondary" : "primary"}
          {...(!phone && { icon: <Checkmark size={16} /> })}
          isPending={!canPress("CHECK")}
          isDisabled={noTests}
          keyShortcuts={ariaKeyShortcuts("check", apple)}
          onPress={() => {
            press("check");
          }}
        >
          {checkLabel}
        </Button>
      </Tooltip>
      <PythonStatus
        runtime={runtime}
        progress={view.progress}
        onRetry={() => {
          dispatch({ type: "RETRY" });
        }}
      />
      {phone && phoneView === "code" && <SymbolRow onInsert={insertSymbol} />}
    </div>
  );

  const outputPart = (
    <>
      {refusal !== undefined && (
        <Notice kind="error" kindLabel={t("errorKind")} announce="assertive">
          {t(`tooLarge.${refusal}`, {
            limit:
              refusal === "source"
                ? SOURCE_LIMIT
                : refusal === "input_lines"
                  ? STDIN_LINE_LIMIT
                  : STDIN_LINE_LENGTH_LIMIT,
          })}
        </Notice>
      )}
      <h2 className="sr-only">{t("output")}</h2>
      <Tabs
        label={t("output")}
        selectedKey={tab}
        onSelectionChange={(selected) => {
          setTab(selected === "tests" ? "tests" : "console");
        }}
        fill
        items={[
          {
            id: "console",
            title: t("console"),
            content: (
              <ConsolePanel
                view={view}
                awaitingInput={awaitingInput}
                batchInput={batchInput}
                onBatchInput={(value) => {
                  setRefusal(undefined);
                  setBatchInput(value);
                }}
                sendInput={sendInput}
                endInput={endInput}
                onGoToLine={moveTo}
                workspaceRef={root}
                answered={wasAnswered}
                setAnswered={setAnswered}
              />
            ),
          },
          {
            id: "tests",
            title: t("tests"),
            content: (
              <TestsPanel
                tests={lesson.tests}
                languages={lesson.languages?.tests}
                results={view.tests}
                summary={view.summary}
                completion={completionText}
                ending={endingText}
                action={passAction}
                community={communityLine}
                invitation={invitation}
                checking={runtime.name === "checking"}
                checkEnded={view.ended === "check"}
                strategy={strategy}
                onGoToLine={moveTo}
                scrollToAction={!phone}
              />
            ),
          },
        ]}
      />
    </>
  );

  // Outside the views, so it is said whichever view is showing.
  // The completion has its own region: it arrives after the summary, once
  // the device has kept the pass, and the summary is not said again.
  const announcementRegion = (
    <>
      <div role="status" className="sr-only">
        {announcement}
      </div>
      <div role="status" className="sr-only" data-completion-announcement>
        {view.ended === "check"
          ? [completionText, endingText].filter((line) => line !== undefined).join(" ")
          : ""}
      </div>
    </>
  );

  // The root's children are keyed, and the action bar is one of them in both
  // layouts, so crossing 768 px moves the bar instead of building it again: a
  // focused button keeps its element, and what React Aria announced about it
  // still names an element in the page.
  if (phone) {
    // Below 768 px (section 6.8): one view at a time, the bar fixed at the end.
    // The views fill the screen below the header: the editor and the console
    // take the height left. Previous and next end the Lesson view.
    return (
      <div
        ref={root}
        data-workspace
        data-phone={phoneView}
        className="flex flex-1 flex-col"
        onKeyDownCapture={onKeyDownCapture}
      >
        <Fragment key="title">{title}</Fragment>
        <Tabs
          key="views"
          kind="views"
          label={t("views")}
          selectedKey={phoneView}
          onSelectionChange={(key) => {
            if (isPhoneView(key)) setPhoneView(key);
          }}
          items={[
            {
              id: "lesson",
              title: t("viewLesson"),
              content: (
                <section
                  aria-labelledby="workspace-instructions"
                  className="flex flex-1 flex-col px-gutter py-5"
                >
                  {lessonColumn(
                    <Button
                      variant="secondary"
                      block
                      onPress={() => {
                        setPhoneView("code");
                      }}
                    >
                      {t("toCode")}
                    </Button>,
                  )}
                </section>
              ),
            },
            {
              id: "code",
              title: t("viewCode"),
              content: (
                <section
                  aria-labelledby={editorLabel}
                  className="flex flex-1 flex-col gap-3 px-gutter py-4"
                >
                  {editorPart}
                </section>
              ),
            },
            {
              id: "output",
              title: t("viewOutput"),
              content: (
                <section
                  aria-label={t("output")}
                  className="flex flex-1 flex-col gap-3 px-gutter py-4"
                >
                  {outputPart}
                </section>
              ),
            },
          ]}
        />
        <Fragment key="announcement">{announcementRegion}</Fragment>
        <Fragment key="actions">{actions}</Fragment>
      </div>
    );
  }

  // Until the width is known, a narrow screen shows the title and the lesson
  // only, the first view it will get, so nothing below the lesson jumps away.
  const beforeWidth = narrow === undefined && "max-md:hidden";
  // From 768 px the work column is one --bg-deep pane, with lines only above
  // the actions and the output (docs/spec/13-lesson-declutter-plan.md section
  // 2.1). `data-output` picks the grid's rows: collapsed, the output area is
  // only as tall as what it shows and the editor takes the rest (section 2.5;
  // base.css); passed, the two share the height equally
  // (docs/spec/14-launch-gaps-plan.md section 2.1).
  return (
    <div
      ref={root}
      data-workspace
      data-output={outputPassed ? "passed" : outputOpened ? "expanded" : "collapsed"}
      className={cx(
        "flex flex-col md:grid md:h-full md:grid-cols-(--workspace-columns)",
        previewing
          ? "md:grid-rows-(--workspace-rows-even-titled) lg:grid-rows-(--workspace-rows-titled)"
          : "md:grid-rows-(--workspace-rows-even) lg:grid-rows-(--workspace-rows)",
      )}
      onKeyDownCapture={onKeyDownCapture}
    >
      <Fragment key="title">{title}</Fragment>
      <section
        key="lesson"
        aria-labelledby="workspace-instructions"
        className="flex min-h-0 flex-col overflow-auto border-be border-border px-gutter py-5 md:row-span-3 md:border-be-0 md:border-e md:pbs-lesson-top"
      >
        {lessonColumn()}
      </section>
      {supported === false && (
        // Below 768 px the regions stack, and the warning leads them, so a
        // phone shows why there is no editor before the lesson's text.
        <section
          key="unsupported"
          aria-labelledby={editorLabel}
          className="flex flex-col gap-3 px-gutter py-4 max-md:order-first md:row-span-3 md:bg-bg-deep"
        >
          <h2 id={editorLabel} className="sr-only">
            {t("work")}
          </h2>
          <Notice kind="warning" kindLabel={t("warningKind")}>
            <strong className="font-semibold">{t("unsupportedTitle")}</strong>{" "}
            {t("unsupportedBody")}
          </Notice>
        </section>
      )}
      {supported !== false && (
        <section
          key="code"
          aria-labelledby={editorLabel}
          className={cx("flex min-h-0 flex-col gap-2 px-gutter pbe-2 md:bg-bg-deep", beforeWidth)}
        >
          {editorPart}
        </section>
      )}
      {supported !== false && <Fragment key="actions">{actions}</Fragment>}
      {supported !== false && (
        <section
          key="output"
          aria-label={t("output")}
          className={cx(
            "flex min-h-(--workspace-output-min) flex-col gap-3 px-gutter pbs-3 pbe-4 md:min-h-0 md:border-bs md:border-border md:bg-bg-deep",
            beforeWidth,
          )}
        >
          {outputPart}
        </section>
      )}
      <Fragment key="announcement">{announcementRegion}</Fragment>
    </div>
  );
}
