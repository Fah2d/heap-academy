# WP-10.4 code review 1

- Reviewer: `code-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `e0520a72..be744ed8` (14 commits, 181 files)
- Verdict: **CHANGES REQUIRED**. Two MAJORs, several MINORs and NITs, no BLOCKER.

## Report

The database side is sound:
- `save_lesson` keeps the 14-parameter call working.
- Publishing is still backed by both the lessons trigger and the solution trigger. A Save and publish with an unvalidated solution change is still refused, because `lesson_solutions_after_write` moves `gradable_changed_at` while the save is still running.
- The delete policy is narrow, and the counts function is admin-only, security definer, with its search path pinned.
- The server works out the hash itself and refuses `publish` without a match before it touches the database.

Both MAJORs are about what the package claims compared with what it does.

**MAJOR**

- **The required integration tests against local Supabase do not exist, yet the Definition of Done says they do.** `/Users/fahad/heap-fix/.claude/worktrees/wp104/docs/reports/pull-requests/wp/10.4-admin-editor.md:238,280`
  - Plan section 5.2 says: "Each new or changed action has an integration test against local Supabase." The Done-when list repeats "integration and policy tests for every action". Handbook section 8.1 defines Integration as "Server actions against the local Supabase stack".
  - Every action test runs on `scripts/testing/fake-db`. A grep of `src` and `scripts` finds no test file that talks to the local stack. Decision 5 swaps the requirement for "fake-database action tests, pgTAP, and e2e", but the Definition of Done box is still ticked as met.
  - Two actions are not tested against a real database at all: `deleteLesson` and `exportLesson`.
    - J-15 deletes nothing, and it exports the course, not a lesson.
    - pgTAP proves the delete policy. It does not prove the action's PostgREST calls (`delete().eq("status","draft").select("id")` and the follow-up read that tells `status_not_allowed` from `not_found`, in `lesson-store.ts:319-341`).
    - The fake database replays whatever answers it is given, so a wrong filter or column name would still pass.
  - Fix: add Vitest integration tests against local Supabase for `saveLesson` (with publish), `duplicateLesson`, `deleteLesson`, `exportLesson`, `reorder({to})` and `readLearnerCounts`. Otherwise, move this to "Needs the owner" and untick the box. Section 9 lets you choose for an ambiguity, but this line is not ambiguous.

- **A published lesson can no longer be saved without running Python. This is a regression, and it is not recorded.** `src/features/admin/components/lesson-editor.tsx:1003`, `src/features/admin/server/lesson-actions.ts:48-49`
  - On a published lesson the only save is Save and publish. It validates in the browser, and the server refuses `publish` without a matching hash.
  - Before this branch, a published lesson had a plain Save. The base `e2e/admin-gallery.spec.ts:398` clicks `lessonEditor.save` on the published example. The database allows text-only edits to a published lesson without validation (trigger rule `validated_at < gradable_changed_at`).
  - Effects:
    - Fixing a typo or adding the Arabic to a live lesson, the main J-15 workflow, now costs a full validation run every time.
    - If Pyodide cannot load (network, CDN), the owner cannot change a live lesson at all. The only way out is to take it off the site, and it cannot be republished without validation either.
  - Decisions 7, 12 and 13 cover archived lessons and drafts, not this case.
  - Fix: either offer a plain Save on published lessons (text edits pass, and a code change is refused by the database with `needs_validation`), or record this as a decision with how to reverse it and put it to the owner.

**MINOR**

- **The "Validated n min ago" line can say validated when the database disagrees.** `lesson-editor.tsx:284,631-634`
  - The page seeds the line with the database's `validatedAt` plus the gradable text that was loaded, then shows "Validated" whenever the current content matches that text.
  - Example: edit the code, Save draft (`gradable_changed_at` moves), then type the original code back. The line says "Validated n min ago" while the database treats the lesson as not validated.
  - Publishing is still safe, because Save and publish validates again unless a validation from this session covers the content. Only the line is wrong.
  - Fix: after a save, take `validated` from the server's answer, not from comparing text.

- **Picking up the newer version after a reorder depends on the order of JSON keys and on the form's whitespace.** `lesson-editor.tsx:176-181,295-301`
  - `snapshot(fieldsOf(lesson)) === saved` compares `JSON.stringify` output.
  - The server returns test cases in parser key order (`… hint, name_ar, hint_ar`). The editor adds `hint_ar` before `name_ar` if the owner types them in that order. Also, `clean` keeps whitespace-only Arabic instructions, which are stored as null.
  - In either case the editor never takes the newer version after a tree reorder, and the next save is refused as stale.
  - Fix: compare the normalized draft (`checkLessonFields` output with test cases put through `parseTestCases`), not the raw form.

- **A course save drops text typed while it was in flight.** `src/features/admin/components/course-editor.tsx:192-198`
  - `setFields(clean)` replaces every field and marks it saved. The lesson editor protects against exactly this (its test "keeps text typed while a save is in flight"), and the course editor does not.
  - This goes against FR-ADM-10's "never lost silently".
  - Fix: tidy only the fields that still hold what was sent, as `lesson-editor.tsx` does in `store`.

- **Dragging a course or a chapter is not tested.** `content-tree.tsx:287,366`
  - Only the lesson path is tested (`content-tree.test.tsx:154,168`, and J-15). If the `courseId` and `id` in the chapter input were swapped, or the course list were built from shown courses instead of all of them, no test would fail.
  - Fix: one keyboard-move test each for courses (with an archived course hidden) and for chapters.

- **The archive questions do not name what leaves the site.** `src/messages/admin.ts:142-143,313-314`
  - Section 5.2 says the ConfirmDialog "names what disappears from the site". The bodies say "this lesson" and "the course and its lessons" with no title, while Delete does pass the title (`deleteBody(lesson.title)`).
  - Fix: pass the title, and for a course the number of its published lessons.

- **The editor detects a stale save by comparing message text.** `lesson-editor.tsx:626,889`
  - `failure === words.failure.stale` and the same check for `slug_taken` test the display string, not the error code. Two failures with the same wording, or a copy change, would break the Reload offer.
  - Fix: keep the error code in state and work out the text when rendering.

- **Each lesson editor load counts completions for every lesson.** `src/features/admin/server/lessons.ts:131`
  - `lesson_completion_counts()` groups the whole `completions` table just to find one lesson's number. That is acceptable now, and it grows with every learner.
  - Fix: a `p_lesson_id` filter later, or a note.

- **The description is not committed and claims a review that had not finished.** `docs/reports/pull-requests/wp/10.4-admin-editor.md` is untracked (`git status`: `??`). It already says "built, verified, and reviewed" and "Every reviewer blocker is fixed". Section 9 counts the work finished only when the description is committed.

**NIT**

- `lesson-editor.tsx` header: the `" · "` separator, and the `","` in `content-tree.tsx` lesson rows, are inline literals. They are decorative or screen-reader punctuation, but the rule is no literals.
- A copy keeps the original's title, so the tree shows three identical "Say hello" rows (J-15 ends this way). Only the address tells them apart, and the tree does not show addresses.
- `content-tree.tsx` uses a native checkbox and a hand-rolled expand button. They are accessible, but they are the only controls in the dashboard that are not primitives.
- `useState(now)` with `Date.now` renders "Validated n min ago" on the server and again in the browser. Near a minute boundary the two can differ and cause a hydration warning.

**Checked and sound**

- **`save_lesson`**
  - The translation shape is refused before any write (`22023`). A missing key or JSON null clears its column.
  - The `updated_at` conflict check covers status races, because a status move changes `updated_at`.
  - Refused calls change nothing (pgTAP asserts it).
- **Delete**
  - The policy plus `.eq("status","draft")`. Postgres 18 `23001` and earlier `23503` both map to `has_completions`.
  - `completions` is the only foreign key to lessons that restricts deletes; `lesson_solutions` cascades.
  - Undoing an import still works, because the new row is a draft.
- **Duplicate**: done as an import of the lesson's own file, so the Arabic, the test case `name_ar`/`hint_ar`, the solution, the wrong answers and the XP are copied. The copy is a draft, `validated_at` is null, and `copySlug` plus `freeSlug` give `-copy`, then `-copy-2`.
- **Drop position**: `placeAmongShown` keeps hidden items in place. The tree and `move` sort the same way (courses by position then title; chapters and lessons by position then id).
- **Hints**: Arabic hints are aligned to English by place, and an Arabic line beside an empty English line is refused. This settles the `hints_ar` drift constraint from WP-10.3.
- **Guards and types**: every new layout and page runs `requireAdminStage("allow")`, and `guard-coverage.test.ts` checks it. Database types were regenerated. No physical CSS was added.
- **Attribution**: one author and committer (فهد) on all 14 commits, with no AI credit.

**What I ran**

- `git log --format=fuller e0520a72..HEAD` piped through a grep for claude, anthropic, co-authored and generated: no matches.
- I searched the diff for added `eslint-disable`, `ts-ignore`, `ts-expect-error`, `TODO`, `FIXME`, `stylelint-disable`, `.skip`, `.only` and retries: none. The new `test.setTimeout(360_000)` in J-15 is a new long journey, in line with existing ones (`j8` 240 s, `admin-gate` 180 s), not a raised limit.
- `pnpm vitest run src/features/admin src/domain/admin src/grader/test-case-list.test.ts src/ui/primitives`: 59 files, 696 tests passed.
- `pnpm tsc --noEmit`: exit 0.
- I counted the pgTAP assertions in `16_admin_editor.test.sql`: 41, matching `plan(41)`.

**What I did not check**

- `pnpm verify` as a whole, `pnpm test:db` and `pnpm test:e2e`. You said they had been run; I did not run them again.
- The screenshots, the Delivery Gate report and the design. This was not a design review.
- Drag on touch, and nested `DndContext` with a real pointer on courses and chapters.
- `admin-state-gallery.tsx` and `lesson-rows.tsx` line by line.

## What was done

- MAJOR, integration tests against local Supabase: partly done, the rest is for the owner.
  - J-15 now runs the single-lesson Export JSON and Delete against the local stack. Every new or changed action now runs against local Supabase in the `stack` e2e project: `saveLesson` with publish (J-15, J-13, J-8), `duplicateLesson`, `deleteLesson`, `exportLesson`, `reorder` with `to` (drag and keyboard), `saveCourse` and `saveChapter` with Arabic, `createLesson` from the tree, `readContentTree` and `readLearnerCounts` (J-15).
  - No Vitest suite against the local stack exists in the repository yet. Building one needs an `aal2` admin session outside a browser, which is outside this package. That is under "Needs the owner" and "Deviations", and the Definition of Done line is no longer ticked as met.
- MAJOR, a published lesson could not be saved without Python: fixed in da039e10.
  - Save and publish on a published lesson whose gradable content is what the database holds as validated now saves as it is (no `publish`, no run of Python), and the database keeps the lesson published.
  - A code change still validates first.
  - Tests: "saves a published lesson whose code is still the validated code without running Python" and "validates a published lesson again once its code changed". The first failed before the fix.
- MINOR, the validated line after a save: fixed in da039e10. After a save that changed the gradable content without a matching validation, the line says not validated, unless this page's own passing run still covers that content. The test "says not validated once a code change was saved, even when the code is typed back" failed before the fix.
- MINOR, the reorder pickup compares raw JSON: not done. The two cases need the owner to type `hint_ar` before `name_ar`, or whitespace-only Arabic instructions; the result is a stale refusal with Reload, never lost work. Listed under "Risks".
- MINOR, a course save dropped text typed while it ran: fixed in da039e10. A field is tidied only if it still holds what was sent. The test "keeps text typed while a save is in flight" failed before the fix.
- MINOR, course and chapter drags untested: added keyboard-move tests for a course, with an archived course hidden (`to: 2`), and for a chapter.
- MINOR, the archive questions do not name the item: not done. The question opens in that item's own editor, under its title. Listed in the pull request.
- MINOR, stale and slug-taken detected by message text: not done. Both strings are unique in `words.failure`; a copy change that made two equal would break it. Listed under "Risks".
- MINOR, counting every lesson's completions on each editor load: not done. Recorded for later as a `p_lesson_id` filter.
- MINOR, the description: now committed, and it no longer claims a finished review before this one.
- NITs: the `" · "` and `","` separators kept (punctuation, not words); the copies' identical titles are decision 24 (the address tells them apart, set on Settings); the native checkbox and expand button kept (they pass axe and are 44 px); the minute-boundary hydration difference not changed.
