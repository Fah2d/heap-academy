# WP-10.4 code review 2

- Reviewer: `code-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `be744ed8..ce955740` (5 commits, 97 files). These are the fixes for code review 1 and security review 1.
- Verdict: **CHANGES REQUIRED**. No BLOCKER, two MAJORs, five MINORs, six NITs.

## Report

CHANGES REQUIRED

Most of the fixes are correct:
- The security review's sweeps now include `/admin/learners` and `/admin/courses/new`.
- `keepTyped` keeps text typed while a course save is in flight.
- The validated line now follows the server's `validated` answer.
- J-15 runs the single-lesson Export JSON and Delete against the stack.
- The new `saveAndPublish` path is safe on the database side. `lessons_before_write` compares `starter_code`, `gradable_tests(tests)` and the solution flag. `lesson_solutions_after_write` returns early when the solution and wrong answers are unchanged. So a text-only save of a published lesson with `p_validated = false` keeps it published, and a gradable change is still refused with `lesson_not_validated`.

The two MAJORs are about that new path. It has no "saving" state, and the gallery cannot show it. The pull request description, which describes the path, is not finished and contradicts the repository.

**MAJOR**

- **The new path for saving a published lesson has no saving state. The gallery example that should show it uses a state that cannot happen in the real app.** `src/features/admin/components/lesson-editor.tsx:606-621,1073-1079`, `src/features/admin/components/admin-state-gallery.tsx:109,726-728`
  - The new path calls `startSave` without `setPublishing(true)`. On a published lesson the only header button is Save and publish (the other button is hidden by `status !== "published"`). It renders with `isPending={publishing}` (false) and `isDisabled={(busy && !publishing) || …}` (true), labelled `editorFrame.saveAndPublish`.
  - **Failure scenario:** the owner fixes a typo in a live lesson and presses Save and publish on a slow connection. The button turns grey and keeps its label. No "Saving" or "Publishing" text and no pending indicator appear until the answer arrives. `docs/spec/03-experience.md` section 8 lists "saving" as a required state for the lesson editor.
  - The gallery cannot catch this. `gallery-lesson-published` is `{ ...sampleLesson, status: "published" }` with `validatedAt: null`. The database trigger forbids that combination for a published lesson, so `stored.validated` is false and the example takes the validation path.
    - `e2e/admin-gallery.spec.ts:469-475` therefore still sees "Publishing".
    - `admin-lesson-pending-1280.png` shows a pending state that a real owner no longer sees for a text edit.
  - The description's Delivery Gate line "R-27 … missing state: NO" and the Definition of Done box "Every state of every changed view exists" are ticked against this.
  - **Fix:**
    - Give the path a pending state, for example `isPending={publishing || savePending}` with `editorFrame.saving` as the label while a plain save is in flight.
    - Give the gallery's published lesson a `validatedAt`.
    - Add a component test that asserts the pending label while `save` is unresolved, and capture the screen again.

- **The pull request description is untracked, has unfilled placeholders, and its evidence predates the fixes.** `docs/reports/pull-requests/wp/10.4-admin-editor.md:3,40-48,85,87-99,212,305`
  - **Untracked, against a written claim.** `git status` shows `?? docs/reports/pull-requests/wp/10.4-admin-editor.md`, and `git log --all -- <file>` returns nothing. Code review 1's "What was done" says "the description: now committed". That is not true today. Plan section 9 counts the work finished only when the description is committed, and `CLAUDE.md` rule 1 forbids claiming what has not happened.
  - **Placeholders.** `FINAL_RUN_PLACEHOLDER` (line 85) and `REVIEWS_PLACEHOLDER` (line 212) are still in the text.
  - **Stale `pnpm verify` output.** The description pastes `Tests 3274 passed (3274)`, the count from before the fixes (security review 1 reported the same figure). My run today printed `Tests 3282 passed (3282)`.
  - **Stale e2e run.** The run with 356 passed came before the new J-15 steps and before the new gallery test for the tree and Learners states.
  - **J-15 steps.** The 11-step list (lines 87-99) leaves out the new steps: single-lesson export and Delete. "Deviations" (line 281) cites them.
  - **Failure scenario:** the owner merges on a description whose test counts and e2e run do not match the code merged, with two literal placeholder tokens in the pull request.
  - **Fix:**
    - Run `pnpm verify` and the e2e command again on `ce955740`, and paste the real output.
    - Replace both placeholders.
    - Add the export and delete steps to the J-15 list.
    - Commit the file.
    - Correct "now committed" in code review 1's "What was done", or make it true.

**MINOR**

- **The new path skips rule 1 ("complete"), so a live lesson can be saved with blank instructions.** `lesson-editor.tsx:606-610`, `src/domain/admin/lesson-details.ts:38`
  - `checkLessonFields` accepts any `instructionsMd` up to the limit (`z.string().max(...)`).
  - The database constraint `lessons_published_complete` only requires `char_length(instructions_md) >= 1`.
  - `validateLesson` refuses whitespace (`basics.instructionsMd.trim() === ""`). Before this fix, that rule always ran on Save and publish.
  - **Failure scenario:** the owner clears the instructions of a published lesson, leaves a space or a newline, and presses Save and publish. Instructions are not in `gradableText`, so the shortcut applies. Nothing runs, the database accepts three spaces, and learners get an empty instructions pane on a live lesson.
  - **Fix:** take the shortcut only when `validateLesson({ title, slug, instructionsMd, testCaseCount }, undefined)[0].state === "passed"`. That function is pure and runs no Python. Otherwise fall through to the validation path, which refuses with the rule named.

- **The plan's written rule changed without being listed as a deviation or put to the owner.** Description decision 27; plan `10-redesign-plan.md` section 5.2.
  - Section 5.2 says Save and publish "Runs validation in the browser; on pass calls `saveLesson` with the validation hash and status `published`".
  - The new path does neither. The choice is reasonable, and decision 27 gives the way to reverse it. But section 9's decision list is for ambiguities, and this row is not ambiguous.
  - It is missing from "Deviations from the plan or the spec" and from "Owner actions now due". Owner item 3 (the section 7 spec change) does not mention it either.
  - **Failure scenario:** the owner reads section 5.2 and the "Deviations" list, finds nothing, and does not learn that Save and publish sometimes validates nothing.
  - **Fix:** add a Deviations line and fold it into owner item 3.

- **The tree's scroll effect jumps when a course is expanded, and probably misses the new copy it was written for.** `src/features/admin/components/content-tree.tsx:106-117`
  - The effect depends on `[pathname, expanded, showArchived]`.
  - **Jump.** The owner is on a lesson near the top of a long tree, scrolls the list down, and expands a course at the bottom. `expanded` changes and the effect runs. The current row is above the list's top, so `scrollTop` drops to bring it back, and the course just expanded scrolls out of view. This repeats with every expand while the current item is out of view.
  - **Missed copy** (from reading the code; not run). Duplicate calls `leaveFor` → `open(path)` then `reread()`. Nothing in `src/features/admin/server` calls `revalidatePath`. The push re-renders only the page segment below `ContentLayout`, so the commit that changes `pathname` still holds the old tree. That tree has no `aria-current` row, and the effect returns early.
    - When `router.refresh()` brings the copy, `tree` is not a dependency. `expanded` does not change either, because the course is already in it. So the effect does not run again, and the copy at the end of a long chapter stays below the edge. That is the case the code comment names.
  - The unit test (`content-tree.test.tsx`, "scrolls the open item into the list's view when it is below the edge") checks only the row present at mount and the below-edge branch. The `row.top < box.top` branch and the arrival case are untested.
  - **Fix:**
    - Key the effect on the current item's ID and whether it is rendered. For example, depend on `selected?.id` and a flag for "found in `courses`", not on `expanded` or `showArchived`.
    - Add a test that rerenders with a tree that newly contains the current lesson, and one where expanding another course leaves `scrollTop` alone.

- **The new primitive variants have no primitive tests.** `src/ui/primitives/link.tsx:20,52-53`, `src/ui/primitives/notice.tsx:13,39`
  - `Link variant="secondary"` and `Notice details` were added with no change to `link.test.tsx` or `notice.test.tsx`. WP-10.1's Done-when says "every primitive has its states and roles tested".
  - `details` is covered only indirectly, by the lesson editor test that checks the alert contains the list.
  - **Failure scenario:** a later edit renders `details` outside the live region, or drops it when `announce` is unset. No primitive test fails.
  - **Fix:** in `notice.test.tsx`, test that `details` renders inside the box with and without `announce`. In `link.test.tsx`, test that the `secondary` variant renders a link with the target-size classes.

- **The test double's save answers `validated: false` to a successful publish, which the server never does.** `lesson-editor.test.tsx:117,187-193`
  - `SAVED` is `{ …, validated: false }` and is returned unchanged when `input.publish === true`. The server returns `validated: true` whenever a publish succeeds (`lesson-actions.ts:50,62`).
  - After a test publish, `stored.validated` becomes false, which cannot happen in the app. A test that publishes and then saves a text edit would take the validation path, while the real app takes the new path.
  - **Fix:** return `validated: input.publish === true` from the default double.

**NIT**

- `lesson-editor.tsx:1155`: the notice picks "could not start" or "could not run" from the current `python` state, not the state at the time of the refusal. After the owner presses Try again, `python` goes to `loading` or `ready`, and the open notice changes to "Python could not run the programs … Try again in a moment." Store the reason with `notPublished`.
- `course-editor.tsx:215-217`: when `keepTyped` keeps newer text, `setSavedNow(true)` still shows "Details saved." beside "Unsaved changes". The lesson editor hides its saved line while unsaved (`showSaved = savedNow !== null && !unsaved`). Use the same rule here.
- `e2e/j15-admin-edits-content-journey.spec.ts:374-386`: after Delete, the order check cannot tell which copy was deleted, because both copies are titled "Say hello". If the action deleted `-copy` instead of `-copy-2`, the list would be identical. Open the remaining copy and assert the address `say-hello-copy`.
- `e2e/screens.ts:79-101`: the window walk now runs for every package's full-page captures, not only the dashboard's. It also never scrolls inner containers. Say so in the comment, or limit it to captures that need it.
- `course-list.tsx:79`: the line was edited and still uses physical `border-b`. `learners-view.tsx` uses `border-be`.
- The gallery title `treeRefusing` says "changed meanwhile", but the example refuses with `cannot_move`, and the tree shows only the generic `moveFailed`.

**Checked and sound**

- **The new `saveAndPublish` path against the database.**
  - `stored.validated = lesson.validatedAt !== null` matches the database: `lessons_before_write` sets `validated_at := null` on any change outside a validating save.
  - The comparison is between `gradableText(sentContent(prepared))`, the tidied code, and the loaded gradable text. A mismatch only falls back to validating, which is the safe direction.
  - `gradableText` leaves out exactly `name_ar` and `hint_ar`, as `private.gradable_tests` does.
  - Without `publish`, `p_status` is not sent, so the status is kept.
  - The two new tests catch the two likely mistakes: dropping the shortcut (`checkProgram` must not run) and dropping the gradable comparison (`checkProgram` 3 times, `publish: true`).
- **The validated line.**
  - Writing `||` for `&&` in `stillValidated` would fail "says not validated once a code change was saved, even when the code is typed back".
  - A passing run from this session that covers the content keeps the line. That matches decision 16: Save and publish would then send that run's hash.
- **`keepTyped`.** It compares each field between the value sent and the current value, so an outcome list edited in flight is kept whole. The test checks both the kept text and "Unsaved changes".
- **"Open the checklist".** The heading gets `tabIndex={-1}`, the button selects Code and tests, and focus moves to the heading through `CSS.escape`. The test asserts both. The rule list now sits inside the assertive notice, and the test asserts that too.
- **`LearnersPage` and `LearnersView`.**
  - The guard is still awaited before the session client and the read (`learners-page.tsx:12-13`), and `guard-coverage.test.ts` still lists the page.
  - `LearnersView` imports no server code, so the gallery can use it.
- **Layout.**
  - `data-content-shell` has no remaining references.
  - `data-dashboard-shell` lets every dashboard page use the full width, which keeps the header in place.
  - The `min-h-0 flex-1` chain makes only the list scroll at `xl`, and below `xl` the panel grows as before. Only logical properties were added (`-me-2`, `pe-2`, `border-be-0`).
- **Disclosure chevron.** `[[aria-expanded=true]>&]` matches only the span's own button, so a nested disclosure no longer takes its parent's rotation.
- **Gate sweeps.** `/admin/learners` is in `admin-gate.spec.ts`, `admin-gate-journey.spec.ts` and the canary, and `/admin/courses/new` is in both J-12 lists.
- **J-15 additions.** `openTreeLink` waits for the link's own `href`, so copies with the same title are told apart. The lesson export checks the file name, the slug and the title, and Delete checks its question.
- **Size comment.** The comment in `structure-input.ts` now matches the 8 KiB limit.
- **Attribution.** One author and committer (فهد) on all 5 commits, with no AI credit.

**What I ran**

- `pnpm verify`: exit 0. It printed `check-messages: 283 keys match.`, `Test Files 193 passed (193)` and `Tests 3282 passed (3282)`.
- `pnpm vitest run src/features/admin src/ui/primitives`: `Test Files 53 passed (53)`, `Tests 623 passed (623)`.
- `git log --format=fuller be744ed8..ce955740` through a grep for claude, anthropic, co-authored and generated: no match (grep exit 1). Author and committer: `5 فهد | فهد`.
- `git diff be744ed8..ce955740` through a grep for added `eslint-disable`, `ts-ignore`, `ts-expect-error`, `TODO`, `FIXME`, `stylelint-disable`, `.skip(`, `.only(`, `retries` and `setTimeout(`: none.
- `git status` and `git log --all` on the description file: untracked, never committed.
- I read the lesson trigger and `gradable_tests` in `20261204010000_arabic_content.sql`, `lesson_solutions_after_write` in `20261120120200_content.sql`, and `saveLesson` in `lesson-actions.ts` and `lesson-store.ts`.

**What I did not check**

- `pnpm test:db` and `pnpm test:e2e`, including J-15 after the new steps and the new gallery test. Not run.
- That each fix's test failed before the fix, as the description claims. I did not check out the earlier code, because this review is read-only.
- The Next.js render order after Duplicate (push, then refresh) that the scroll finding relies on. It comes from reading the code, not from a run.
- The 73 changed and new screenshots and the design. This was not a design review.
- `admin-state-gallery.tsx` beyond the new tree and Learners examples and the `renderSample` change.

## What was done

- MAJOR, the published save has no pending state: fixed in 70140931.
  - While a published lesson saves without validating, Save and publish is pending and says "Saving".
  - The gallery's published example has a validation date, as the database requires of a published lesson, so it takes the same way and `admin-lesson-pending` shows "Saving".
  - Test: "says Saving on Save and publish while a published lesson saves without validating". The save answers at the end of the test. A save that never answered left a React transition pending, and two later tests in the file failed.
- MAJOR, the description: finished and committed with this round. It has fresh `pnpm verify`, database and e2e output from the final head, no placeholders, and the export and delete steps in the J-15 list. Code review 1's "now committed" was written before the commit. It is true once this round is committed, which is the commit that pushes.
- MINOR, rule 1 skipped by the shortcut: fixed. The shortcut runs only when `validateLesson`'s rule 1 passes. Test: "validates a published lesson whose instructions were cleared, and saves nothing" (blank instructions are refused with the rule named, and nothing is saved).
- MINOR, the plan rule changed without a deviation: listed under "Deviations" and in "Needs the owner".
- MINOR, the tree's scroll effect: fixed. It is keyed on the open item's ID and on whether the tree holds it. There are tests for opening another course and for a copy that arrives in a tree read again; the first fails with the old dependencies.
- MINOR, primitive tests: `notice.test.tsx` checks that `details` sits inside the box, with and without `announce`. `link.test.tsx` checks the `secondary` variant's target size and classes.
- MINOR, the test double: it answers `validated: true` to a publish, as the server does.
- NIT, the notice reading the current Python state: the reason is stored with the refusal.
- NIT, "Details saved." beside "Unsaved changes": the course editor hides its saved line while unsaved, as the lesson editor does.
- NIT, J-15 cannot tell which copy was deleted: J-15 opens the copy that is left and checks its address, `say-hello-copy`.
- NIT, the page walk's comment: it now says every package's full-page captures are walked, and inner panes are not.
- NIT: `course-list.tsx` uses `border-be`.
- NIT, the gallery title "changed meanwhile": the tree now says so for `cannot_move` (`moveStale`).
