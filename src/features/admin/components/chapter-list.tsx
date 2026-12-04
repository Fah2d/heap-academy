"use client";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { trimmedText } from "@/domain/admin/course-details";
import { optionalText } from "@/domain/admin/translation";
import { arabicFields, courseEditor as words, structure } from "@/messages/admin";
import { Button, ConfirmDialog, Field, Input, Notice } from "@/ui";
import type { ActionOutcome, AdminAction, EditorChapter, MoveDirection } from "../types";
import { LessonRows, type LessonRowActions } from "./lesson-rows";
import { focusMoved, MoveButtons, settle, structureFailureText } from "./structure-controls";

// The Chapters tab of the course editor (docs/spec/10-redesign-plan.md
// section 5.1; docs/spec/03-experience.md section 7.3; FR-ADM-03): its
// chapters in order, each with its lessons in order, their status and
// completions; Move up and Move down, the way to reorder without dragging;
// rename, in English and Arabic; and delete an empty chapter. Chapters and
// lessons are added from the content tree. Each change is saved at once, and
// the list is read again from the database. A rename names the version it
// loaded and is refused when the chapter is newer (FR-ADM-10). Typed text
// that is not saved yet is reported to the editor, which asks before leaving.

type ChapterText = {
  title: string;
  summary: string;
  titleAr: string | null;
  summaryAr: string | null;
};

export type SaveChapterInput =
  | ({ courseId: string } & ChapterText)
  | ({ courseId: string; id: string; loadedAt: string } & ChapterText);

export type ChapterActions = LessonRowActions & {
  saveChapter: AdminAction<SaveChapterInput, { id: string }>;
  deleteChapter: AdminAction<{ id: string }, null>;
};

export type ChapterListProps = ChapterActions & {
  courseId: string;
  chapters: EditorChapter[];
  /** Reads the course again after a change. */
  refresh: () => void;
  /** Whether a chapter form holds text that is not saved. */
  onUnsavedChange?: (unsaved: boolean) => void;
  /** A chapter whose rename form opens at once: one just added from the tree. */
  initialRename?: string | null;
};

/** The limits of docs/spec/04-content-system.md section 1.2, as the server checks them. */
const TITLE = trimmedText(1, 60);
const SUMMARY = trimmedText(0, 140);
const TITLE_AR = optionalText(60);
const SUMMARY_AR = optionalText(140);
const within = (text: string, limit: { safeParse: (value: string) => { success: boolean } }) =>
  limit.safeParse(text).success;

type ChapterFormProps = {
  initial: { title: string; summary: string; titleAr: string; summaryAr: string };
  titleLabel: string;
  summaryLabel: string;
  titleArLabel: string;
  summaryArLabel: string;
  submitLabel: string;
  pendingLabel: string;
  pending: boolean;
  /** Focus the title field when the form appears (a rename). */
  focusOnOpen?: boolean;
  onSubmit: (values: ChapterText) => Promise<boolean>;
  onCancel?: () => void;
  /** This form's name in the reports of unsaved text. */
  formKey: string;
  onUnsavedChange: (formKey: string, unsaved: boolean) => void;
};

/** The title and summary of a chapter, for a new chapter and for a rename. */
function ChapterForm({
  initial,
  titleLabel,
  summaryLabel,
  titleArLabel,
  summaryArLabel,
  submitLabel,
  pendingLabel,
  pending,
  focusOnOpen = false,
  onSubmit,
  onCancel,
  formKey,
  onUnsavedChange,
}: ChapterFormProps) {
  const [title, setTitle] = useState(initial.title);
  const [summary, setSummary] = useState(initial.summary);
  const [titleAr, setTitleAr] = useState(initial.titleAr);
  const [summaryAr, setSummaryAr] = useState(initial.summaryAr);
  const [invalid, setInvalid] = useState<"title" | "summary" | "titleAr" | "summaryAr" | null>(
    null,
  );
  const form = useRef<HTMLFormElement>(null);
  const titleField = () => form.current?.querySelector<HTMLInputElement>("input");

  const unsaved =
    title !== initial.title ||
    summary !== initial.summary ||
    titleAr !== initial.titleAr ||
    summaryAr !== initial.summaryAr;
  useEffect(() => {
    onUnsavedChange(formKey, unsaved);
  }, [formKey, unsaved, onUnsavedChange]);
  // A form that goes away holds nothing.
  useEffect(() => () => onUnsavedChange(formKey, false), [formKey, onUnsavedChange]);

  useEffect(() => {
    if (focusOnOpen) titleField()?.focus();
  }, [focusOnOpen]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const wrong = !within(title, TITLE)
      ? "title"
      : !within(summary, SUMMARY)
        ? "summary"
        : !within(titleAr, TITLE_AR)
          ? "titleAr"
          : !within(summaryAr, SUMMARY_AR)
            ? "summaryAr"
            : null;
    setInvalid(wrong);
    if (wrong !== null) {
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLInputElement>("input[aria-invalid='true']")?.focus(),
      );
      return;
    }
    const arabic = (text: string) => (text.trim() === "" ? null : text.trim());
    void onSubmit({
      title: title.trim(),
      summary: summary.trim(),
      titleAr: arabic(titleAr),
      summaryAr: arabic(summaryAr),
    });
  }

  return (
    <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-4">
      <Field
        label={titleLabel}
        value={title}
        onChange={setTitle}
        isInvalid={invalid === "title"}
        errorMessage={words.chapterTitleInvalid}
      >
        <Input />
      </Field>
      <Field
        label={summaryLabel}
        help={words.summaryHint}
        value={summary}
        onChange={setSummary}
        isInvalid={invalid === "summary"}
        errorMessage={words.fieldInvalid.summary}
      >
        <Input />
      </Field>
      <Field
        label={titleArLabel}
        value={titleAr}
        onChange={setTitleAr}
        isInvalid={invalid === "titleAr"}
        errorMessage={arabicFields.fieldInvalid.titleAr}
      >
        <Input arabic />
      </Field>
      <Field
        label={summaryArLabel}
        value={summaryAr}
        onChange={setSummaryAr}
        isInvalid={invalid === "summaryAr"}
        errorMessage={arabicFields.fieldInvalid.summaryAr}
      >
        <Input arabic />
      </Field>
      <div className="flex gap-3">
        <Button type="submit" variant="secondary" isPending={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        {onCancel !== undefined && (
          <Button variant="secondary" onPress={onCancel} isPending={pending}>
            {words.cancel}
          </Button>
        )}
      </div>
    </form>
  );
}

export function ChapterList({
  courseId,
  chapters,
  saveChapter,
  deleteChapter,
  reorder,
  refresh,
  onUnsavedChange,
  initialRename = null,
}: ChapterListProps) {
  const [failure, setFailure] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [done, setDone] = useState<string>("");
  const [renaming, setRenaming] = useState<string | null>(
    chapters.some((chapter) => chapter.id === initialRename) ? initialRename : null,
  );
  // A second chapter added from the tree while the list is open names a new
  // chapter to rename, and the list stays mounted.
  const [seenRename, setSeenRename] = useState(initialRename);
  if (
    initialRename !== null &&
    initialRename !== seenRename &&
    chapters.some((chapter) => chapter.id === initialRename)
  ) {
    setSeenRename(initialRename);
    setRenaming(initialRename);
  }
  const [pending, startTransition] = useTransition();
  const list = useRef<HTMLOListElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const courseChaptersId = useId();
  const lastMove = useRef<{ id: string; direction: MoveDirection } | null>(null);
  // After a rename closes, focus goes back to that chapter's Rename button.
  const renameClosed = useRef<string | null>(null);
  const [unsavedForms, setUnsavedForms] = useState<ReadonlySet<string>>(new Set());
  // Stable, so a form's effect runs only when its own text changes.
  const reportUnsaved = useCallback((formKey: string, unsaved: boolean) => {
    setUnsavedForms((current) => {
      if (current.has(formKey) === unsaved) return current;
      const next = new Set(current);
      if (unsaved) next.add(formKey);
      else next.delete(formKey);
      return next;
    });
  }, []);
  const anyUnsaved = unsavedForms.size > 0;
  useEffect(() => {
    onUnsavedChange?.(anyUnsaved);
  }, [anyUnsaved, onUnsavedChange]);

  useEffect(() => {
    if (lastMove.current !== null) {
      focusMoved(list.current, lastMove.current.id, lastMove.current.direction);
      lastMove.current = null;
    }
  }, [chapters]);

  useEffect(() => {
    if (renaming !== null || renameClosed.current === null) return;
    list.current
      ?.querySelector<HTMLButtonElement>(`[data-rename="${renameClosed.current}"]`)
      ?.focus();
    renameClosed.current = null;
  }, [renaming, chapters]);

  function closeRename(id: string) {
    renameClosed.current = id;
    setRenaming(null);
  }

  /** Runs one change and reads the course again; true when it was saved. */
  function run<Value>(
    change: () => Promise<ActionOutcome<Value>>,
    success: string,
    beforeRefresh?: () => void,
  ) {
    setFailure(null);
    setStale(false);
    setDone("");
    return new Promise<boolean>((resolve) => {
      startTransition(async () => {
        const outcome = await settle(change);
        if (!outcome.ok) {
          setStale(outcome.error === "stale");
          setFailure(structureFailureText(outcome.error));
          resolve(false);
          return;
        }
        setDone(success);
        beforeRefresh?.();
        refresh();
        resolve(true);
      });
    });
  }

  function onMove(id: string, direction: MoveDirection) {
    void run(
      () => reorder({ kind: "chapter", courseId, id, direction }),
      structure.moved,
      () => {
        lastMove.current = { id, direction };
      },
    );
  }

  const last = chapters.length - 1;
  return (
    <div
      role="group"
      aria-labelledby={courseChaptersId}
      className="flex max-w-prose flex-col gap-5"
    >
      <h2
        ref={heading}
        id={courseChaptersId}
        tabIndex={-1}
        className="text-lg font-semibold text-text"
      >
        {words.chaptersHeading}
      </h2>
      {failure !== null && (
        <div className="flex flex-col gap-3">
          <Notice kind="error" kindLabel={structure.errorLabel} announce="assertive">
            {failure}
          </Notice>
          {stale && (
            <div>
              <Button variant="secondary" onPress={() => window.location.reload()}>
                {structure.reload}
              </Button>
            </div>
          )}
        </div>
      )}
      <p role="status" className="sr-only">
        {done}
      </p>
      {chapters.length === 0 ? (
        <p className="text-base text-text-muted">{words.chaptersEmpty}</p>
      ) : (
        <ol ref={list} className="flex flex-col gap-4">
          {chapters.map((chapter, index) => (
            <li
              key={chapter.id}
              className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-4"
            >
              {renaming === chapter.id ? (
                <>
                  {/* The form replaces the visible title; the heading stays
                      for the outline, so the lesson headings below it keep
                      their level. */}
                  <h3 className="sr-only">{chapter.title}</h3>
                  <ChapterForm
                    initial={{
                      title: chapter.title,
                      summary: chapter.summary,
                      titleAr: chapter.titleAr ?? "",
                      summaryAr: chapter.summaryAr ?? "",
                    }}
                    titleLabel={words.renameTitleLabel(chapter.title)}
                    summaryLabel={words.renameSummaryLabel(chapter.title)}
                    titleArLabel={arabicFields.chapterTitleLabel(chapter.title)}
                    summaryArLabel={arabicFields.chapterSummaryLabel(chapter.title)}
                    submitLabel={words.saveChapter}
                    pendingLabel={words.savingChapter}
                    pending={pending}
                    focusOnOpen
                    formKey={`rename:${chapter.id}`}
                    onUnsavedChange={reportUnsaved}
                    onSubmit={async (values) => {
                      const saved = await run(
                        () =>
                          saveChapter({
                            courseId,
                            id: chapter.id,
                            loadedAt: chapter.loadedAt,
                            ...values,
                          }),
                        words.chapterSaved,
                      );
                      if (saved) closeRename(chapter.id);
                      return saved;
                    }}
                    onCancel={() => closeRename(chapter.id)}
                  />
                </>
              ) : (
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-sm text-text-muted">
                    {words.chapterNumber(index + 1)}
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-base font-semibold text-text">{chapter.title}</h3>
                    {chapter.summary !== "" && (
                      <p className="text-sm text-text-muted">{chapter.summary}</p>
                    )}
                  </div>
                </div>
              )}
              <LessonRows
                chapter={chapter}
                chapterNumber={index + 1}
                reorder={reorder}
                refresh={refresh}
              />
              <div className="flex flex-wrap items-center gap-3">
                <MoveButtons
                  name={chapter.title}
                  itemId={chapter.id}
                  isFirst={index === 0}
                  isLast={index === last}
                  isPending={pending}
                  onMove={(direction) => onMove(chapter.id, direction)}
                />
                {renaming !== chapter.id && (
                  <Button
                    variant="secondary"
                    aria-label={words.renameChapter(chapter.title)}
                    data-rename={chapter.id}
                    isPending={pending}
                    onPress={() => setRenaming(chapter.id)}
                  >
                    {words.rename}
                  </Button>
                )}
                {chapter.lessons.length === 0 && (
                  <ConfirmDialog
                    title={words.deleteConfirmTitle}
                    body={words.deleteConfirmBody(chapter.title)}
                    confirmLabel={words.deleteConfirm}
                    cancelLabel={words.cancel}
                    destructive
                    onConfirm={() => {
                      // The chapter's row goes, so focus moves to the heading.
                      void run(
                        () => deleteChapter({ id: chapter.id }),
                        words.chapterDeleted,
                        () => heading.current?.focus(),
                      );
                    }}
                    trigger={
                      <Button
                        variant="destructive"
                        aria-label={words.deleteChapter(chapter.title)}
                        isPending={pending}
                      >
                        {words.deleteShort}
                      </Button>
                    }
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
