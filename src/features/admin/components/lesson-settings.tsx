"use client";

import { useId, useState, useTransition } from "react";
import type { ContentStatus } from "@/domain/admin/structure";
import { lessonSettings as words, structure } from "@/messages/admin";
import { Button, ConfirmDialog, Notice } from "@/ui";
import type { AdminAction, MoveDirection, ReorderInput } from "../types";
import { saveFile } from "./course-transfer";
import { MoveButtons, settle } from "./structure-controls";

// The tools in a lesson's Settings tab (docs/spec/10-redesign-plan.md
// sections 5.1 and 5.2; FR-ADM-03, FR-ADM-09, FR-ADM-12): its place in the
// chapter with Move up and Move down, the way to reorder without dragging;
// Duplicate, which makes a draft copy and opens it; Export JSON; and Delete,
// offered only for a draft no learner completed. Duplicate and Export use
// the lesson as it was last saved.

export type LessonSettingsActions = {
  reorder: AdminAction<ReorderInput, null>;
  duplicateLesson: AdminAction<{ id: string }, { id: string; slug: string }>;
  exportLesson: AdminAction<{ id: string }, { fileName: string; text: string }>;
  deleteLesson: AdminAction<{ id: string }, null>;
};

export type LessonSettingsProps = LessonSettingsActions & {
  lesson: {
    id: string;
    title: string;
    /** The saved address, which the Delete question names: a copy keeps its original's title. */
    slug: string;
    chapterId: string;
    status: ContentStatus;
    completions: number;
    place: { index: number; count: number };
  };
  /** The editor holds changes that are not saved: a move would be refused as stale. */
  unsaved: boolean;
  /** Reads the lesson and the tree again after a move. */
  refresh: () => void;
  /** Asks before a copy opens over unsaved changes; true to go on. */
  mayLeave: () => boolean;
  /** Opens the copy. */
  onDuplicated: (id: string) => void;
  /** Leaves the deleted lesson. */
  onDeleted: () => void;
  /** The browser's download by default. */
  download?: (fileName: string, text: string) => void;
};

const failureText = (error: string) =>
  Object.hasOwn(words.failure, error)
    ? words.failure[error as keyof typeof words.failure]
    : words.failure.unavailable;

type Busy = "move" | "duplicate" | "export" | "delete" | null;

export function LessonSettings({
  lesson,
  unsaved,
  reorder,
  duplicateLesson,
  exportLesson,
  deleteLesson,
  refresh,
  mayLeave,
  onDuplicated,
  onDeleted,
  download = saveFile,
}: LessonSettingsProps) {
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [pending, startTransition] = useTransition();
  const working = pending ? busy : null;
  // Groups, not landmarks: the dashboard has one main landmark.
  const ids = { place: useId(), tools: useId(), delete: useId() };

  function run<Value>(
    kind: Exclude<Busy, null>,
    call: () => Promise<{ ok: true; value: Value } | { ok: false; error: string }>,
    then: (value: Value) => void,
  ) {
    setFailure(null);
    setDone("");
    setBusy(kind);
    startTransition(async () => {
      const outcome = await settle(call);
      if (!outcome.ok) {
        setFailure(failureText(outcome.error));
        return;
      }
      then(outcome.value);
    });
  }

  function move(direction: MoveDirection) {
    if (unsaved) {
      setFailure(words.moveUnsaved);
      return;
    }
    run(
      "move",
      () => reorder({ kind: "lesson", chapterId: lesson.chapterId, id: lesson.id, direction }),
      () => {
        setDone(words.moved);
        refresh();
      },
    );
  }

  const deletable = lesson.status === "draft" && lesson.completions === 0;
  return (
    <div className="flex max-w-prose flex-col gap-7">
      {failure !== null && (
        <Notice kind="error" kindLabel={structure.errorLabel} announce="assertive">
          {failure}
        </Notice>
      )}
      <p role="status" className={done === "" ? "sr-only" : "text-sm text-text-muted"}>
        {done}
      </p>

      <div role="group" aria-labelledby={ids.place} className="flex flex-col gap-3">
        <h2 id={ids.place} className="text-lg font-semibold text-text">
          {words.placeHeading}
        </h2>
        <p className="text-sm text-text-muted">
          {words.place(lesson.place.index, lesson.place.count)}
        </p>
        <MoveButtons
          name={lesson.title}
          itemId={lesson.id}
          isFirst={lesson.place.index === 0}
          isLast={lesson.place.index >= lesson.place.count - 1}
          isPending={working === "move"}
          onMove={move}
        />
      </div>

      <div role="group" aria-labelledby={ids.tools} className="flex flex-col gap-3">
        <h2 id={ids.tools} className="text-lg font-semibold text-text">
          {words.toolsHeading}
        </h2>
        <p className="text-sm text-text-muted">{words.duplicateExplain}</p>
        <p className="text-sm text-text-muted">{words.exportExplain}</p>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            isPending={working === "duplicate"}
            onPress={() =>
              mayLeave() &&
              run(
                "duplicate",
                () => duplicateLesson({ id: lesson.id }),
                (copy) => onDuplicated(copy.id),
              )
            }
          >
            {working === "duplicate" ? words.duplicating : words.duplicate}
          </Button>
          <Button
            variant="secondary"
            isPending={working === "export"}
            onPress={() =>
              run(
                "export",
                () => exportLesson({ id: lesson.id }),
                (file) => {
                  download(file.fileName, file.text);
                  setDone(words.exported(file.fileName));
                },
              )
            }
          >
            {working === "export" ? words.exporting : words.exportLesson}
          </Button>
        </div>
      </div>

      {deletable && (
        <div role="group" aria-labelledby={ids.delete} className="flex flex-col gap-3">
          <h2 id={ids.delete} className="text-lg font-semibold text-text">
            {words.deleteHeading}
          </h2>
          <p className="text-sm text-text-muted">{words.deleteExplain}</p>
          <div>
            <ConfirmDialog
              title={words.deleteTitle}
              body={words.deleteBody(lesson.title, lesson.slug)}
              confirmLabel={words.delete}
              cancelLabel={words.cancel}
              destructive
              onConfirm={() =>
                run(
                  "delete",
                  () => deleteLesson({ id: lesson.id }),
                  () => onDeleted(),
                )
              }
              trigger={
                <Button variant="destructive" isPending={working === "delete"}>
                  {working === "delete" ? words.deleting : words.delete}
                </Button>
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
