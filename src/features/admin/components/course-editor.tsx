"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  type CourseField,
  type CourseFields,
  checkCourseFields,
  LEVELS,
  MAX_OUTCOMES,
  TRACKS,
} from "@/domain/admin/course-details";
import { ADMIN_PATHS } from "@/domain/admin/gate";
import type { ContentStatus } from "@/domain/admin/structure";
import { arabicLines, hasCourseTranslation } from "@/domain/admin/translation";
import {
  arabicFields,
  courseEditor as words,
  courseSettings,
  editorFrame,
  structure,
} from "@/messages/admin";
import { Badge, Breadcrumb, Button, Field, Input, Notice, Select, Switch, Tabs } from "@/ui";
import type { EditorCourse } from "../types";
import { type ChapterActions, ChapterList } from "./chapter-list";
import { outcomeLines, type SaveCourse } from "./course-details-form";
import { CourseStatusPanel, type SetCourseStatus } from "./course-status";
import { CourseTransfer, type ExportCourse, type ImportLesson } from "./course-transfer";
import { useFocusAfterCommit } from "./focus-after-commit";
import { useLeaveWarning } from "./leave-warning";
import { settle, structureFailureText } from "./structure-controls";

// The course editor (docs/spec/10-redesign-plan.md section 5.1;
// docs/spec/03-experience.md section 7.3; FR-ADM-03, FR-ADM-10,
// NFR-I18N-04): a header with the breadcrumb, the title, the status and Save,
// and four tabs. English holds the title, summary and outcomes; Arabic the
// same in Arabic, each outcome beside its English line; Chapters renames,
// moves and deletes chapters and moves lessons; Settings holds the address,
// track and level, whether a draft shows as soon on the catalog
// (docs/spec/11-arabic-and-catalog-plan.md section 5.2), the status, and
// export and import. Save sends every
// field of the English, Arabic and Settings tabs at once, over the version
// the editor loaded (FR-ADM-10). Leaving with unsaved text asks first.

export type CourseEditorProps = ChapterActions & {
  course: EditorCourse;
  saveCourse: SaveCourse;
  setStatus: SetCourseStatus;
  exportCourse: ExportCourse;
  importLesson: ImportLesson;
  /** Reads the course again. The router's refresh by default. */
  refresh?: () => void;
};

type TabKey = "english" | "arabic" | "chapters" | "settings";
const TABS: readonly TabKey[] = ["english", "arabic", "chapters", "settings"];
const isTab = (key: unknown): key is TabKey => TABS.some((tab) => tab === key);

/** `clean`, except where a field changed since `sent`: there the current value stays. */
function keepTyped<Fields extends Record<string, unknown>>(
  current: Fields,
  sent: Fields,
  clean: Fields,
): Fields {
  const next = { ...clean };
  for (const key of Object.keys(clean) as (keyof Fields)[]) {
    if (JSON.stringify(current[key]) !== JSON.stringify(sent[key])) next[key] = current[key];
  }
  return next;
}

/** The tab that holds a field, so a check can show it. */
const TAB_OF: Record<CourseField, TabKey> = {
  title: "english",
  summary: "english",
  outcome: "english",
  titleAr: "arabic",
  summaryAr: "arabic",
  outcomeAr: "arabic",
  slug: "settings",
};

type Invalid = { field: CourseField; index?: number }[];

function fieldsOf(course: EditorCourse): CourseFields {
  return {
    title: course.title,
    slug: course.slug,
    summary: course.summary,
    outcomes: outcomeLines(course.outcomes),
    titleAr: course.titleAr ?? "",
    summaryAr: course.summaryAr ?? "",
    outcomesAr: arabicLines(course.outcomesAr, MAX_OUTCOMES),
    track: course.track,
    level: course.level,
    announced: course.announced,
  };
}

const snapshot = (fields: CourseFields) => JSON.stringify(fields);

export function CourseEditor({
  course,
  saveCourse,
  setStatus,
  saveChapter,
  deleteChapter,
  reorder,
  exportCourse,
  importLesson,
  refresh,
}: CourseEditorProps) {
  const router = useRouter();
  const reread = refresh ?? (() => router.refresh());
  const params = useSearchParams();
  const asked = params.get("tab");
  const [tab, setTab] = useState<TabKey>(isTab(asked) ? asked : "english");
  // A chapter added from the tree while this course is open changes only the
  // address, so the tab it names is taken here as well as on the first render.
  const [seenAsk, setSeenAsk] = useState(params.toString());
  if (params.toString() !== seenAsk) {
    setSeenAsk(params.toString());
    if (isTab(asked)) setTab(asked);
  }
  // The version this page loaded, moved on only by this page's own saves.
  const [loadedAt, setLoadedAt] = useState(course.loadedAt);
  const [status, setStatusNow] = useState<ContentStatus>(course.status);
  const [fields, setFields] = useState<CourseFields>(() => fieldsOf(course));
  const [savedFields, setSavedFields] = useState<CourseFields>(() => fieldsOf(course));
  const saved = snapshot(savedFields);
  const [invalid, setInvalid] = useState<Invalid>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [slugTaken, setSlugTaken] = useState(false);
  const [savedNow, setSavedNow] = useState(false);
  const [pending, startTransition] = useTransition();
  const [chaptersUnsaved, setChaptersUnsaved] = useState(false);
  const editor = useRef<HTMLElement>(null);
  const focusAfterCommit = useFocusAfterCommit(editor);
  const headingId = useId();
  const outcomesHintId = useId();
  const outcomesArHintId = useId();

  // A reorder in the tree reads the course again with a newer version. When
  // what the editor loaded is unchanged, it takes the new version, so a save
  // is not refused as stale.
  const [seenVersion, setSeenVersion] = useState(course.loadedAt);
  if (course.loadedAt !== seenVersion) {
    setSeenVersion(course.loadedAt);
    if (snapshot(fieldsOf(course)) === saved && course.status === status) {
      setLoadedAt(course.loadedAt);
    }
  }

  const unsaved = snapshot(fields) !== saved;
  useLeaveWarning(unsaved || chaptersUnsaved, words.unsavedWarning);
  const onChaptersUnsaved = useCallback((value: boolean) => setChaptersUnsaved(value), []);
  const isInvalid = (field: CourseField, index?: number) =>
    invalid.some((entry) => entry.field === field && entry.index === index);
  const edit = (next: Partial<CourseFields>) => {
    setFields((current) => ({ ...current, ...next }));
    setSavedNow(false);
  };

  /** Shows a tab and moves focus to its first field marked invalid. */
  function showProblem(where: TabKey) {
    setTab(where);
    focusAfterCommit(`[data-course-tab="${where}"] [aria-invalid='true']`);
  }

  function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setFailure(null);
    setStale(false);
    setSlugTaken(false);
    setSavedNow(false);
    const checked = checkCourseFields(fields);
    if (!checked.ok) {
      setInvalid(checked.invalid);
      // The first tab, in the order they are shown, that holds a wrong field.
      const wrong = new Set(checked.invalid.map((entry) => TAB_OF[entry.field]));
      const first = TABS.find((key) => wrong.has(key));
      if (first !== undefined) showProblem(first);
      return;
    }
    setInvalid([]);
    const { details } = checked;
    const sent = fields;
    startTransition(async () => {
      const outcome = await settle(() => saveCourse({ id: course.id, loadedAt, details }));
      if (!outcome.ok) {
        if (outcome.error === "slug_taken") {
          // The Address field's own error, where the owner fixes it.
          setSlugTaken(true);
          showProblem("settings");
          return;
        }
        setStale(outcome.error === "stale");
        setFailure(structureFailureText(outcome.error));
        return;
      }
      const clean = fieldsOf({
        ...course,
        ...details,
        status,
        loadedAt,
      });
      // The fields stayed editable while the save was in flight: a field is
      // tidied only if it still holds what was sent, and anything typed
      // since is kept and called unsaved (FR-ADM-10).
      setFields((current) => keepTyped(current, sent, clean));
      setSavedFields(clean);
      setSavedNow(true);
      if (outcome.value.updatedAt !== undefined) setLoadedAt(outcome.value.updatedAt);
      reread();
    });
  }

  const english = (
    <form
      noValidate
      onSubmit={save}
      data-course-tab="english"
      className="flex max-w-prose flex-col gap-5"
    >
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
      <Field
        label={words.summaryLabel}
        help={words.summaryHint}
        value={fields.summary}
        onChange={(summary) => edit({ summary })}
        isInvalid={isInvalid("summary")}
        errorMessage={words.fieldInvalid.summary}
      >
        <Input />
      </Field>
      <fieldset aria-describedby={outcomesHintId} className="flex flex-col gap-4">
        <legend className="pbe-1 text-base font-medium text-text">{words.outcomesLabel}</legend>
        <p id={outcomesHintId} className="text-sm text-text-muted">
          {words.outcomesHint}
        </p>
        {fields.outcomes.map((line, index) => (
          <Field
            // The five lines never move, so their place is their identity.
            key={index}
            label={words.outcomeLabel(index + 1)}
            value={line}
            onChange={(value) =>
              edit({ outcomes: fields.outcomes.map((old, at) => (at === index ? value : old)) })
            }
            isInvalid={isInvalid("outcome", index)}
            errorMessage={words.fieldInvalid.outcome}
          >
            <Input />
          </Field>
        ))}
      </fieldset>
      {/* Enter in a field saves, as the header's Save does. */}
      <button type="submit" hidden tabIndex={-1} />
    </form>
  );

  const arabic = (
    <form
      noValidate
      onSubmit={save}
      data-course-tab="arabic"
      className="flex max-w-prose flex-col gap-5"
    >
      <p className="text-sm text-text-dim">{arabicFields.courseIntro}</p>
      <Field
        label={arabicFields.titleLabel}
        help={arabicFields.besideEnglish(fields.title)}
        value={fields.titleAr}
        onChange={(titleAr) => edit({ titleAr })}
        isInvalid={isInvalid("titleAr")}
        errorMessage={arabicFields.fieldInvalid.titleAr}
      >
        <Input arabic />
      </Field>
      <Field
        label={arabicFields.summaryLabel}
        help={arabicFields.besideEnglish(fields.summary)}
        value={fields.summaryAr}
        onChange={(summaryAr) => edit({ summaryAr })}
        isInvalid={isInvalid("summaryAr")}
        errorMessage={arabicFields.fieldInvalid.summaryAr}
      >
        <Input arabic />
      </Field>
      <fieldset aria-describedby={outcomesArHintId} className="flex flex-col gap-4">
        <legend className="pbe-1 text-base font-medium text-text">{words.outcomesLabel}</legend>
        <p id={outcomesArHintId} className="text-sm text-text-muted">
          {arabicFields.outcomesHint}
        </p>
        {fields.outcomesAr.map((line, index) => {
          const beside = fields.outcomes[index] ?? "";
          return (
            <Field
              key={index}
              label={arabicFields.outcomeLabel(index + 1)}
              help={
                beside.trim() === ""
                  ? arabicFields.noEnglishLine
                  : arabicFields.besideEnglish(beside)
              }
              value={line}
              onChange={(value) =>
                edit({
                  outcomesAr: fields.outcomesAr.map((old, at) => (at === index ? value : old)),
                })
              }
              isInvalid={isInvalid("outcomeAr", index)}
              errorMessage={arabicFields.fieldInvalid.outcomeAr}
            >
              <Input arabic />
            </Field>
          );
        })}
      </fieldset>
      <button type="submit" hidden tabIndex={-1} />
    </form>
  );

  const settings = (
    <div className="flex max-w-prose flex-col gap-7">
      <form noValidate onSubmit={save} data-course-tab="settings" className="flex flex-col gap-5">
        <h2 className="text-lg font-semibold text-text">{courseSettings.detailsHeading}</h2>
        <Field
          label={words.slugLabel}
          help={words.slugHint}
          value={fields.slug}
          onChange={(slug) => {
            setSlugTaken(false);
            edit({ slug });
          }}
          isInvalid={slugTaken || isInvalid("slug")}
          errorMessage={slugTaken ? structure.failure.slug_taken : words.fieldInvalid.slug}
        >
          <Input mono />
        </Field>
        <Select
          label={courseSettings.trackLabel}
          help={courseSettings.trackHint}
          value={fields.track}
          options={TRACKS.map((track) => ({ value: track, label: courseSettings.track[track] }))}
          onChange={(value) => {
            const track = TRACKS.find((one) => one === value);
            if (track !== undefined) edit({ track });
          }}
        />
        <Select
          label={courseSettings.levelLabel}
          help={courseSettings.levelHint}
          value={fields.level}
          options={LEVELS.map((level) => ({ value: level, label: courseSettings.level[level] }))}
          onChange={(value) => {
            const level = LEVELS.find((one) => one === value);
            if (level !== undefined) edit({ level });
          }}
        />
        <Switch
          label={courseSettings.announceLabel}
          help={status === "draft" ? courseSettings.announceHelp : courseSettings.announceDraftOnly}
          isSelected={fields.announced}
          isDisabled={status !== "draft"}
          onChange={(announced) => edit({ announced })}
        />
        <button type="submit" hidden tabIndex={-1} />
      </form>
      <CourseStatusPanel
        courseId={course.id}
        status={status}
        loadedAt={loadedAt}
        setStatus={setStatus}
        announced={savedFields.announced}
        onChanged={(next, updatedAt) => {
          setStatusNow(next);
          setLoadedAt(updatedAt);
          // The database stops showing a course as soon once it leaves draft.
          if (next !== "draft") {
            setFields((current) => ({ ...current, announced: false }));
            setSavedFields((current) => ({ ...current, announced: false }));
          }
          reread();
        }}
      />
      <CourseTransfer
        courseId={course.id}
        chapters={course.chapters}
        exportCourse={exportCourse}
        importLesson={importLesson}
        refresh={reread}
      />
    </div>
  );

  const chapters = (
    <ChapterList
      courseId={course.id}
      chapters={course.chapters}
      saveChapter={saveChapter}
      deleteChapter={deleteChapter}
      reorder={reorder}
      refresh={reread}
      onUnsavedChange={onChaptersUnsaved}
      initialRename={params.get("rename")}
    />
  );

  const translated = hasCourseTranslation({
    titleAr: fields.titleAr,
    summaryAr: fields.summaryAr,
  });
  const panels: Record<TabKey, { title: string; content: ReactNode }> = {
    english: { title: editorFrame.english, content: english },
    arabic: {
      title: translated ? editorFrame.arabic : editorFrame.arabicMissing,
      content: arabic,
    },
    chapters: { title: editorFrame.chapters, content: chapters },
    settings: { title: editorFrame.settings, content: settings },
  };

  return (
    <section ref={editor} aria-labelledby={headingId} className="flex flex-col gap-5">
      <Breadcrumb
        label={editorFrame.breadcrumbLabel}
        items={[{ label: editorFrame.content, href: ADMIN_PATHS.allow }, { label: course.title }]}
      />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 id={headingId} className="min-w-0 text-2xl font-semibold text-text">
            {course.title}
          </h1>
          <Badge variant="status" status={status}>
            {words.lessonStatus[status]}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <span className={unsaved ? "text-sm font-medium text-text" : "text-sm text-text-muted"}>
            {unsaved ? editorFrame.unsaved : editorFrame.allSaved}
          </span>
          <Button variant="primary" isPending={pending} onPress={() => save()}>
            {pending ? words.saving : words.save}
          </Button>
        </div>
      </div>
      {failure !== null && (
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
      {/* Kept in the page for the live region, and out of the layout while empty. */}
      {/* Text typed during the save keeps the editor unsaved, so it does not also say saved. */}
      <p role="status" className={savedNow && !unsaved ? "text-sm text-text-muted" : "sr-only"}>
        {savedNow && !unsaved ? words.saved : ""}
      </p>
      <Tabs
        label={editorFrame.courseTabsLabel}
        keepMounted
        selectedKey={tab}
        onSelectionChange={(key) => {
          if (isTab(key)) setTab(key);
        }}
        items={TABS.map((key) => ({ id: key, ...panels[key] }))}
      />
    </section>
  );
}
