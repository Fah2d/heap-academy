# WP-10.4 design review 2

- Reviewer: `design-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `be744ed8..ce955740` (the fixes for review 1)
- Verdict: **CHANGES REQUIRED**. No BLOCKER, three MAJORs, five MINORs, six NITs.

## Report

Most of review 1 is properly fixed, and the screenshots show it:
- The wrong-answer line numbers line up.
- "Show archived" and "+ Course" stay pinned.
- The Learners header no longer moves.
- The refused Save and publish now holds its rule list and a way to the checklist.
- The course list no longer wraps.
- The nested chevron turns the right way.
- The Learners columns line up across courses.
- Preview is now a secondary button.
- The three wrong-state screens were taken again, and the missing states have screens.

Three problems keep this from approval:
1. The pull request says every finding was fixed, and that the rest are listed in it. Neither is true.
2. The new tree scroll fights the owner.
3. The header row wrap that was left open is worse in the real app than the gallery shows.

**MAJOR 1. The pull request misreports what happened to review 1.**
- Files: `docs/reports/pull-requests/wp/10.4-admin-editor.md:150` and `:204`; `docs/reports/reviews/WP-10.4/design-review-1.md` "What was done", items 8, 9, 14, 15.
- Line 150 says "The design review found more, all fixed in `da039e10`." Four MINORs (8, 9, 14, 15) and NIT 17 were not fixed.
- "What was done" says items 8, 9, 14 and 15 are "Listed in the pull request". They are not. No section of the PR (Decisions, Deviations, Risks, Needs the owner) mentions them.
- C-4's note (`:204`) says "the defects it named are fixed". Review 1 named the header row wrap in `admin-validate-python-loading` (MINOR 8). That screenshot still shows it.
- I am not grading this a BLOCKER. The condition I set for C-4 in review 1 was MAJORs 2 and 3 and MINOR 7, and those are met. But the text over-claims (CLAUDE.md rule 1).
- Fix:
  - Add a "Design review items not done" list to the PR: 8, 9, 14, 15 and NIT 17, each with the reason and the decision the owner is asked to make.
  - Change line 150 to say "most".
  - Make C-4's note name what is still open.

**MAJOR 2. The tree jumps back to the open item whenever any course is opened or "Show archived" is ticked.**
- File: `src/features/admin/components/content-tree.tsx:109-117`.
- The scroll effect runs again on `[pathname, expanded, showArchived]`. Take a long tree with the open lesson low in the list. The owner scrolls up and opens another course's chevron. Its chapters push the open row below the edge, so the effect scrolls the list down again, and the course he just opened slides up and out of view. "Show archived" does the same.
- I found this by reading the code; I did not run it. The unit test (`content-tree.test.tsx`, "scrolls the open item into the list's view") covers only the first render.
- Fix:
  - Scroll only when the selected item changes: compare against the last scrolled path in a ref, or key the effect on `pathname` plus the one-time auto-open of `selectedCourse`.
  - Add a test: scroll the list to the top, open another course, and check that `scrollTop` did not change.

**MAJOR 3. The header action row still wraps, and the gallery hides how often it will in the app.** This is review 1's MINOR 8 again, raised on new evidence.
- Screenshots: `admin-validate-python-loading`, `admin-validation-failed`, `admin-publish-refused-rule`, `admin-lesson-published`.
- What you see:
  - `admin-validate-python-loading`: the whole button row drops under the status line.
  - `admin-validation-failed`: "Validation finished. 1 rule failed." sits between Validate and Save draft.
- Why it is worse in the app:
  - The gallery draws the editor 1056 px wide. In the app the editor pane is about 844 px (x=404 to 1248).
  - In `admin-lesson-published`, a real-app screenshot, the row already fills the full 844 px without a Save draft button.
  - A draft after a Validate adds Save draft, about 100 px, to that row, so it must wrap. This is worked out from the widths; no screenshot shows it.
- The same row contradicts itself:
  - `admin-publish-refused-rule` and `admin-publish-refused-python` say "All changes saved" in the status line, and "Nothing was saved or published" in the notice under it.
  - `admin-publish-refused-rule` also shows "Not validated since the last change" beside "Validation finished. 1 rule failed."
- Fix:
  - Keep the buttons fixed at the inline end. Put the validation result on the status line in place of "Not validated…" (review 1, MINOR 8).
  - Draw the gallery's editor examples at the pane's width, or take one real-app screenshot of a draft right after Validate.

**MINOR 4. The tree's scrolling list shows a cut-off row and no edge.**
- Screenshot: `admin-tree-archived` (y≈240–252). File: `content-tree.tsx:461`.
- After the scroll into view, a sliver of the first course row (its badge's bottom outline and a stray mark) shows under the "Courses" heading. Nothing tells the owner that the list scrolls, so it reads as a rendering fault.
- DESIGN.md section 6 rules out shadows and fades, so the cue has to be a border.
- Fix: give the scroller a `border-bs` (always, or once `scrollTop > 0`), and scroll by whole rows (`scroll-padding`, or `scrollIntoView({ block: "nearest" })` with row snapping).

**MINOR 5. The tree state screens are not at the tree's width.**
- Screenshots: `admin-tree-moving`, `admin-tree-move-refused`, `admin-tree-add-refused`, `admin-tree-failed`, `admin-tree-empty`. File: `admin-state-gallery.tsx:463-492`.
- The gallery draws the tree 1056 px wide, so the "Published" badge sits 700 px from its title and each notice fits on one line. In the 300–340 px pane the notices wrap to three or four lines above the list. The owner sees that, and no screenshot does.
- Fix: put the gallery's tree examples in a box of the pane's width on `--bg-deep` (the first column of `--content-columns`), then take the screens again.

**MINOR 6. The Arabic gallery preview does not match the text typed beside it.**
- Screenshot: `admin-lesson-arabic`. File: `admin-state-gallery.tsx:125-143`.
- The field holds "## اسأل" and "اطبع \`Hello\`.". The preview, labelled "Exactly as learners will see it.", shows "اسأل ثم أجب" and "اطبع input() على سطر واحد.". The right-to-left fix itself is correct.
- Fix: make the gallery's Arabic instructions the source of `samplePreviewAr` (or type that source in the test), so the input and the preview agree.

**MINOR 7. Actions that belong to a notice are now placed three different ways (RHYTHM 1).**
- "Open the checklist" sits inside its Notice, through the new `details` slot (`lesson-editor.tsx:1123-1170`).
- "Reload the page" sits under the stale notice, outside it (`lesson-editor.tsx:1092-1098`, `admin-lesson-stale`). The course editor's stale notice is the same.
- "Try again" sits under the "Python could not start" notice in the checklist, outside it (`admin-validate-python-failed`).
- Fix: use `details` for Reload and Try again as well.

**MINOR 8. The tree's refusal messages, now visible for the first time, do not say what failed or what to do (section 9).**
- File: `src/messages/admin.ts:535-536`.
- `addFailed` ("It could not be added right now…", `admin-tree-add-refused`): "It" names nothing. The owner pressed "+ Lesson" (or "+ Chapter"). Make it a function of the kind: "The lesson could not be added right now. Try again in a minute."
- `moveFailed` for `cannot_move` (the content changed elsewhere) says what happened but not what to do. Pressing again on an out-of-date tree fails again. Add "Reload the page to see the latest order." for that case.

**MINOR 9. Decision 27 departs from plan section 5.2 but is not listed as a deviation.**
- Files: PR decision 27; `lesson-editor.tsx:599-622`.
- Plan 5.2 says Save and publish "Runs validation in the browser". Section 7.6 says "On a published lesson, Save does the same: it validates, then saves."
- The new fast path saves a published lesson with no Python run when the gradable content is unchanged. The reasoning is sound, but it is a change to the plan, and the owner should see it as one.
- Fix: list it under "Deviations from the plan or the spec" and add it to "Needs the owner".

**NIT 10.** "Courses" now appears twice on `/admin`: once as the tree heading and once as the page `h1` (`admin-dashboard`, `admin-courses`). Review 1's NIT 16 caused this. Either accept it, or change one of the two.

**NIT 11.** The `secondary` link variant (`src/ui/primitives/link.tsx:52-53`) lacks the 1 px press shift that DESIGN.md section 4.5 gives the secondary button. Add `active:translate-y-(--press-shift)` so Preview behaves like the buttons beside it.

**NIT 12.** Learners now uses the frame's full width, so the 50% lesson column (`learners-view.tsx:56`) puts the counts about 600 px from their lesson names (`admin-learners`). Cap the tables' width (for example `max-w-page`) and leave the frame wide, so the header still does not move.

**NIT 13.** `admin.ts:580` says "Try again in a moment". Every other refusal says "in a minute".

**NIT 14.** `admin-lesson-delete-question`: the chapter now has three lessons called "Say hello" (Duplicate copies the title, as the plan says). The question names only the title. Adding the address (`say-hello-copy-2`) would remove the doubt before an action that cannot be undone.

**NIT 15.** There is no screenshot of `/admin` with no course. The tree ("No courses yet. Add the first one.") and the course list ("There are no courses yet. Start with New course…") would say it twice, with two add controls. Section 7.2 asks for one statement of what to do first.

**Fixed and checked against the screenshots:**
- Review 1 MAJOR 2, the line numbers: `admin-validation-failed`, `-passed`, `admin-validate-python-loading` and `-python-failed` all show numbers aligned with their lines. The cause the implementer measured is accepted but not checked independently (see "Not verified").
- MAJOR 3, the tree cutting off:
  - "+ Course" and "Show archived" stay in sight.
  - The open item is in view in `admin-lesson-settings-copy` and `admin-tree-archived`.
  - The double line under the last course is gone.
  - New problems: MAJOR 2 and MINOR 4.
- MAJOR 4, the moving header: the Content and Learners tabs sit at x=32 in `admin-learners`, `admin-dashboard` and `admin-courses`.
- MAJOR 5, wrong and missing screens:
  - `admin-lesson-code-and-tests` is on Code and tests.
  - `admin-lesson-settings-copy` is on Settings, with `say-hello-copy-2` in the address field.
  - `admin-lesson-arabic` shows Arabic right to left, with the full stop at the correct end.
  - The tree, Learners and delete-question states now have screens.
- MAJOR 6, the refused Save and publish: the rule list and "Open the checklist" sit inside the notice (`admin-publish-refused-rule`), with a unit test for the focus.
- MINOR 7, the wrapped buttons: in `admin-courses`, with the long title "English only 1796400120837", nothing wraps.
- MINOR 10, the nested chevron: it points right when closed (`admin-validation-passed`) and down when open (`admin-test-case-open`). The `[[aria-expanded=true]>&]` selector matches the span as the trigger's direct child, and the right-to-left case works out correctly.
- MINOR 11, Learners alignment: counts are end-aligned, and Status sits at x=652 in every course's table.
- MINOR 12, "Python could not start": it has its own message, and that message names the Try again button that exists in the checklist.
- MINOR 13, Preview: it is now a secondary button-style link.
- NITs 16 and 19 are done. NIT 18 is withdrawn: `admin.ts:335` holds one space, and the gap is Plex Mono's full-width space.
- The `Notice` change (`flex-col gap-3`) does not change how notices without `details` look.
- No new icon, shadow, gradient or illustration was added. No em dash in the new words. One amber primary per screen still holds.

**Still open from review 1 (not done, and missing from the PR; see MAJOR 1):** MINOR 8 (now MAJOR 3), MINOR 9 (the "Draft saved." line still pushes the tabs down in `admin-lesson-english` and `admin-lesson-code`), MINOR 14 (the tree marker still sits at x≈161, mid-row), MINOR 15 (`admin-lesson-code-invalid` is still 9,343 px tall), NIT 17.

**Not verified:**
- The cause of the stacked line numbers, and the claim that a person scrolling never sees them stacked. I have only the implementer's measurement. A window-sized screenshot taken right after scrolling to the wrong answer, without the page walk, would show it directly.
- MAJOR 2's jump: found by reading the code, not by running it.
- MAJOR 3's wrap in the real app for a draft after Validate: worked out from widths, not seen.
- The axe results: I have only the PR's claim.
- Focus on the checklist heading after "Open the checklist" (no screenshot), and focus rings inside the dialogs.
- Reduced motion during a drag.
- Not reviewed here as design: `keepTyped` in `course-editor.tsx` and the validated-state bookkeeping in `lesson-editor.tsx`. They are behaviour, for the code reviewer.

**Screenshots I looked at**, in `/Users/fahad/heap-fix/.claude/worktrees/wp104/docs/reports/screens/WP-10.4/`:
- New: admin-tree-failed, admin-tree-empty, admin-tree-moving, admin-tree-move-refused, admin-tree-add-refused, admin-learners-failed, admin-learners-empty, admin-learners-rows, admin-lesson-delete-question
- Taken again: admin-lesson-code-and-tests, admin-lesson-settings-copy, admin-lesson-arabic, admin-validation-failed, admin-publish-refused-rule, admin-dashboard, admin-learners, admin-courses
- Also opened: admin-publish-refused-python, admin-validate-python-loading, admin-validate-python-failed, admin-validation-passed, admin-test-case-open, admin-tree-archived, admin-lesson-editor, admin-lesson-code, admin-lesson-english, admin-lesson-stale, admin-lesson-published, admin-new-course-invalid
- For comparison: `/Users/fahad/heap-fix/.claude/worktrees/wp104/docs/reports/screens/WP-2.3/admin-courses-empty-1280.png`

**Not opened this round:** the other screens taken again only because of the new page walk, such as the verdict, test case and course-editor screens. Their file sizes barely changed, and I checked the screens that show the same parts.

## What was done

1. MAJOR, the pull request misreports review 1: corrected. The description says which design findings were fixed and lists those not done, each with its reason, under "Review findings not done". The C-4 line names what stays open.
2. MAJOR, the tree jumps back: fixed in 70140931. The scroll runs only when the open item changes or first appears in the tree. Opening a course or ticking "Show archived" leaves the list alone. A new test opens another course with the list at the top and checks `scrollTop` stays 0; it fails with the old dependencies. A second test covers a copy that arrives in a tree read again.
3. MAJOR, the header row wraps: fixed in 70140931.
   - While a validation runs, and when it stopped or failed for the code as it is, its result takes the place of "Not validated…" on the status line. The buttons sit in one row that does not wrap, at the inline end.
   - After a pass the line keeps "Validated just now", as the plan words it, and the pass is still announced.
   - `admin-validate-python-loading` and `admin-validation-failed` show one row.
   - "All changes saved" beside a refused Save and publish is kept: the form has no unsaved change, and the notice says the save and the publish did not happen.
4. MINOR, the scrolling list's edge: the list has a line over it (`border-bs`). Scrolling by whole rows is not done.
5. MINOR, tree screens at the wrong width: the gallery draws the tree in a box of the pane's width, on the pane's surface, and the screens were taken again.
6. MINOR, the Arabic gallery input and preview disagree: the test types the source of the gallery renderer's Arabic sample, so the two agree.
7. MINOR, notice actions placed three ways: Reload now sits inside its notice in the lesson and course editors. Try again in the checklist is unchanged; it belongs to the checklist's Python line, not to a notice.
8. MINOR, tree refusal words: "The lesson could not be added…" and "The chapter could not be added…". A drop refused because the order changed elsewhere says to reload; any other refused drop says to try again in a minute.
9. MINOR, decision 27 is a deviation: listed under "Deviations" and in "Needs the owner".
10. NIT, "Courses" twice on `/admin`: kept. One is the tree's heading, the other the page's `h1`; listed under "Review findings not done".
11. NIT: the secondary link has the press shift.
12. NIT: the Learners tables are capped at the page width; the frame stays wide.
13. NIT: "Try again in a minute." everywhere.
14. NIT: the Delete question names the address too.
15. NIT, `/admin` with no course says it twice: not done; listed.
