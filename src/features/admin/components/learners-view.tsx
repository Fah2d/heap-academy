import type { ReactNode } from "react";
import { learners as words } from "@/messages/admin";
import { Badge, Notice } from "@/ui";
import type { LearnerCounts, LearnerCourse } from "../types";

/**
 * The Learners page for counts already read (docs/spec/10-redesign-plan.md
 * section 5.3; FR-ADM-13): per course, each lesson's completions in all and
 * in the last seven days, and the course's totals; or why there are none.
 */
export function LearnersView({
  result,
  leaderboard,
}: {
  result: LearnerCounts;
  /** The Leaderboard section (docs/spec/15-leaderboard-and-frames-plan.md section 2.7), after the counts. */
  leaderboard?: ReactNode;
}) {
  return (
    <section aria-labelledby="admin-learners" className="flex flex-col gap-5">
      <h1 id="admin-learners" className="text-xl font-semibold text-text">
        {words.title}
      </h1>
      {!result.ok ? (
        <Notice kind="error" kindLabel={words.errorLabel}>
          {words.loadFailed}
        </Notice>
      ) : result.courses.length === 0 ? (
        <p className="text-base text-text-muted">{words.empty}</p>
      ) : (
        <>
          <p className="max-w-prose text-base text-text-dim">{words.intro(result.days)}</p>
          {result.courses.map((course) => (
            <CourseCounts key={course.id} course={course} days={result.days} />
          ))}
        </>
      )}
      {leaderboard}
    </section>
  );
}

const cellBase = "border-be border-border px-3 py-2";
const cell = `${cellBase} text-start`;
const number = `${cellBase} text-end tabular-nums`;

function CourseCounts({ course, days }: { course: LearnerCourse; days: number }) {
  const lessons = course.chapters.flatMap((chapter) => chapter.lessons);
  return (
    // A heading, not a landmark: the page has one region, and a course per region would crowd it.
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-text">{course.title}</h2>
        <Badge variant="status" status={course.status}>
          {words.status[course.status]}
        </Badge>
      </div>
      {lessons.length === 0 ? (
        <p className="text-sm text-text-muted">{words.noLessons}</p>
      ) : (
        // Fixed columns line the tables of every course up with each other.
        <table className="w-full max-w-page table-fixed border-collapse text-sm text-text">
          <caption className="sr-only">{words.tableCaption(course.title)}</caption>
          <colgroup>
            <col className="w-1/2" />
            <col className="w-1/6" />
            <col className="w-1/6" />
            <col className="w-1/6" />
          </colgroup>
          <thead>
            <tr className="text-text-muted">
              <th scope="col" className={`${cell} font-medium`}>
                {words.columnLesson}
              </th>
              <th scope="col" className={`${cell} font-medium`}>
                {words.columnStatus}
              </th>
              <th scope="col" className={`${number} font-medium`}>
                {words.columnAll}
              </th>
              <th scope="col" className={`${number} font-medium`}>
                {words.columnRecent(days)}
              </th>
            </tr>
          </thead>
          {course.chapters.map((chapter, index) =>
            chapter.lessons.length === 0 ? null : (
              <tbody key={chapter.id}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={4}
                    className={`${cell} bg-surface font-medium text-text-dim`}
                  >
                    {words.chapterRow(index + 1, chapter.title)}
                  </th>
                </tr>
                {chapter.lessons.map((lesson) => (
                  <tr key={lesson.id}>
                    <th scope="row" className={`${cell} font-normal`}>
                      {lesson.title}
                    </th>
                    <td className={`${cell} text-text-dim`}>{words.status[lesson.status]}</td>
                    <td className={number}>{words.count(lesson.completions)}</td>
                    <td className={number}>{words.count(lesson.recent)}</td>
                  </tr>
                ))}
              </tbody>
            ),
          )}
          <tfoot>
            <tr>
              <th scope="row" colSpan={2} className={`${cell} font-semibold`}>
                {words.courseTotal}
              </th>
              <td className={`${number} font-semibold`}>{words.count(course.completions)}</td>
              <td className={`${number} font-semibold`}>{words.count(course.recent)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}
