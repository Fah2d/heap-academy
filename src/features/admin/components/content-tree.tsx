"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef, useState, useTransition } from "react";
import { ADMIN_NEW_COURSE_PATH, adminCoursePath, adminLessonPath } from "@/domain/admin/gate";
import { type ContentStatus, placeAmongShown } from "@/domain/admin/structure";
import { contentTree as words } from "@/messages/admin";
import { Badge, Button, Notice } from "@/ui";
import { Add, ChevronDown, ChevronRight } from "@/ui/icons";
import type {
  ActionOutcome,
  AdminAction,
  ContentTree as Tree,
  ReorderInput,
  TreeChapter,
  TreeCourse,
  TreeLesson,
} from "../types";
import type { SaveChapterInput } from "./chapter-list";
import { confirmLeavingUnsaved } from "./leave-warning";
import type { CreateLessonInput } from "./lesson-rows";
import { SortableList } from "./sortable-list";
import { settle } from "./structure-controls";

// The content tree, the dashboard's left pane (docs/spec/10-redesign-plan.md
// section 5.1; FR-ADM-03, FR-ADM-04): every course with its status, its
// chapters numbered with their lesson counts, and each lesson with a status
// dot and, for a draft or an archived lesson, its status in words, so status
// is never color alone. Courses, chapters and lessons are dragged into a new
// order inside their parent, with a pointer or the keyboard; the editors'
// Move up and Move down are the way without dragging. "Course" opens the new
// course form; "Chapter" and "Lesson" create a draft with a default title and
// open it. Archived courses and lessons are hidden until "Show archived".

export type ContentTreeProps = {
  tree: Tree;
  reorder: AdminAction<ReorderInput, null>;
  saveChapter: AdminAction<SaveChapterInput, { id: string }>;
  createLesson: AdminAction<CreateLessonInput, { id: string }>;
  /** Reads the tree again after a change. The router's refresh by default. */
  refresh?: () => void;
  /** Opens another page. The router's push by default. */
  navigate?: (href: string) => void;
};

/** What the address names: the course or lesson being edited. */
function selection(pathname: string): { kind: "course" | "lesson"; id: string } | null {
  const match = /^\/admin\/(courses|lessons)\/([^/]+)$/.exec(pathname);
  if (match === null || match[2] === undefined || match[2] === "new") return null;
  return { kind: match[1] === "courses" ? "course" : "lesson", id: decodeURIComponent(match[2]) };
}

const dotTone: Record<ContentStatus, string> = {
  published: "bg-success",
  draft: "bg-warn",
  archived: "bg-text-faint",
};

/** The current item: the 2 px amber bar on its inline start, weight 600 (DESIGN.md section 2). */
const rowLink = (current: boolean) =>
  [
    "flex min-h-target min-w-0 flex-1 items-center gap-2 border-s-(length:--marker-width) ps-2 text-sm underline-offset-(--link-underline-offset) hover:underline",
    current ? "border-accent font-semibold text-text" : "border-transparent text-text-muted",
  ].join(" ");

export function ContentTree({
  tree,
  reorder,
  saveChapter,
  createLesson,
  refresh,
  navigate,
}: ContentTreeProps) {
  const router = useRouter();
  const reread = refresh ?? (() => router.refresh());
  const open = navigate ?? ((href: string) => router.push(href));
  const pathname = usePathname();
  const selected = selection(pathname);
  const [showArchived, setShowArchived] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const [pending, startTransition] = useTransition();
  const treeId = useId();

  const courses = tree.ok ? tree.courses : [];
  const courseOf = (id: string) =>
    selected?.kind === "course"
      ? selected.id === id
      : courses
          .find((course) => course.id === id)
          ?.chapters.some((chapter) => chapter.lessons.some((l) => l.id === selected?.id)) === true;
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(courses.filter((course) => courseOf(course.id)).map((course) => course.id)),
  );
  // Opening an item elsewhere, such as a new lesson, opens its course here.
  const selectedCourse = courses.find((course) => courseOf(course.id))?.id;
  const [openedFor, setOpenedFor] = useState(selectedCourse);
  if (selectedCourse !== openedFor) {
    setOpenedFor(selectedCourse);
    if (selectedCourse !== undefined && !expanded.has(selectedCourse)) {
      setExpanded(new Set([...expanded, selectedCourse]));
    }
  }

  // The current item is scrolled into the list's view when it opens, or when
  // the tree read again first holds it, such as a new copy at the end of a
  // long chapter. Opening another course or showing archived items leaves
  // the list where the owner put it.
  const scroller = useRef<HTMLDivElement>(null);
  const selectedId = selected?.id;
  const selectedInTree = courses.some(
    (course) =>
      course.id === selectedId ||
      course.chapters.some((chapter) => chapter.lessons.some((l) => l.id === selectedId)),
  );
  useEffect(() => {
    const list = scroller.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (list === null || list === undefined || current === null || current === undefined) return;
    const box = list.getBoundingClientRect();
    const row = current.getBoundingClientRect();
    if (row.top < box.top) list.scrollTop -= box.top - row.top;
    else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom;
  }, [selectedId, selectedInTree]);

  const shown = <Item extends { status: ContentStatus }>(items: readonly Item[]) =>
    showArchived ? items : items.filter((item) => item.status !== "archived");

  /** Saves a drop; the list puts its order back when this answers false. */
  async function move(
    input: (to: number) => ReorderInput,
    whole: readonly string[],
    id: string,
    order: readonly string[],
  ): Promise<boolean> {
    setFailure(null);
    setDone("");
    const to = placeAmongShown(whole, order, id);
    if (to === undefined) return false;
    const outcome = await settle(() => reorder(input(to)));
    if (!outcome.ok) {
      setFailure(outcome.error === "cannot_move" ? words.moveStale : words.moveFailed);
      return false;
    }
    setDone(words.moved);
    reread();
    return true;
  }

  /** Adds a draft and opens it, after asking about unsaved changes in the editor. */
  function add(
    failed: string,
    change: () => Promise<ActionOutcome<{ id: string }>>,
    href: (id: string) => string,
  ) {
    if (!confirmLeavingUnsaved()) return;
    setFailure(null);
    startTransition(async () => {
      const outcome = await settle(change);
      if (!outcome.ok) {
        setFailure(failed);
        return;
      }
      open(href(outcome.value.id));
      reread();
    });
  }

  const lessonRow = (lesson: TreeLesson, handle: ReactNode) => {
    const current = selected?.kind === "lesson" && selected.id === lesson.id;
    return (
      <div className="flex items-center gap-1">
        {handle}
        <NextLink
          href={adminLessonPath(lesson.id)}
          aria-current={current ? "page" : undefined}
          className={rowLink(current)}
        >
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 rounded-pill ${dotTone[lesson.status]}`}
          />
          <span className="min-w-0 truncate">{lesson.title}</span>
          {lesson.status === "published" ? (
            <span className="sr-only">{`, ${words.status.published}`}</span>
          ) : (
            <span className="shrink-0 text-2xs text-text-faint">
              <span className="sr-only">,</span> {words.status[lesson.status]}
            </span>
          )}
        </NextLink>
      </div>
    );
  };

  const chapterRow = (
    course: TreeCourse,
    chapter: TreeChapter,
    number: number,
    handle: ReactNode,
  ) => {
    const lessons = shown(chapter.lessons);
    return (
      <div className="flex flex-col gap-1 pbe-2">
        <div className="flex items-center gap-1">
          {handle}
          <NextLink
            href={`${adminCoursePath(course.id)}?tab=chapters`}
            className="flex min-h-target min-w-0 flex-1 items-center gap-2 ps-2 text-sm font-medium text-text underline-offset-(--link-underline-offset) hover:underline"
          >
            <span className="min-w-0 truncate">{words.chapterLine(number, chapter.title)}</span>
            <span className="shrink-0 text-2xs font-normal text-text-faint tabular-nums">
              {words.lessonCount(chapter.lessons.length)}
            </span>
          </NextLink>
        </div>
        <div className="ps-6">
          {lessons.length === 0 ? (
            <p className="ps-3 text-xs text-text-faint">{words.noLessons}</p>
          ) : (
            <SortableList
              items={lessons}
              disabled={pending}
              className="flex flex-col"
              onMove={(id, _to, order) =>
                move(
                  (to) => ({ kind: "lesson", chapterId: chapter.id, id, to }),
                  chapter.lessons.map((lesson) => lesson.id),
                  id,
                  order,
                )
              }
              renderItem={lessonRow}
            />
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-label={words.addLessonLabel(chapter.title)}
            isPending={pending}
            onPress={() =>
              add(
                words.addLessonFailed,
                () =>
                  createLesson({
                    courseId: course.id,
                    chapterId: chapter.id,
                    title: words.newLessonTitle,
                  }),
                adminLessonPath,
              )
            }
          >
            <Add size={16} aria-hidden="true" />
            {words.addLesson}
          </Button>
        </div>
      </div>
    );
  };

  const courseRow = (course: TreeCourse, handle: ReactNode) => {
    const current = selected?.kind === "course" && selected.id === course.id;
    const isOpen = expanded.has(course.id);
    const panelId = `${treeId}-${course.id}`;
    return (
      // The last course leaves its line to the Show archived row under the list.
      <div className="flex flex-col gap-1 border-be border-border pbe-2 [li:last-child>&]:border-be-0">
        <div className="flex items-center gap-1">
          {handle}
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={panelId}
            aria-label={words.showCourse(course.title)}
            onClick={() =>
              setExpanded((now) => {
                const next = new Set(now);
                if (next.has(course.id)) next.delete(course.id);
                else next.add(course.id);
                return next;
              })
            }
            className="inline-flex size-target shrink-0 items-center justify-center rounded-control text-text-faint transition-colors hover:bg-surface-2 hover:text-text"
          >
            {isOpen ? (
              <ChevronDown size={16} aria-hidden="true" />
            ) : (
              <ChevronRight size={16} aria-hidden="true" className="rtl:-scale-x-100" />
            )}
          </button>
          <NextLink
            href={adminCoursePath(course.id)}
            aria-current={current ? "page" : undefined}
            className={rowLink(current)}
          >
            <span className="min-w-0 truncate">{course.title}</span>
          </NextLink>
          <Badge variant="status" status={course.status}>
            {words.status[course.status]}
          </Badge>
        </div>
        <div id={panelId} hidden={!isOpen} className="ps-6">
          {course.chapters.length === 0 ? (
            <p className="ps-3 text-xs text-text-faint">{words.noChapters}</p>
          ) : (
            <SortableList
              items={course.chapters}
              disabled={pending}
              className="flex flex-col gap-1"
              onMove={(id, _to, order) =>
                move(
                  (to) => ({ kind: "chapter", courseId: course.id, id, to }),
                  course.chapters.map((chapter) => chapter.id),
                  id,
                  order,
                )
              }
              renderItem={(chapter, chapterHandle) =>
                chapterRow(
                  course,
                  chapter,
                  course.chapters.findIndex((one) => one.id === chapter.id) + 1,
                  chapterHandle,
                )
              }
            />
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-label={words.addChapterLabel(course.title)}
            isPending={pending}
            onPress={() =>
              add(
                words.addChapterFailed,
                () =>
                  saveChapter({
                    courseId: course.id,
                    title: words.newChapterTitle,
                    summary: "",
                    titleAr: null,
                    summaryAr: null,
                  }),
                (id) =>
                  `${adminCoursePath(course.id)}?tab=chapters&rename=${encodeURIComponent(id)}`,
              )
            }
          >
            <Add size={16} aria-hidden="true" />
            {words.addChapter}
          </Button>
        </div>
      </div>
    );
  };

  const visibleCourses = shown(courses);
  return (
    <nav aria-label={words.label} className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-text">{words.heading}</h2>
        <NextLink
          href={ADMIN_NEW_COURSE_PATH}
          aria-label={words.addCourseLabel}
          className="inline-flex min-h-target items-center gap-1 rounded-control px-2 text-sm font-medium text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          <Add size={16} aria-hidden="true" />
          {words.addCourse}
        </NextLink>
      </div>
      {failure !== null && (
        <Notice kind="error" kindLabel={words.errorLabel} announce="assertive">
          {failure}
        </Notice>
      )}
      <p role="status" className="sr-only">
        {done}
      </p>
      {!tree.ok ? (
        <Notice kind="error" kindLabel={words.errorLabel}>
          {words.loadFailed}
        </Notice>
      ) : visibleCourses.length === 0 ? (
        <p className="text-sm text-text-muted">{words.empty}</p>
      ) : (
        <div
          ref={scroller}
          className="-me-2 min-h-0 flex-1 overflow-y-auto border-bs border-border pe-2 pbs-2"
        >
          <SortableList
            items={visibleCourses}
            disabled={pending}
            className="flex flex-col gap-2"
            onMove={(id, _to, order) =>
              move(
                (to) => ({ kind: "course", id, to }),
                courses.map((course) => course.id),
                id,
                order,
              )
            }
            renderItem={courseRow}
          />
        </div>
      )}
      <div className="border-bs border-border pbs-3">
        {/* The label is part of the target, so the whole line is 44 px tall. */}
        <label className="inline-flex min-h-target items-center gap-2 text-sm text-text-muted">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(event) => setShowArchived(event.currentTarget.checked)}
            className="size-4 accent-accent"
          />
          {words.showArchived}
        </label>
      </div>
    </nav>
  );
}
