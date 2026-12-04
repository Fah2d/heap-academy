"use client";

import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import type { LessonDocument } from "@/content/markdown";
import {
  checkLessonFields,
  LESSON_LIMITS,
  type LessonDraft,
  type LessonField,
  type LessonFields,
} from "@/domain/admin/lesson-details";
import {
  ADMIN_PATHS,
  adminCoursePath,
  adminLessonPath,
  adminLessonPreviewPath,
} from "@/domain/admin/gate";
import type { ContentStatus } from "@/domain/admin/structure";
import { arabicLines, hasLessonTranslation } from "@/domain/admin/translation";
import type { TestCase, TestCaseId } from "@/grader/test-case";
import { gradableText, testCaseProblems, type TestCaseProblem } from "@/grader/test-case-list";
import {
  arabicFields,
  editorFrame,
  lessonStatus,
  lessonEditor as words,
  structure,
  validation as validationWords,
} from "@/messages/admin";
import {
  Badge,
  Breadcrumb,
  Button,
  Field,
  Input,
  Link,
  Notice,
  Select,
  Tabs,
  Textarea,
} from "@/ui";
import { validateLesson } from "@/grader/validation";
import { validateLessonContent, type ValidationContent } from "../client/validate-lesson";
import {
  openBrowserValidationRuntime,
  type OpenValidationRuntime,
  type PythonState,
  type ValidationRuntime,
} from "../client/validation-runtime";
import type { ActionOutcome, AdminAction, EditorLessonDetail } from "../types";
import {
  checkedNow,
  solutionViews,
  validatedHashFor,
  type ValidationState,
} from "../validation-view";
import { CodeField, WrongAnswer, type WrongAnswerRow } from "./code-fields";
import { useFocusAfterCommit } from "./focus-after-commit";
import { InstructionsPreview, type RenderPreview } from "./instructions-preview";
import { confirmLeavingUnsaved, useLeaveWarning } from "./leave-warning";
import { LessonSettings, type LessonSettingsActions } from "./lesson-settings";
import { LessonStatusControls, type SetLessonStatus } from "./lesson-status";
import { settle } from "./structure-controls";
import { TestCaseList } from "./test-case-list";
import {
  failedRules,
  ValidationActions,
  ValidationPanel,
  validationStatusText,
} from "./validation-panel";

// The lesson editor (docs/spec/10-redesign-plan.md sections 5.1 and 5.2;
// docs/spec/03-experience.md section 7.4; FR-ADM-04 to FR-ADM-10,
// NFR-I18N-04). A header with the breadcrumb, the title and status, when the
// lesson was last validated, Preview, Validate, and the saves; and four tabs
// that hold one form: English (title, instructions with the learner preview,
// hints), Arabic (the same, right to left, each hint beside its English
// line), Code and tests (starter, solution, wrong answers, test cases and
// the checklist), and Settings (address, XP, chapter, status, place,
// Duplicate, Export JSON, Delete).
//
// "Save and publish" validates in the browser first; it saves only when every
// rule passed for exactly what it sends, with that validation's hash, and
// otherwise saves nothing and lists the failed rules. "Save draft" saves a
// draft as it is. A save names the version the editor loaded and is refused
// over a newer one, with Reload (FR-ADM-10). Leaving with unsaved changes
// asks first.

export type SaveLessonInput = {
  id: string;
  loadedAt: string;
  draft: LessonDraft;
  testCases: TestCase[];
  /** The hash of the gradable content a passing validation checked (section 4.2). */
  validatedHash?: string;
  /** Publish with the save; refused unless the hash covers what is saved. */
  publish?: true;
};
export type SaveLesson = AdminAction<
  SaveLessonInput,
  { updatedAt: string; status: ContentStatus; validated: boolean }
>;

type EditorFields = Omit<LessonFields, "wrongAnswers"> & {
  wrongAnswers: WrongAnswerRow[];
  testCases: TestCase[];
};
type TestCaseProblems = ReadonlyMap<TestCaseId, readonly TestCaseProblem[]>;

const findTestCaseProblems = (testCases: readonly TestCase[]): TestCaseProblems =>
  new Map(
    testCases.flatMap((testCase) => {
      const found = testCaseProblems(testCase);
      return found.length === 0 ? [] : [[testCase.id, found] as const];
    }),
  );
type Invalid = { field: LessonField; index?: number }[];

type TabKey = "english" | "arabic" | "code" | "settings";
const TABS: readonly TabKey[] = ["english", "arabic", "code", "settings"];
const isTab = (key: unknown): key is TabKey => TABS.some((tab) => tab === key);

/** The tab that holds a field, so a check can show it. */
const TAB_OF: Record<LessonField, TabKey> = {
  title: "english",
  instructionsMd: "english",
  hint: "english",
  titleAr: "arabic",
  instructionsMdAr: "arabic",
  hintAr: "arabic",
  starterCode: "code",
  solutionCode: "code",
  wrongAnswerLabel: "code",
  wrongAnswerCode: "code",
  slug: "settings",
  xp: "settings",
};

/** The first tab, in the order they are shown, that holds a problem. */
function firstTab(invalid: Invalid, testCaseProblem: boolean): TabKey | undefined {
  const tabs = new Set(invalid.map((entry) => TAB_OF[entry.field]));
  if (testCaseProblem) tabs.add("code");
  return TABS.find((tab) => tabs.has(tab));
}

/** The five hint lines the form shows, filled from the saved hints. */
export function hintLines(hints: readonly string[]): string[] {
  return Array.from({ length: LESSON_LIMITS.hints }, (_, index) => hints[index] ?? "");
}

function fieldsOf(lesson: EditorLessonDetail): EditorFields {
  return {
    chapterId: lesson.chapterId,
    title: lesson.title,
    slug: lesson.slug,
    xp: String(lesson.xp),
    instructionsMd: lesson.instructionsMd,
    hints: hintLines(lesson.hints),
    starterCode: lesson.starterCode,
    solutionCode: lesson.solutionCode,
    wrongAnswers: lesson.wrongAnswers.map((answer, index) => ({ key: index, ...answer })),
    titleAr: lesson.titleAr ?? "",
    instructionsMdAr: lesson.instructionsMdAr ?? "",
    hintsAr: arabicLines(lesson.hintsAr, LESSON_LIMITS.hints),
    testCases: lesson.testCases,
  };
}

const sameLines = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((line, index) => line === b[index]);

/** The fields as text, to tell whether anything differs from what was saved. */
const snapshot = (fields: EditorFields) =>
  JSON.stringify({
    ...fields,
    wrongAnswers: fields.wrongAnswers.map(({ label, code }) => ({ label, code })),
  });

/**
 * What Validate checks. Wrong answer labels are trimmed as the save trims
 * them, so a passing validation's hash matches the hash of what is saved.
 */
const contentOf = (fields: EditorFields): ValidationContent => ({
  title: fields.title,
  slug: fields.slug,
  instructionsMd: fields.instructionsMd,
  starterCode: fields.starterCode,
  solutionCode: fields.solutionCode,
  wrongAnswers: fields.wrongAnswers.map(({ label, code }) => ({ label: label.trim(), code })),
  testCases: fields.testCases,
});

const FAILURES = Object.keys(words.failure) as (keyof typeof words.failure)[];
const failureText = (error: string) =>
  words.failure[FAILURES.find((key) => key === error) ?? "unavailable"];
const STATUS_FAILURES = Object.keys(lessonStatus.failure) as (keyof typeof lessonStatus.failure)[];
const statusFailureText = (error: string) =>
  lessonStatus.failure[STATUS_FAILURES.find((key) => key === error) ?? "unavailable"];

/** A passing validation of exactly this content, title and instructions included: what publishing needs. */
const covers = (state: ValidationState, content: ValidationContent) =>
  state.kind === "done" && state.passed && checkedNow(state, content).whole;

/** A form that passed its checks, ready to send. */
type Prepared = { draft: LessonDraft; testCases: TestCase[]; submitted: EditorFields };

/** What a save sends, as validation sees it: the form's content with the code as the draft tidied it. */
const sentContent = ({ draft, submitted }: Prepared): ValidationContent => ({
  ...contentOf(submitted),
  starterCode: draft.starterCode,
  solutionCode: draft.solutionCode,
  wrongAnswers: draft.wrongAnswers,
});

/** The gradable content a validation covered, and when it passed. */
type Validated = { at: number; gradable: string };

const MINUTE_MS = 60_000;

export type LessonEditorProps = LessonSettingsActions & {
  lesson: EditorLessonDetail;
  initialPreview: LessonDocument;
  initialPreviewAr: LessonDocument;
  nonce: string;
  save: SaveLesson;
  setStatus: SetLessonStatus;
  renderPreview: RenderPreview;
  /** Reads the lesson and the content tree again. The router's refresh by default. */
  refresh?: () => void;
  /** Opens another page inside the app. The router's push by default. */
  navigate?: (path: string) => void;
  /** The ID of a new test case; random unless a test fixes it. */
  newTestCaseId?: () => string;
  /** Starts the Python that Validate uses; the browser's unless a test gives its own. */
  openRuntime?: OpenValidationRuntime;
  /** The time now, in milliseconds; the clock unless a test fixes it. */
  now?: () => number;
};

const randomTestCaseId = () => crypto.randomUUID();

export function LessonEditor({
  lesson,
  initialPreview,
  initialPreviewAr,
  nonce,
  save,
  setStatus,
  renderPreview,
  reorder,
  duplicateLesson,
  exportLesson,
  deleteLesson,
  refresh,
  navigate,
  newTestCaseId = randomTestCaseId,
  openRuntime = openBrowserValidationRuntime,
  now = Date.now,
}: LessonEditorProps) {
  const router = useRouter();
  const reread = refresh ?? (() => router.refresh());
  const open = navigate ?? ((path: string) => router.push(path));
  const [tab, setTab] = useState<TabKey>("english");
  const [fields, setFields] = useState<EditorFields>(() => fieldsOf(lesson));
  const [saved, setSaved] = useState(() => snapshot(fieldsOf(lesson)));
  const [heading, setHeading] = useState(lesson.title);
  const [savedSlug, setSavedSlug] = useState(lesson.slug);
  const [loadedAt, setLoadedAt] = useState(lesson.loadedAt);
  const [seenVersion, setSeenVersion] = useState(lesson.loadedAt);
  const [status, setCurrentStatus] = useState<ContentStatus>(lesson.status);
  const [statusFailure, setStatusFailure] = useState<string | null>(null);
  const [statusChanged, setStatusChanged] = useState<ContentStatus | null>(null);
  const [invalid, setInvalid] = useState<Invalid>([]);
  const [testProblems, setTestProblems] = useState<TestCaseProblems>(() => new Map());
  const [openTestCases, setOpenTestCases] = useState<ReadonlySet<string>>(() => new Set());
  const [failure, setFailure] = useState<string | null>(null);
  // Why "Save and publish" saved nothing, after the validation it ran.
  // Why "Save and publish" saved nothing, and whether Python had failed to start then.
  const [notPublished, setNotPublished] = useState<{
    state: ValidationState;
    pythonFailed: boolean;
  } | null>(null);
  const [savedNow, setSavedNow] = useState<"draft" | "published" | null>(null);
  const [savePending, startSave] = useTransition();
  const [statusPending, startStatus] = useTransition();
  const [publishing, setPublishing] = useState(false);
  const [python, setPython] = useState<PythonState>("loading");
  const [validation, setValidation] = useState<ValidationState>({ kind: "idle" });
  const [validated, setValidated] = useState<Validated | null>(() =>
    lesson.validatedAt === null
      ? null
      : {
          at: Date.parse(lesson.validatedAt),
          gradable: gradableText(contentOf(fieldsOf(lesson))),
        },
  );
  // The gradable content the database holds, and whether it counts that
  // content validated (validated_at at or after gradable_changed_at).
  const [stored, setStored] = useState<{ gradable: string; validated: boolean }>(() => ({
    gradable: gradableText(contentOf(fieldsOf(lesson))),
    validated: lesson.validatedAt !== null,
  }));
  const [clock, setClock] = useState(now);
  const runtime = useRef<ValidationRuntime | undefined>(undefined);
  const stopPressed = useRef(false);

  // The tree, a move or a status change elsewhere reads the lesson again
  // with a newer version. When what the editor loaded is unchanged, only its
  // place or nothing it shows moved, so the editor takes the new version
  // and a save is not refused as stale.
  if (lesson.loadedAt !== seenVersion) {
    setSeenVersion(lesson.loadedAt);
    if (snapshot(fieldsOf(lesson)) === saved && lesson.status === status) {
      setLoadedAt(lesson.loadedAt);
    }
  }

  // Python starts with the editor, so it is ready when the owner presses Validate.
  useEffect(() => {
    const opened = openRuntime(setPython);
    runtime.current = opened;
    return () => {
      opened.dispose();
      runtime.current = undefined;
    };
  }, [openRuntime]);
  // "Validated n min ago" moves on once a minute.
  useEffect(() => {
    const timer = setInterval(() => setClock(now()), MINUTE_MS);
    return () => clearInterval(timer);
  }, [now]);

  const form = useRef<HTMLFormElement>(null);
  const focusAfterCommit = useFocusAfterCommit(form);
  const nextKey = useRef(lesson.wrongAnswers.length);
  const headingId = useId();
  const ids = {
    hints: useId(),
    hintsAr: useId(),
    wrong: useId(),
    details: useId(),
    code: useId(),
    testCases: useId(),
    checklist: useId(),
  };
  // Where focus goes once the wrong answers re-render after an Add or a
  // Remove, so it never falls back to the page.
  const focusAfter = useRef<{ row: number } | "add" | null>(null);
  useEffect(() => {
    const target = focusAfter.current;
    if (target === null) return;
    focusAfter.current = null;
    const element =
      target === "add"
        ? form.current?.querySelector<HTMLElement>(`[data-add-wrong-answer] button`)
        : form.current?.querySelector<HTMLElement>(
            `[data-wrong-answer="${String(target.row)}"] input`,
          );
    element?.focus();
  }, [fields.wrongAnswers]);

  const unsaved = snapshot(fields) !== saved;
  const leave = useLeaveWarning(unsaved, words.unsavedWarning);
  // "Saved" stays only until the next edit.
  const showSaved = savedNow !== null && !unsaved;

  const isInvalid = (field: LessonField, index?: number) =>
    invalid.some((entry) => entry.field === field && entry.index === index);
  const edit = (next: Partial<EditorFields>) => setFields((current) => ({ ...current, ...next }));
  const editAnswer = (key: number, next: Partial<WrongAnswerRow>) =>
    setFields((current) => ({
      ...current,
      wrongAnswers: current.wrongAnswers.map((row) =>
        row.key === key ? { ...row, ...next } : row,
      ),
    }));

  /** Shows a tab and moves focus to its first field marked invalid. */
  function showProblem(where: TabKey) {
    setTab(where);
    focusAfterCommit(`[data-lesson-tab="${where}"] [aria-invalid='true']`);
  }

  /**
   * Validates `checked` and shows the result. A defect, not a lesson
   * problem, rejects: the checklist leaves "Validating" first.
   */
  async function runValidation(checked: ValidationContent): Promise<ValidationState> {
    const current = runtime.current;
    // A check waits for Python to be ready, which a failed start never is.
    if (current === undefined || python === "failed") {
      setValidation({ kind: "unavailable" });
      return { kind: "unavailable" };
    }
    stopPressed.current = false;
    setValidation({ kind: "running", stopping: false });
    let next: ValidationState;
    try {
      const outcome = await validateLessonContent(
        checked,
        current.checkProgram,
        () => stopPressed.current,
      );
      next = outcome.kind === "done" ? { ...outcome, checked } : { kind: outcome.kind };
    } catch (error) {
      setValidation({ kind: "unavailable" });
      throw error;
    }
    setValidation(next);
    if (next.kind === "done" && next.passed) {
      const at = now();
      setValidated({ at, gradable: gradableText(checked) });
      setClock(at);
    }
    return next;
  }

  function validate() {
    if (validation.kind === "running") return;
    setNotPublished(null);
    // The checklist is in Code and tests, so that tab shows it.
    setTab("code");
    // The worker refuses a test case with a problem, so it is shown and fixed first.
    const problems = findTestCaseProblems(fields.testCases);
    setTestProblems(problems);
    if (problems.size > 0) {
      showTestCaseProblems(problems);
      return;
    }
    // A rejection is a defect: it reaches the page's error reporting.
    void runValidation(contentOf(fields));
  }

  function stopValidation() {
    stopPressed.current = true;
    setValidation({ kind: "running", stopping: true });
    runtime.current?.stop();
  }

  /** Shows Code and tests and moves focus to the checklist's heading. */
  function openChecklist() {
    setTab("code");
    focusAfterCommit(`#${CSS.escape(ids.checklist)}`);
  }

  /** Opens a test case named in the checklist and moves focus to its title. */
  function openTestCase(id: TestCaseId) {
    setOpenTestCases((current) => new Set([...current, id]));
    focusAfterCommit(`[data-test-case="${id}"] button[slot="trigger"]`);
  }

  /** Opens each test case with a problem and focuses the first wrong field. */
  function showTestCaseProblems(problems: TestCaseProblems) {
    // A test case with a problem opens in the same render, so focus can reach its field.
    setOpenTestCases((current) => new Set([...current, ...problems.keys()]));
    showProblem("code");
  }

  /** Checks the form; on a problem, marks and shows it and returns nothing. */
  function prepare(): Prepared | undefined {
    const { testCases, ...lessonFields } = fields;
    const checked = checkLessonFields({
      ...lessonFields,
      wrongAnswers: fields.wrongAnswers.map(({ label, code }) => ({ label, code })),
    });
    const problems = findTestCaseProblems(testCases);
    setTestProblems(problems);
    if (!checked.ok || problems.size > 0) {
      const wrong = checked.ok ? [] : checked.invalid;
      setInvalid(wrong);
      setOpenTestCases((current) => new Set([...current, ...problems.keys()]));
      const where = firstTab(wrong, problems.size > 0);
      if (where !== undefined) showProblem(where);
      return undefined;
    }
    setInvalid([]);
    return { draft: checked.draft, testCases, submitted: fields };
  }

  /**
   * Saves a prepared form, with the hash of `checked` when it passed for
   * exactly what is saved, and takes the saved version as the editor's.
   */
  async function store(
    { draft, testCases, submitted }: Prepared,
    checked: ValidationState,
    publish: boolean,
  ): Promise<ActionOutcome<{ updatedAt: string; status: ContentStatus; validated: boolean }>> {
    const sent = sentContent({ draft, testCases, submitted });
    const validatedHash = validatedHashFor(checked, sent);
    const outcome = await settle(() =>
      save({
        id: lesson.id,
        loadedAt,
        draft,
        testCases,
        ...(validatedHash === undefined ? {} : { validatedHash }),
        ...(publish ? { publish: true as const } : {}),
      }),
    );
    if (!outcome.ok) {
      if (outcome.error === "slug_taken") {
        setInvalid([{ field: "slug" }]);
        showProblem("settings");
      }
      return outcome;
    }
    // What was saved, as the form shows it once tidied. The fields stayed
    // editable while the save was in flight, so a field is tidied only if
    // it still holds what was sent; anything typed since is kept, and the
    // editor goes on calling it unsaved.
    const clean: EditorFields = {
      ...submitted,
      title: draft.title,
      hints: hintLines(draft.hints),
      titleAr: draft.titleAr ?? "",
      hintsAr: arabicLines(draft.hintsAr, LESSON_LIMITS.hints),
      wrongAnswers: submitted.wrongAnswers.map((row, index) => ({
        ...row,
        label: draft.wrongAnswers[index]?.label ?? row.label,
      })),
    };
    setFields((current) => {
      const hintsSame =
        sameLines(current.hints, submitted.hints) && sameLines(current.hintsAr, submitted.hintsAr);
      return {
        ...current,
        title: current.title === submitted.title ? clean.title : current.title,
        titleAr: current.titleAr === submitted.titleAr ? clean.titleAr : current.titleAr,
        hints: hintsSame ? clean.hints : current.hints,
        hintsAr: hintsSame ? clean.hintsAr : current.hintsAr,
        wrongAnswers: current.wrongAnswers.map((row) => {
          const sent = submitted.wrongAnswers.find((entry) => entry.key === row.key);
          const tidy = clean.wrongAnswers.find((entry) => entry.key === row.key);
          return sent !== undefined && tidy !== undefined && row.label === sent.label
            ? { ...row, label: tidy.label }
            : row;
        }),
      };
    });
    setSaved(snapshot(clean));
    // A save that changed the gradable content without a matching
    // validation leaves the database calling the lesson not validated, so
    // the header stops saying it was, unless this page's own passing run
    // still covers that content.
    const gradable = gradableText(sent);
    const stillValidated =
      outcome.value.validated || (gradable === stored.gradable && stored.validated);
    setStored({ gradable, validated: stillValidated });
    if (!stillValidated) {
      setValidated((current) =>
        current !== null &&
        checked.kind === "done" &&
        checked.passed &&
        gradableText(checked.checked) === current.gradable
          ? current
          : null,
      );
    }
    setHeading(draft.title);
    setSavedSlug(draft.slug);
    setLoadedAt(outcome.value.updatedAt);
    setCurrentStatus(outcome.value.status);
    return outcome;
  }

  /** A validation that throws is a defect: reported, and taken as Python unable to run. */
  async function validateForSave(checked: ValidationContent): Promise<ValidationState> {
    try {
      return await runValidation(checked);
    } catch (error) {
      reportError(error);
      return { kind: "unavailable" };
    }
  }

  function begin() {
    setFailure(null);
    setNotPublished(null);
    setSavedNow(null);
  }

  /** Save draft, or Save for an archived lesson: as it is, with no status change. */
  function saveAsIs() {
    begin();
    const prepared = prepare();
    if (prepared === undefined) return;
    startSave(async () => {
      const outcome = await store(prepared, validation, false);
      if (!outcome.ok) {
        setFailure(failureText(outcome.error));
        return;
      }
      setSavedNow("draft");
      reread();
    });
  }

  /** Validates in the browser, then saves and publishes only what passed. */
  function saveAndPublish() {
    begin();
    const prepared = prepare();
    if (prepared === undefined) return;
    const content = contentOf(prepared.submitted);
    // A published lesson whose gradable content is what the database
    // already holds as validated is saved as it is: a typo or the Arabic on
    // a live lesson needs no new run of Python, and the database keeps it
    // published. Rule 1 runs no Python, so it is still checked here: blank
    // instructions go the validating way and are refused with the rule named.
    const complete =
      validateLesson(
        {
          title: content.title,
          slug: content.slug,
          instructionsMd: content.instructionsMd,
          testCaseCount: prepared.testCases.length,
        },
        undefined,
      )[0]?.state === "passed";
    if (
      status === "published" &&
      complete &&
      !covers(validation, content) &&
      stored.validated &&
      gradableText(sentContent(prepared)) === stored.gradable
    ) {
      startSave(async () => {
        const outcome = await store(prepared, validation, false);
        if (!outcome.ok) {
          setFailure(failureText(outcome.error));
          return;
        }
        setSavedNow("published");
        reread();
      });
      return;
    }
    const publish = (checked: ValidationState) =>
      startSave(async () => {
        const outcome = await store(prepared, checked, true);
        setPublishing(false);
        if (!outcome.ok) {
          setFailure(failureText(outcome.error));
          return;
        }
        setSavedNow("published");
        reread();
      });
    setPublishing(true);
    if (covers(validation, content)) {
      publish(validation);
      return;
    }
    // The validation runs outside the transition, which would hold
    // "Validating" and Stop back until the save ended.
    void validateForSave(content).then((checked) => {
      if (covers(checked, content)) {
        publish(checked);
        return;
      }
      setPublishing(false);
      setNotPublished({ state: checked, pythonFailed: python === "failed" });
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Enter in a field never publishes a draft: it saves it as it is.
    if (status === "published") saveAndPublish();
    else saveAsIs();
  }

  function moveStatus(to: ContentStatus) {
    setStatusFailure(null);
    setStatusChanged(null);
    startStatus(async () => {
      const outcome = await settle(() => setStatus({ id: lesson.id, loadedAt, status: to }));
      if (!outcome.ok) {
        setStatusFailure(statusFailureText(outcome.error));
        return;
      }
      setLoadedAt(outcome.value.updatedAt);
      setCurrentStatus(to);
      setStatusChanged(to);
      reread();
    });
  }

  /** Opens another page after the editor lets go of its leave warning. */
  function leaveFor(path: string) {
    leave.release();
    open(path);
    reread();
  }

  const stale = failure === words.failure.stale;
  const content = contentOf(fields);
  const solution = solutionViews(validation, content);
  const running = validation.kind === "running";
  const busy = savePending || publishing || statusPending;
  const headerStatus =
    validation.kind === "done" && !checkedNow(validation, content).gradable
      ? ""
      : validationStatusText(validation);
  // Save and publish on a published lesson that saves without validating.
  const savingPublished = status === "published" && savePending && !publishing;
  const passedNow = validation.kind === "done" && validation.passed && headerStatus !== "";
  const validatedLine =
    validated !== null && validated.gradable === gradableText(content)
      ? editorFrame.validatedAgo(Math.max(0, Math.floor((clock - validated.at) / MINUTE_MS)))
      : editorFrame.notValidated;
  const translated = hasLessonTranslation({
    titleAr: fields.titleAr,
    instructionsMdAr: fields.instructionsMdAr,
  });

  const english = (
    <div data-lesson-tab="english" className="flex flex-col gap-6">
      <div className="max-w-prose">
        <Field
          label={words.titleLabel}
          help={words.titleHint}
          value={fields.title}
          onChange={(title) => edit({ title })}
          isInvalid={isInvalid("title")}
          errorMessage={words.fieldInvalid.title}
        >
          <Input />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-6">
        <Field
          label={words.instructionsLabel}
          help={words.instructionsHint}
          value={fields.instructionsMd}
          onChange={(instructionsMd) => edit({ instructionsMd })}
          isInvalid={isInvalid("instructionsMd")}
          errorMessage={words.fieldInvalid.instructionsMd}
        >
          <Textarea mono rows={20} />
        </Field>
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="text-base font-medium text-text">{words.previewHeading}</h2>
          <p className="text-sm text-text-muted">{words.previewDescription}</p>
          <InstructionsPreview
            markdown={fields.instructionsMd}
            initial={initialPreview}
            render={renderPreview}
          />
        </div>
      </div>
      <fieldset aria-describedby={ids.hints} className="flex max-w-prose flex-col gap-4">
        <legend className="pbe-1 text-base font-medium text-text">{words.hintsLabel}</legend>
        <p id={ids.hints} className="text-sm text-text-muted">
          {words.hintsHint}
        </p>
        {fields.hints.map((line, index) => (
          <Field
            // The five lines never move, so their place is their identity.
            key={index}
            label={words.hintLabel(index + 1)}
            value={line}
            onChange={(value) =>
              edit({ hints: fields.hints.map((old, at) => (at === index ? value : old)) })
            }
            isInvalid={isInvalid("hint", index)}
            errorMessage={words.fieldInvalid.hint}
          >
            <Input />
          </Field>
        ))}
      </fieldset>
    </div>
  );

  const arabic = (
    <div data-lesson-tab="arabic" className="flex flex-col gap-6">
      <p className="max-w-prose text-sm text-text-muted">{arabicFields.intro}</p>
      <div className="max-w-prose">
        <Field
          label={arabicFields.titleLabel}
          value={fields.titleAr}
          onChange={(titleAr) => edit({ titleAr })}
          isInvalid={isInvalid("titleAr")}
          errorMessage={arabicFields.fieldInvalid.titleAr}
        >
          <Input arabic />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-6">
        <Field
          label={arabicFields.instructionsLabel}
          help={words.instructionsHint}
          value={fields.instructionsMdAr}
          onChange={(instructionsMdAr) => edit({ instructionsMdAr })}
          isInvalid={isInvalid("instructionsMdAr")}
          errorMessage={arabicFields.fieldInvalid.instructionsMdAr}
        >
          <Textarea arabic rows={20} />
        </Field>
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="text-base font-medium text-text">{arabicFields.previewHeading}</h2>
          <p className="text-sm text-text-muted">{words.previewDescription}</p>
          <InstructionsPreview
            arabic
            markdown={fields.instructionsMdAr}
            initial={initialPreviewAr}
            render={renderPreview}
          />
        </div>
      </div>
      <fieldset aria-describedby={ids.hintsAr} className="flex max-w-prose flex-col gap-4">
        <legend className="pbe-1 text-base font-medium text-text">{words.hintsLabel}</legend>
        <p id={ids.hintsAr} className="text-sm text-text-muted">
          {arabicFields.hintsHint}
        </p>
        {fields.hintsAr.map((line, index) => {
          const english = fields.hints[index] ?? "";
          return (
            <Field
              key={index}
              label={arabicFields.hintLabel(index + 1)}
              help={
                english.trim() === ""
                  ? arabicFields.noEnglishLine
                  : arabicFields.besideEnglish(english)
              }
              value={line}
              onChange={(value) =>
                edit({ hintsAr: fields.hintsAr.map((old, at) => (at === index ? value : old)) })
              }
              isInvalid={isInvalid("hintAr", index)}
              errorMessage={arabicFields.fieldInvalid.hintAr}
            >
              <Input arabic />
            </Field>
          );
        })}
      </fieldset>
    </div>
  );

  const code = (
    <div data-lesson-tab="code" className="flex flex-col gap-8">
      <div role="group" aria-labelledby={ids.code} className="flex flex-col gap-5">
        <h2 id={ids.code} className="text-lg font-semibold text-text">
          {words.codeHeading}
        </h2>
        {status === "published" && (
          <Notice kind="information" kindLabel={words.noteLabel}>
            {words.publishedCodeNote}
          </Notice>
        )}
        <div className="grid grid-cols-2 gap-6">
          <CodeField
            label={words.starterLabel}
            hint={words.starterHint}
            invalid={isInvalid("starterCode") ? words.fieldInvalid.starterCode : undefined}
            nonce={nonce}
            value={fields.starterCode}
            onChange={(starterCode) => edit({ starterCode })}
          />
          <CodeField
            label={words.solutionLabel}
            hint={words.solutionHint}
            invalid={isInvalid("solutionCode") ? words.fieldInvalid.solutionCode : undefined}
            nonce={nonce}
            value={fields.solutionCode}
            onChange={(solutionCode) => edit({ solutionCode })}
          />
        </div>
        <fieldset aria-describedby={ids.wrong} className="flex flex-col gap-5">
          <legend className="pbe-1 text-base font-medium text-text">
            {words.wrongAnswersLabel}
          </legend>
          <p id={ids.wrong} className="max-w-prose text-sm text-text-muted">
            {words.wrongAnswersHint}
          </p>
          {fields.wrongAnswers.length === 0 && (
            <p className="text-sm text-text-muted">{words.wrongAnswersEmpty}</p>
          )}
          {fields.wrongAnswers.map((row, index) => (
            <WrongAnswer
              key={row.key}
              number={index + 1}
              row={row}
              nonce={nonce}
              labelInvalid={isInvalid("wrongAnswerLabel", index)}
              codeInvalid={isInvalid("wrongAnswerCode", index)}
              onChange={(next) => editAnswer(row.key, next)}
              onRemove={() => {
                const rest = fields.wrongAnswers.filter((other) => other.key !== row.key);
                const next = rest[index] ?? rest[index - 1];
                focusAfter.current = next === undefined ? "add" : { row: next.key };
                edit({ wrongAnswers: rest });
              }}
            />
          ))}
          {fields.wrongAnswers.length < LESSON_LIMITS.wrongAnswers && (
            <div data-add-wrong-answer>
              <Button
                variant="secondary"
                onPress={() => {
                  const key = nextKey.current;
                  nextKey.current += 1;
                  focusAfter.current = { row: key };
                  edit({
                    wrongAnswers: [...fields.wrongAnswers, { key, label: "", code: "" }],
                  });
                }}
              >
                {words.addWrongAnswer}
              </Button>
            </div>
          )}
        </fieldset>
      </div>
      <div role="group" aria-labelledby={ids.testCases} className="flex flex-col gap-5">
        <h2 id={ids.testCases} className="text-lg font-semibold text-text">
          {words.testCasesHeading}
        </h2>
        <TestCaseList
          testCases={fields.testCases}
          onChange={(testCases) => edit({ testCases })}
          problems={testProblems}
          solution={solution}
          expanded={openTestCases}
          onExpandedChange={(id, isOpen) =>
            setOpenTestCases((current) => {
              const next = new Set(current);
              if (isOpen) next.add(id);
              else next.delete(id);
              return next;
            })
          }
          newId={newTestCaseId}
        />
      </div>
      <div role="group" aria-labelledby={ids.checklist} className="flex flex-col gap-5">
        <h2 id={ids.checklist} tabIndex={-1} className="text-lg font-semibold text-text">
          {validationWords.checklistLabel}
        </h2>
        <ValidationPanel
          state={validation}
          python={python}
          outdated={!checkedNow(validation, content).whole}
          testCases={fields.testCases}
          onRetry={() => runtime.current?.retry()}
          onOpenTestCase={openTestCase}
        />
      </div>
    </div>
  );

  const settings = (
    <div data-lesson-tab="settings" className="flex flex-col gap-7">
      <div role="group" aria-labelledby={ids.details} className="flex max-w-prose flex-col gap-5">
        <h2 id={ids.details} className="text-lg font-semibold text-text">
          {words.detailsHeading}
        </h2>
        <Field
          label={words.slugLabel}
          help={words.slugHint}
          value={fields.slug}
          onChange={(slug) => edit({ slug })}
          isInvalid={isInvalid("slug")}
          errorMessage={
            failure === words.failure.slug_taken
              ? words.failure.slug_taken
              : words.fieldInvalid.slug
          }
        >
          <Input mono />
        </Field>
        <Field
          label={words.xpLabel}
          help={words.xpHint}
          inputMode="numeric"
          value={fields.xp}
          onChange={(xp) => edit({ xp })}
          isInvalid={isInvalid("xp")}
          errorMessage={words.fieldInvalid.xp}
        >
          <Input />
        </Field>
        <Select
          label={words.chapterLabel}
          help={words.chapterHint}
          value={fields.chapterId}
          options={lesson.chapters.map((chapter) => ({
            value: chapter.id,
            label: chapter.title,
          }))}
          onChange={(chapterId) => edit({ chapterId })}
        />
      </div>
      <LessonStatusControls
        status={status}
        pending={statusPending}
        busy={savePending || publishing}
        failure={statusFailure}
        stale={
          statusFailure === lessonStatus.failure.stale ||
          statusFailure === lessonStatus.failure.status_not_allowed
        }
        changed={statusChanged}
        onMove={moveStatus}
      />
      <LessonSettings
        lesson={{
          id: lesson.id,
          title: heading,
          slug: savedSlug,
          chapterId: lesson.chapterId,
          status,
          completions: lesson.completions,
          place: lesson.place,
        }}
        unsaved={unsaved}
        reorder={reorder}
        duplicateLesson={duplicateLesson}
        exportLesson={exportLesson}
        deleteLesson={deleteLesson}
        refresh={reread}
        mayLeave={confirmLeavingUnsaved}
        onDuplicated={(id) => leaveFor(adminLessonPath(id))}
        onDeleted={() => leaveFor(adminCoursePath(lesson.courseId))}
      />
    </div>
  );

  const panels: Record<TabKey, { title: string; content: ReactNode }> = {
    english: { title: editorFrame.english, content: english },
    arabic: {
      title: translated ? editorFrame.arabic : editorFrame.arabicMissing,
      content: arabic,
    },
    code: { title: editorFrame.codeAndTests, content: code },
    settings: { title: editorFrame.settings, content: settings },
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5">
      <Breadcrumb
        label={editorFrame.breadcrumbLabel}
        items={[
          { label: editorFrame.content, href: ADMIN_PATHS.allow },
          { label: lesson.courseTitle, href: adminCoursePath(lesson.courseId) },
          { label: heading },
        ]}
      />
      <form ref={form} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-4 border-be border-border pbe-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 id={headingId} className="min-w-0 text-2xl font-semibold text-text">
              {heading}
            </h1>
            <Badge variant="status" status={status}>
              {words.statusNow[status]}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="min-w-0 flex-1 text-sm text-text-muted">
              {/* While a validation runs, and when it stopped or failed for
                  the code as it is, its result takes the validated line's
                  place, so the buttons beside keep one row. A pass leaves
                  "Validated just now" in sight and is still announced. */}
              {(headerStatus === "" || passedNow) && validatedLine}
              <span role="status" className={passedNow ? "sr-only" : undefined}>
                {headerStatus}
              </span>
              <span aria-hidden="true">{" · "}</span>
              <span className={unsaved ? "font-medium text-text" : undefined}>
                {unsaved ? editorFrame.unsaved : editorFrame.allSaved}
              </span>
            </p>
            <div className="flex shrink-0 items-center gap-3">
              {/* The preview shows the last saved version (section 7.7). */}
              <Link href={adminLessonPreviewPath(lesson.id)} variant="secondary">
                {editorFrame.preview}
              </Link>
              <ValidationActions
                state={validation}
                python={python}
                onValidate={validate}
                onStop={stopValidation}
                showStatus={false}
              />
              {status !== "published" && (
                <Button
                  variant={status === "draft" ? "secondary" : "primary"}
                  isPending={savePending && !publishing}
                  isDisabled={(busy && !savePending) || running}
                  onPress={saveAsIs}
                >
                  {savePending && !publishing
                    ? editorFrame.saving
                    : status === "draft"
                      ? editorFrame.saveDraft
                      : editorFrame.saveArchived}
                </Button>
              )}
              {status !== "archived" && (
                <Button
                  variant="primary"
                  isPending={publishing || savingPublished}
                  isDisabled={(busy && !publishing && !savingPublished) || (running && !publishing)}
                  onPress={saveAndPublish}
                >
                  {publishing
                    ? editorFrame.publishing
                    : savingPublished
                      ? editorFrame.saving
                      : editorFrame.saveAndPublish}
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* A taken address is said once, under its field. */}
        {failure !== null && failure !== words.failure.slug_taken && (
          <Notice
            kind="error"
            kindLabel={structure.errorLabel}
            announce="assertive"
            details={
              stale ? (
                <div>
                  <Button variant="secondary" onPress={() => window.location.reload()}>
                    {structure.reload}
                  </Button>
                </div>
              ) : undefined
            }
          >
            {failure}
          </Notice>
        )}
        {notPublished !== null && (
          <NotPublished
            state={notPublished.state}
            pythonFailed={notPublished.pythonFailed}
            onOpenChecklist={openChecklist}
          />
        )}
        <p role="status" className={showSaved ? "text-sm text-text-muted" : "sr-only"}>
          {!showSaved
            ? ""
            : savedNow === "published"
              ? editorFrame.published
              : editorFrame.savedDraft}
        </p>

        <Tabs
          label={editorFrame.tabsLabel}
          keepMounted
          selectedKey={tab}
          onSelectionChange={(key) => {
            if (isTab(key)) setTab(key);
          }}
          items={TABS.map((key) => ({ id: key, ...panels[key] }))}
        />
        {/* Enter in a field submits the form: it saves a draft as it is. */}
        <button type="submit" hidden tabIndex={-1} />
      </form>
    </section>
  );
}

/** Why "Save and publish" saved nothing: the failed rules, a stop, or Python. */
function NotPublished({
  state,
  pythonFailed,
  onOpenChecklist,
}: {
  state: ValidationState;
  pythonFailed: boolean;
  onOpenChecklist: () => void;
}) {
  const open = (
    <div>
      <Button variant="secondary" onPress={onOpenChecklist}>
        {editorFrame.openChecklist}
      </Button>
    </div>
  );
  if (state.kind === "stopped") {
    return (
      <Notice kind="error" kindLabel={structure.errorLabel} announce="assertive">
        {editorFrame.notPublishedStopped}
      </Notice>
    );
  }
  if (state.kind !== "done") {
    return (
      <Notice kind="error" kindLabel={structure.errorLabel} announce="assertive" details={open}>
        {pythonFailed ? editorFrame.notPublishedStart : editorFrame.notPublishedUnavailable}
      </Notice>
    );
  }
  return (
    <Notice
      kind="error"
      kindLabel={structure.errorLabel}
      announce="assertive"
      details={
        <>
          <ul className="flex list-disc flex-col gap-1 ps-5 text-text">
            {failedRules(state).map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          {open}
        </>
      }
    >
      {editorFrame.notPublished}
    </Notice>
  );
}
