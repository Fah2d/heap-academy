"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { adminLessonPath } from "@/domain/admin/gate";
import { courseEditor, structure } from "@/messages/admin";
import { Link, Notice } from "@/ui";
import type { AdminAction, EditorChapter, MoveDirection, ReorderInput } from "../types";
import { focusMoved, MoveButtons, settle, structureFailureText } from "./structure-controls";

// A chapter's lessons in the course editor (docs/spec/03-experience.md
// section 7.3, FR-ADM-03): each opens its editor, moves up or down with the
// keyboard, and shows its number, how many learners completed it (FR-ADM-13)
// and its status. Lessons are added from the content tree.

export type CreateLessonInput = { courseId: string; chapterId: string; title: string };
export type LessonRowActions = {
  reorder: AdminAction<ReorderInput, null>;
};

export function LessonRows({
  chapter,
  chapterNumber,
  reorder,
  refresh,
}: {
  chapter: EditorChapter;
  /** The chapter's place, from 1, for the lesson numbers learners see. */
  chapterNumber: number;
  reorder: LessonRowActions["reorder"];
  refresh: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const [pending, startTransition] = useTransition();
  const list = useRef<HTMLOListElement>(null);
  const lastMove = useRef<{ id: string; direction: MoveDirection } | null>(null);

  useEffect(() => {
    if (lastMove.current !== null) {
      focusMoved(list.current, lastMove.current.id, lastMove.current.direction);
      lastMove.current = null;
    }
  }, [chapter.lessons]);

  function onMove(id: string, direction: MoveDirection) {
    setFailure(null);
    setDone("");
    startTransition(async () => {
      const outcome = await settle(() =>
        reorder({ kind: "lesson", chapterId: chapter.id, id, direction }),
      );
      if (!outcome.ok) {
        setFailure(structureFailureText(outcome.error));
        return;
      }
      lastMove.current = { id, direction };
      setDone(structure.moved);
      refresh();
    });
  }

  if (chapter.lessons.length === 0) {
    return <p className="text-sm text-text-muted">{courseEditor.chapterLessonsEmpty}</p>;
  }
  const last = chapter.lessons.length - 1;
  return (
    <div className="flex flex-col gap-3">
      <ol
        ref={list}
        aria-label={courseEditor.chapterLessonsLabel(chapter.title)}
        className="flex flex-col text-sm text-text"
      >
        {chapter.lessons.map((lesson, index) => (
          <li
            key={lesson.id}
            className="flex flex-wrap items-center gap-3 border-b border-border py-2"
          >
            <span className="font-mono text-text-muted">
              {courseEditor.lessonNumber(chapterNumber, index + 1)}
            </span>
            <span className="flex-1">
              <Link href={adminLessonPath(lesson.id)} variant="inline">
                {lesson.title}
              </Link>
            </span>
            <span className="text-text-muted tabular-nums">
              {courseEditor.completions(lesson.completions)}
            </span>
            <span className="text-text-muted">{courseEditor.lessonStatus[lesson.status]}</span>
            <MoveButtons
              name={lesson.title}
              itemId={lesson.id}
              isFirst={index === 0}
              isLast={index === last}
              isPending={pending}
              onMove={(direction) => onMove(lesson.id, direction)}
            />
          </li>
        ))}
      </ol>
      {failure !== null && (
        <Notice kind="error" kindLabel={structure.errorLabel} announce="assertive">
          {failure}
        </Notice>
      )}
      <p role="status" className="sr-only">
        {done}
      </p>
    </div>
  );
}
