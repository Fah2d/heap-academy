import { createSessionClient } from "@/infrastructure/db/session-client";
import { learners as words } from "@/messages/admin";
import { Badge, Notice } from "@/ui";
import { readLearnerCounts } from "../server/courses";
import { requireAdminStage } from "../server/gate";
import type { LearnerCourse } from "../types";

/**
 * `/admin/learners` (docs/spec/10-redesign-plan.md section 5.3; FR-ADM-13):
 * per course, each lesson's completions in all and in the last seven days,
 * and the course's totals. The counts come from the database's admin-only
 * function, read through the admin's own session.
 */
export async function LearnersPage() {
  await requireAdminStage("allow");
  const result = await readLearnerCounts(await createSessionClient("read-only"));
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
    </section>
  );
}

const cell = "border-be border-border px-3 py-2 text-start";
const number = `${cell} text-end tabular-nums`;

function CourseCounts({ course, days }: { course: LearnerCourse; days: number }) {
  const headingId = `learners-${course.id}`;
  const lessons = course.chapters.flatMap((chapter) => chapter.lessons);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={headingId} className="text-lg font-semibold text-text">
          {course.title}
        </h2>
        <Badge variant="status" status={course.status}>
          {words.status[course.status]}
        </Badge>
      </div>
      {lessons.length === 0 ? (
        <p className="text-sm text-text-muted">{words.noLessons}</p>
      ) : (
        <table className="w-full border-collapse text-sm text-text">
          <caption className="sr-only">{words.tableCaption(course.title)}</caption>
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
    </section>
  );
}
