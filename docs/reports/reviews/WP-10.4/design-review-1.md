# WP-10.4 design review 1

- Reviewer: `design-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `e0520a72..be744ed8`
- Verdict: **CHANGES REQUIRED**. One BLOCKER (a Delivery Gate line the screenshots contradict), five MAJORs, nine MINORs, four NITs.

## Report

The basic structure works. The two panes, the tree with status in words, the four tabs, one amber primary per screen, destructive actions as outlines, the confirm dialogs, and the checklist with icon plus word all match plan section 5 and DESIGN.md. Several defects are visible in the screenshots themselves, though, and the Delivery Gate report says none exist.

**BLOCKER 1. Delivery Gate line C-4 ("breaks in a state … NO") and "Every screen was looked at" are contradicted by the screenshots.**
- Files: `docs/reports/pull-requests/wp/10.4-admin-editor.md:196` and `:131`.
- The screenshots show at least three broken states: the collapsed wrong-answer gutter (MAJOR 2), the clipped tree (MAJOR 3), and the wrapped "Move / up" buttons (MINOR 7).
- Fix: fix MAJORs 2 and 3 and MINOR 7, then run the gate again against fresh screenshots. Until then C-4 is FAIL.

**MAJOR 2. The wrong-answer code editor's line numbers collapse into the top 25 px.**
- Screenshots: `admin-validating`, `admin-validation-failed`, `admin-validation-passed`, `admin-validation-outdated`, `admin-validation-python-cannot-run`, `admin-validation-time-limit`, `admin-validation-stopped`, `admin-validate-python-loading`, `admin-test-case-problems`.
- What you see: "1 2 3" are stacked and overlapping beside lines that have normal height. The same editor draws correctly in `admin-verdict-error-line` and `admin-test-cases-full`.
- Likely cause (not verified): `src/ui/primitives/tabs.tsx:91`. `keepMounted` hides inactive panels with `data-inert:hidden` (`display: none`), so CodeMirror measures its line height while hidden and does not measure again when the panel is shown.
- Fix: hide inactive panels with `visibility`/`inert` and no `display: none`, or ask the editor to measure again when its tab becomes selected. Add a screenshot taken right after switching to Code and tests.

**MAJOR 3. The tree cuts off the current item and hides "Show archived".**
- Screenshots: `admin-lesson-settings-copy`, `admin-tree-archived`, `admin-lesson-editor`. File: `src/features/admin/components/content-layout.tsx:23`.
- The tree is sticky with `max-h: calc(100dvh - 32px)` and scrolls on its own. Nothing scrolls the `aria-current` row into view, and nothing shows that the panel scrolls.
- What you see:
  - After Duplicate, only the 2 px amber bar of the new copy shows at the bottom edge.
  - The "Show archived" toggle that `admin-tree-archived` is meant to show is not in the screenshot.
  - "+ Chapter" is cut off.
- Fix:
  - Scroll the current row into view when the page loads and when the selection changes.
  - Pin "Show archived" (and ideally "+ Course") outside the scrolling list.
  - Take the screenshots again.

**MAJOR 4. The Content / Learners header moves when you switch sections.**
- Screenshots: `admin-learners` against `admin-dashboard`. File: `src/features/admin/components/admin-frame.tsx:15`.
- `max-w-none` applies only when `[data-content-shell]` is present. On Learners the frame goes back to 1120 px, so the tab strip jumps from x=32 to x=112, and the page width changes.
- RHYTHM 1 (DESIGN.md section 2) says screens of the same kind share one structure.
- Fix: give the frame one width for the whole `(dashboard)` group, in `DashboardLayout`.

**MAJOR 5. Three screenshots do not show the state the PR says they show, and section 8 states have no screenshot.**
- Wrong state shown:
  - `admin-lesson-code-and-tests` shows the English tab.
  - `admin-lesson-settings-copy` ("The second copy, `say-hello-copy-2`") shows the English tab. Neither the slug nor the copy's row is visible.
  - `admin-lesson-arabic` (gallery) shows the English preview set right to left, with the full stop at the wrong end (".Ask for a name…"), under "Arabic preview".
- No screenshot at all:
  - Section 8 "Dashboard: courses": empty ("No courses yet") and could not load, for both the course list and the tree.
  - Learners empty and could not load.
  - A refused drop or add in the tree.
  - A drag in progress or a keyboard reorder.
- The Gate's R-27 line lists these states as present. They are not shown.
- Fix: take the three screenshots again in the right state and add the missing ones.

**MAJOR 6. A failed Save and publish detaches its rule list from the notice.**
- Screenshot: `admin-publish-refused-rule`. File: `src/features/admin/components/lesson-editor.tsx:1086-1097`.
- The notice ends with "These rules failed:" and the box closes. The bullet list and "The checklist in Code and tests says what to fix." sit outside it, in another type size.
- There is no way to get to the checklist from the English tab, where the refusal appears.
- Fix: put the list inside the Notice, and make "Code and tests" a button that selects that tab (or add an "Open the checklist" button).

**MINOR 7. The course list's action buttons wrap.**
- Screenshot: `admin-courses`. File: `course-list.tsx`.
- A long course title squeezes the table, so "Move up" and "Move down" break onto two lines and the column headers wrap.
- Fix: `whitespace-nowrap` on the buttons and the Order column, and truncate the title cell.

**MINOR 8. The editor header changes layout in each state.**
- `admin-lesson-published`, `admin-validation-failed`: the result sentence ("Validation finished. Every rule passed.") goes into the button row and pushes Preview and Validate left.
- `admin-validate-python-loading`: the whole row wraps to a second line.
- `admin-publish-refused-rule`: "Not validated since the last change" sits beside "Validation finished. 1 rule failed.", which reads as a contradiction.
- Fix: keep the buttons fixed on the inline end. Put the validation result on the status line on the inline start, replacing "Not validated…" while a result is current.

**MINOR 9. Every save confirms itself three times, and moves the tabs down.**
- Screenshots: `admin-course-settings`, `admin-course-editor-saved`, `admin-lesson-published`.
- "All changes saved" in the header, "Details saved." / "Saved and published." between the header and the tabs, and "The course is now published." under Status. The middle line pushes the tab strip down 45 px.
- Fix: keep the header status. Make the middle line a polite live region only (sr-only), or reserve its height.

**MINOR 10. The Arabic name and hint disclosure always shows its chevron as open.**
- Screenshots: `admin-validation-passed`, `admin-test-case-problems` (closed, chevron down) and `admin-test-case-open` (open, chevron down). File: `src/ui/primitives/disclosure.tsx:46`.
- `group-data-expanded:rotate-90` matches the outer test-case Disclosure, which is also a `.group`. So the nested chevron turns whenever the test case is open.
- Fix: rotate on the trigger's own state, for example `[[aria-expanded=true]>&]:rotate-90` on the span. Nested disclosures are new in this WP.

**MINOR 11. Learners tables: numbers are start-aligned, and columns differ per course.**
- Screenshot: `admin-learners`. File: `src/features/admin/components/learners-page.tsx:40-41`.
- `number` adds `text-end` to `cell`, which already has `text-start`. The start alignment wins, so counts sit under the start of the header.
- Each table sizes its own columns, so Status moves between x=384 and x=523 from one course to the next.
- Fix: drop `text-start` from the numeric cells, and use `table-fixed` with set column widths.

**MINOR 12. "Python could not start" and "could not run" show the same message.**
- Screenshots: `admin-publish-refused-python` and `admin-publish-refused-cannot-run`. File: `src/messages/admin.ts:579-580`.
- Both say "Python could not run the programs…". When Python never started, the message is wrong. Section 9 asks the dashboard to say what went wrong.
- Fix: add a start-failure message, as the panel already does (`admin.ts:460`).

**MINOR 13. Preview is an amber underlined link inside the button row.**
- All lesson editor screenshots.
- Two amber elements now sit in one action group (Preview and Save and publish), and the link breaks the row's button rhythm.
- Fix: render Preview as a secondary (or ghost) button-style link.

**MINOR 14. The tree's current-item bar sits in the middle of the row.**
- Screenshots: `admin-course-english`, `admin-completion-counts`.
- The 2 px bar is drawn on the title link, after the drag handle and chevron. It floats at x=146 rather than on the row's inline-start edge.
- Plan 1.1 also names `--surface-3` for the active tree item, and none is applied.
- Fix: put the marker on the row's inline start (or record the choice in DESIGN.md), and decide on the `--surface-3` fill.

**MINOR 15. Long code makes the starter editor grow without limit.**
- Screenshot: `admin-lesson-code-invalid` (9,343 px tall page).
- Fix: cap the editor height and let it scroll inside.

**NIT 16.** The tree heading "Content" repeats the selected "Content" tab. "Courses" would say more.

**NIT 17.** The course address field is Plex Mono in Settings but Plex Sans on the new course form (`admin-new-course-taken`).

**NIT 18.** "Test case  1:" has a double space in the mono label (`admin-test-cases-full`).

**NIT 19.** `admin.ts:678`: "Counts come from the database." tells the owner nothing he can act on. Drop it.

**Checked and fine:**
- One amber primary per screen. Destructive actions are outlined and never filled. Confirm dialogs name what learners will lose.
- Tree status shows as a dot plus a word for draft and archived, and a badge plus a word for courses. The checklist and verdicts use an icon plus a word.
- Tree handles, chevrons, "+ Lesson", "+ Chapter", and "Show archived" are 44 px (`content-tree.tsx`, `sortable-list.tsx:174`, `button.tsx:31-38`).
- No em dashes in `src/messages/admin.ts`. Glossary terms are used throughout (test case, wrong answer, starter, solution, Validate, Draft, Published, Archived). Buttons name their action. Errors do not blame.
- Arabic fields are set right to left. "Arabic · missing" updates as you type. The real-app Arabic preview (`admin-lesson-arabic-tab`) is correct.
- "+ Course" opening the form is recorded as decision 1 in the PR, with a reason and how to reverse it.
- No new icon beyond Add, the chevrons, and the drag handle. No shadow, gradient, or illustration.

**Not verified:**
- The axe result: I have only the PR's claim, not the run output.
- Focus rings inside the confirm dialogs (no screenshot shows keyboard focus).
- Reduced motion on dnd-kit's drag transition.
- The cause of MAJOR 2.

**Screenshots I looked at**, in `/Users/fahad/heap-fix/.claude/worktrees/wp104/docs/reports/screens/WP-10.4/`:
- admin-dashboard, admin-new-course, admin-new-course-invalid
- admin-course-english, admin-course-arabic, admin-course-settings, admin-course-chapters
- admin-course-publish-refused, admin-course-stale, admin-courses, admin-completion-counts, admin-learners
- admin-lesson-editor, admin-lesson-english, admin-lesson-code, admin-lesson-code-and-tests
- admin-lesson-stale, admin-lesson-arabic-tab, admin-lesson-published, admin-lesson-archive-question
- admin-tree-archived, admin-lesson-settings-copy, admin-lesson-settings, admin-lesson-content
- admin-lesson-empty, admin-lesson-pending, admin-lesson-refused, admin-lesson-save-failed, admin-lesson-saved
- admin-lesson-published-now, admin-lesson-slug-taken, admin-lesson-status-refused
- admin-lesson-unpublish-confirm, admin-lesson-archive-confirm, admin-lesson-archived
- admin-lesson-restore-confirm, admin-lesson-delete-question
- admin-course-archive-question, admin-course-chapters-empty, admin-course-chapters-refusals
- admin-course-draft-question, admin-course-editor-pending, admin-course-editor-saved
- admin-course-failures, admin-course-settings-refusals
- admin-courses-move-refused, admin-new-course-form-invalid, admin-new-course-taken, admin-chapter-delete-question
- admin-publish-refused-rule, admin-publish-refused-python, admin-publish-refused-cannot-run, admin-publish-refused-stopped
- admin-publish-validating, admin-validating
- admin-validation-failed, admin-validation-passed, admin-validation-missing, admin-validation-outdated
- admin-validation-python-cannot-run, admin-validation-time-limit, admin-validation-stopped
- admin-test-case-open, admin-test-case-problems, admin-test-cases-empty, admin-test-cases-full
- admin-lesson-arabic, admin-lesson-code-invalid, admin-verdict-error-line, admin-validate-python-loading

**Not opened (10):** admin-test-case-opened, admin-test-case-verdict, admin-verdict-cleaned, admin-verdict-outdated, admin-verdict-truncated, admin-validate-python-failed. The other four are shown in parts of the screenshots I did open.

## What was done

1. BLOCKER, the Gate's C-4 line: the defects behind it (2, 3 and 7) are fixed, the screens were taken again, and the Gate was run again against them. See the pull request.
2. MAJOR, the wrong-answer line numbers:
   - Cause, measured in Chromium against `/dev/admin/validation`: CodeMirror measures an editor's lines only once it is in the window. The wrong-answer editor sits below the fold, so a full-page capture taken without scrolling paints it unmeasured. The gutter heights were 14 px against 23.8 px lines, and became 23.8 px as soon as the page was scrolled to it. A person scrolling the page sees the right numbers.
   - Fix: `e2e/screens.ts` now walks the page a window at a time before a full-page capture. After the walk every editor's gutter measured 23.8 px.
3. MAJOR, the tree cuts off the current item: fixed in da039e10. Only the list scrolls inside the panel, so "+ Course" and "Show archived" stay in sight, and the open item is scrolled into the list's view when it opens. A unit test checks the scroll. The double line under the last course is gone.
4. MAJOR, the header moves between Content and Learners: fixed. `DashboardLayout` marks the frame, which now has one width for every dashboard page.
5. MAJOR, wrong or missing screens:
   - `admin-lesson-code-and-tests` is now taken on Code and tests, and `admin-lesson-settings-copy` on Settings, with `say-hello-copy-2` in its address field.
   - The gallery's fake renderer now gives an Arabic sample for Arabic instructions, so `admin-lesson-arabic` shows Arabic right to left.
   - New screens: `admin-tree-failed`, `admin-tree-empty`, `admin-tree-moving` (a keyboard reorder in progress), `admin-tree-move-refused`, `admin-tree-add-refused`, `admin-learners-failed`, `admin-learners-empty`, `admin-learners-rows`, and `admin-lesson-delete-question` from J-15.
   - The course list's empty and failed states are unchanged in this package; their screens stay in `WP-2.3` (`admin-courses-empty`, `admin-courses-failed`).
6. MAJOR, the refused Save and publish: fixed. The failed rules sit inside the notice, with an "Open the checklist" button that shows Code and tests and moves focus to the checklist's heading (unit test).
7. MINOR, wrapped Move buttons: fixed. The column headers and the order cell do not wrap.
8. MINOR, the header layout changes with each state: not done in this round. Fixed after design review 2 raised it again (its MAJOR 3, `70140931`).
9. MINOR, three save confirmations: not done. Listed under "Review findings not done" in the pull request.
10. MINOR, the nested chevron: fixed. It turns on its own trigger's `aria-expanded`, not on the outer group.
11. MINOR, Learners alignment: fixed. Numbers are end-aligned, and every course's table has the same fixed columns.
12. MINOR, Python could not start: fixed, with its own message.
13. MINOR, Preview as an amber link: fixed. It is a secondary button-style link (a new `secondary` link variant).
14. MINOR, the tree marker's place and `--surface-3`: not done. Listed under "Review findings not done" in the pull request.
15. MINOR, the starter editor grows without limit: not done. Listed under "Review findings not done" in the pull request.
16. NIT: the tree heading is now "Courses".
17. NIT, the address font on the new course form: not done. Listed under "Review findings not done" in the pull request.
18. NIT, "Test case  1": no change needed. The label holds one space; in Plex Mono a space is a full character wide.
19. NIT: "Counts come from the database." removed.
