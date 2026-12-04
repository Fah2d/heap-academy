"use client";

import { useTranslations } from "next-intl";
import {
  Component,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { STDIN_LINE_LENGTH_LIMIT, STDIN_LINE_LIMIT, SOURCE_LIMIT } from "@/runtime/protocol";
import { canStart, canStop, isRemembered } from "@/runtime/workspace-chart";
import { Button, Notice, Play } from "@/ui";
import { StopFilledAlt } from "@/ui/icons";
import { supportsPython } from "../client/browser-support";
import {
  heroTyping,
  INITIAL_TYPING,
  isTyping,
  shownProgram,
  TYPING_INTERVAL_MS,
  type TypingEvent,
  type TypingState,
} from "../client/hero-typing";
import { type Program, useRuntime } from "../client/use-runtime";
import { runAnnouncement, type TooLarge, tooLarge, transcript } from "../client/workspace-view";
import { ConsolePanel } from "./console-panel";
import { HOME_PROGRAM } from "./home-program";
import { inputLines } from "./input-lines";
import { PythonStatus } from "./python-status";

// CodeMirror is about 160 kB compressed. The home page must stay fast
// (NFR-PERF-01), so the editor's code is fetched only after the page has
// loaded; until then its box shows the same program as plain text.
const CodeEditor = lazy(() =>
  import("./code-editor").then((module) => ({ default: module.CodeEditor })),
);

/**
 * When the editor's code cannot be fetched (a dropped connection, a deploy
 * between the page and its load event), the box keeps the program as plain
 * text and Run still runs it; the rest of the home page stays.
 */
class EditorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode; onFailed: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onFailed();
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const subscribeToNothing = () => () => undefined;
let support: boolean | undefined;
const isSupported = () => (support ??= supportsPython(window));

// The hero types its program once per page load (docs/spec/10-redesign-plan.md
// section 2): a move back to the home page inside the app shows it whole.
let typingPlayed = false;

/** For tests: forget that the typing played in this page load. */
export function resetHeroTyping() {
  typingPlayed = false;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Calls `ready` once the page's load event has fired. */
function afterLoad(ready: () => void): () => void {
  if (document.readyState === "complete") {
    ready();
    return () => undefined;
  }
  window.addEventListener("load", ready, { once: true });
  return () => {
    window.removeEventListener("load", ready);
  };
}

/**
 * The home page's live editor (FR-LND-01; docs/spec/03-experience.md section
 * 5.1): a short program in the real editor, run by the real Python worker.
 * Python is not fetched when the page opens: its 5.5 MB start when the typed
 * program runs on its own (once the editor has been in view and the typing
 * ends, at once under reduced motion; docs/spec/10-redesign-plan.md section
 * 2), or on the first Run or edit. A Run pressed while it starts is kept until
 * it is ready (FR-WSP-17). Nothing is saved and there is no Check.
 */
export function HomeEditor({ nonce }: { nonce: string }) {
  const t = useTranslations("workspace");
  const homeWords = useTranslations("catalog.homeEditor");
  const root = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const supported = useSyncExternalStore(subscribeToNothing, isSupported, () => undefined);
  const [code, setCode] = useState<string>(HOME_PROGRAM);
  const [batchInput, setBatchInput] = useState("");
  const [refusal, setRefusal] = useState<TooLarge | undefined>(undefined);
  const [editorWanted, setEditorWanted] = useState(false);
  const [editorFailed, setEditorFailed] = useState(false);
  const [started, setStarted] = useState(false);
  // A Run pressed before Python was asked for. It is sent once, when Python
  // starts; the flag then stays set and does nothing more.
  const [runQueued, setRunQueued] = useState(false);
  const queuedRunSent = useRef(false);
  const [goToLine, setGoToLine] = useState<{ line: number; request: number } | undefined>();
  const answered = useRef(false);
  const wasAnswered = useCallback(() => answered.current, []);
  const setAnswered = useCallback((sent: boolean) => {
    answered.current = sent;
  }, []);

  useEffect(
    () =>
      afterLoad(() => {
        setEditorWanted(true);
      }),
    [],
  );

  // Undefined on the server and until the browser decides: the program is
  // shown whole, so a page without JavaScript still has it.
  const [typing, setTyping] = useState<TypingState | undefined>(undefined);
  const typingNow = useRef<TypingState | undefined>(undefined);
  const sendTyping = useCallback((event: TypingEvent) => {
    setTyping((current) =>
      current === undefined ? current : heroTyping(current, event, HOME_PROGRAM.length),
    );
  }, []);
  useEffect(() => {
    typingNow.current = typing;
  }, [typing]);

  // Typing starts when the editor is in view, once per page load. A browser
  // that cannot run Python shows the notice instead, so nothing is watched.
  useEffect(() => {
    const element = root.current;
    if (
      typingPlayed ||
      supported === false ||
      element === null ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    setTyping(INITIAL_TYPING);
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        typingPlayed = true;
        sendTyping({ type: "VIEW", reducedMotion: reducedMotion() });
      },
      { threshold: 0.5 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [sendTyping, supported]);

  const typingPhase = typing?.phase;
  useEffect(() => {
    if (typingPhase !== "typing") return;
    const timer = window.setInterval(() => {
      sendTyping({ type: "TICK" });
    }, TYPING_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [typingPhase, sendTyping]);

  const typingActive = typing !== undefined && isTyping(typing);
  const interrupt = () => {
    if (typingActive) sendTyping({ type: "INTERRUPT" });
  };

  const program = useCallback(
    (interactive: boolean): Program => ({
      source: code,
      stdin: interactive ? undefined : inputLines(batchInput),
      tests: [],
    }),
    [code, batchInput],
  );
  const { view, chart, dispatch, sendInput, endInput } = useRuntime(program, {
    enabled: started && supported === true,
  });
  const runtime = chart.runtime;

  // Once Python is starting, the statechart keeps the queued Run until it is
  // ready (FR-WSP-17).
  useEffect(() => {
    if (!runQueued || queuedRunSent.current || runtime.name !== "loading") return;
    queuedRunSent.current = true;
    dispatch({ type: "RUN" });
  }, [runQueued, runtime.name, dispatch]);

  const edit = (next: string) => {
    // While the program is typed, the editor's changes are the typing's own.
    const current = typingNow.current;
    if (current !== undefined && isTyping(current)) return;
    if (next === code) return;
    setRefusal(undefined);
    setCode(next);
    setStarted(true);
    dispatch({ type: "CODE_EDITED" });
  };

  const run = () => {
    interrupt();
    const over = tooLarge(code, view.interactiveInput ? undefined : inputLines(batchInput));
    setRefusal(over);
    if (over !== undefined) return;
    if (runtime.name === "idle") {
      setStarted(true);
      setRunQueued(true);
      return;
    }
    if (canStart(chart) || isRemembered(runtime.name, "RUN")) dispatch({ type: "RUN" });
  };

  // A typing that reached the end runs the program for real; if Python is
  // not ready, the Run is kept until it is (FR-WSP-17).
  const runNow = useRef(run);
  useEffect(() => {
    runNow.current = run;
  });
  useEffect(() => {
    if (typingPhase === "finished") runNow.current();
  }, [typingPhase]);

  const shownCode =
    typing !== undefined && typingActive ? shownProgram(typing, HOME_PROGRAM) : code;

  const pending = "pending" in runtime ? runtime.pending : null;
  const runPending = pending === "run" || (runQueued && runtime.name === "idle");
  // Before the first Run Python is idle, and Run is what starts it.
  const runBlocked =
    runtime.name !== "idle" && !canStart(chart) && !isRemembered(runtime.name, "RUN");
  const announcement =
    view.ended === "run" && view.result !== undefined
      ? runAnnouncement(t, view.result, transcript(view.output, false).lines)
      : "";

  // No program is shown, so no heading names one.
  if (supported === false) {
    return (
      <div data-home-editor>
        <Notice kind="warning" kindLabel={t("warningKind")}>
          <strong className="font-semibold">{t("unsupportedTitle")}</strong> {t("unsupportedBody")}
        </Notice>
      </div>
    );
  }

  // The program as plain text: until the editor arrives, and for good when it
  // cannot. Only the lasting one scrolls and takes focus, so the keyboard can
  // scroll it; the passing one clips, so no region scrolls without focus.
  const programText = (lasting: boolean) => (
    <div
      {...(lasting && { tabIndex: 0, role: "region", "aria-label": homeWords("programLabel") })}
      className={`code-surface min-h-0 flex-1 ${lasting ? "overflow-auto" : "overflow-hidden"} rounded-panel border border-border-control focus-visible:-outline-offset-2`}
    >
      <pre className="px-3 py-3 font-mono text-code text-text">{shownCode}</pre>
    </div>
  );
  const fallback = programText(false);

  return (
    <section
      ref={root}
      aria-labelledby={labelId}
      data-home-editor
      className="flex min-w-0 flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <h2 id={labelId} className="text-lg font-semibold text-text">
          {editorFailed ? homeWords("headingRunOnly") : homeWords("heading")}
        </h2>
        <p className="text-base text-text-muted">
          {editorFailed ? homeWords("introRunOnly") : homeWords("intro")}
        </p>
      </div>
      {/* Any focus, click or key here ends the typing with the whole program. */}
      <div
        className="flex h-(--home-editor-size) flex-col"
        data-typing={typingActive ? "" : undefined}
        onFocusCapture={interrupt}
        onPointerDownCapture={interrupt}
        onKeyDownCapture={interrupt}
      >
        {editorWanted ? (
          <EditorBoundary
            fallback={programText(true)}
            onFailed={() => {
              setEditorFailed(true);
            }}
          >
            <Suspense fallback={fallback}>
              <CodeEditor
                labelledBy={labelId}
                value={shownCode}
                onChange={edit}
                nonce={nonce}
                fill
                goToLine={goToLine}
              />
            </Suspense>
          </EditorBoundary>
        ) : (
          fallback
        )}
      </div>
      {editorFailed && <p className="text-sm text-text-muted">{homeWords("editorFailed")}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" icon={<Play size={16} />} isPending={runBlocked} onPress={run}>
          {runPending ? t("runPending") : t("run")}
        </Button>
        <Button
          variant="secondary"
          icon={<StopFilledAlt size={16} />}
          isPending={!canStop(chart)}
          onPress={() => {
            dispatch({ type: "STOP" });
          }}
        >
          {t("stop")}
        </Button>
        {started && (
          <PythonStatus
            reserveRow={false}
            runtime={runtime}
            progress={view.progress}
            onRetry={() => {
              dispatch({ type: "RETRY" });
            }}
          />
        )}
      </div>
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
      <ConsolePanel
        view={view}
        awaitingInput={runtime.name === "awaitingInput"}
        batchInput={batchInput}
        onBatchInput={(value) => {
          setRefusal(undefined);
          setBatchInput(value);
        }}
        sendInput={sendInput}
        endInput={endInput}
        onGoToLine={(line) => {
          setEditorWanted(true);
          setGoToLine((previous) => ({ line, request: (previous?.request ?? 0) + 1 }));
        }}
        workspaceRef={root}
        answered={wasAnswered}
        setAnswered={setAnswered}
      />
      <div role="status" className="sr-only">
        {announcement}
      </div>
    </section>
  );
}
