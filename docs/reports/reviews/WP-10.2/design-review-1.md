# WP-10.2 design review 1

Reviewer: `design-reviewer`, range `e0520a7..37e176c`, screenshots in `docs/reports/screens/wp-10.2/`, 2026-12-04.

CHANGES REQUIRED

antislop active: during (global preference).

The direction is right: one amber accent, Plex type, the card fade, no illustrations, a real working editor, honest numbers, and no em dashes or hex or physical CSS in the diff. But one Arabic layout bug, one motion moment that doesn't do what the spec says, a test-results order that hides the results on desktop, several plan deviations nobody recorded, and missing evidence keep this from being approvable.

## BLOCKER

1. **No pull request description, so no Delivery Gate report, axe output or Lighthouse comparison.** `docs/reports/pull-requests/wp/` has no 10.2 file, and nothing in e0520a7..HEAD contains the gate. With no report there are no lines to check against the screenshots. `CLAUDE.md` rule 5 and plan section 6 (Lighthouse on `/` compared with `docs/reports/launch-readiness.md`) both require them. Fix: write `docs/reports/pull-requests/wp/10.2-learner-screens.md` with the gate line by line, the axe evidence and both Lighthouse numbers.
2. **Merge gate for the owner, not an implementer fix.** `DESIGN.md:233` says "Signed: awaiting the owner". Rule 5 says no interface work without a signed `DESIGN.md`. This package can't be approved on revision 3 until the owner signs it. Put it under "Needs the owner".

## MAJOR

3. **An English lesson title in the Arabic lesson bar sits in the middle of the bar.** Seen in lesson-untranslated-ar-1280 and -768 (and in the committed HEAD copies): "Leave a comment" sits at about x=406, away from the breadcrumb. At 375 it sits at the left edge while the breadcrumb is on the right. Cause: `src/features/shell/components/site-shell.tsx:142-147` puts `dir="ltr"` on the `h1` itself, a full-width flex item, so its text aligns to the left of the column. Fix: keep the `h1` in the page's direction and wrap the title in an inline `<span {...titleLanguage}>` (or `<bdi>`). Add a J-14 check that the title's inline-start edge matches the breadcrumb's.
4. **The glyph's curve does not draw over 0.9 s; it pops in about 0.1 s.** `src/ui/tokens.css:294` sets `--glyph-curve-length: 140`. The curve `M14 36 C20 36 20 20 28 20 S36 36 42 36` is only 45.05 units long (measured numerically). Dashoffset 140 to 0 with `--ease-out` therefore finishes drawing at about 97 ms, then nothing moves for about 800 ms. `DESIGN.md` section 7 asks for a 0.9 s draw. Fix: add `pathLength="140"` to the curve in `src/ui/primitives/track-glyph.tsx:41`, which keeps the plan's numbers true, or set the token to the real length.
5. **The completion line and the sign-in invitation push the test results out of view.** `src/features/workspace/components/tests-panel.tsx:135-161` renders summary, bar, completion and invitation before the `<ol>` of results. In lesson-checked-en-1280, -en-768, -ar-1280 and -ar-768, not one test row is visible. Spec 03 section 6.6 puts the invitation below the result. Visible test cases are the owner's explicit requirement (03 section 2). Fix: summary, bar, rows, then the completion, then the invitation.
6. **Plan section 3 lesson structure, not built and not recorded as decisions:**
   - The panes stack at 768 px, not under 900 px (`src/features/workspace/components/workspace.tsx:777`, `md:`). At 768 the instructions pane is 290 px wide and the example code is cut off (lesson-en-768, lesson-ar-768).
   - The test results are a disclosure list, not the four-column test table (`tests-panel.tsx:162-211`).
   - There is no file tab; a "Your code" heading stands in for it.
   - The results tabs are Console / Tests, not Tests / Output / Input.
   - There is no task box; "Your task" is plain prose.

   Fix: build them, or record each one under "Decisions taken without the owner" (plan section 9). The 900 px stack is the one I would build.
7. **Some states have no screenshot (03 section 8, plan 10.2 "Done when"):**
   - Course list: empty, and with progress (the card progress bar and the "Continue where you left off" panel).
   - Course page: with completed lessons (the done mark), and with outcomes.
   - Sign-in: code step, code not accepted, too many attempts, provider down, in-app browser.
   - Workspace: a failed check (first failure open, near-miss words), Python failed.
   - Profile: could not load, the delete confirmation, deleted.

   This package restyled sign-in and the tests panel, so those states especially need new captures. The signed-in learner in `e2e/learner-screens-journey.spec.ts:153` has already completed a lesson and could capture /courses and the course page.

## MINOR

8. **An empty row under the buttons at 768 px.** home-en-768 and home-ar-768 (HEAD copies too) show about 70 px between Run/Stop and the output; lesson-checked-en-768 shows the same between the buttons and the tabs. `src/features/workspace/components/python-status.tsx:50` keeps the status row at full height from 768 to 1023 px. It is new on home because the typing now runs the program, which always starts Python. Fix: reserve that row only in the workspace, or place the home status in a spot that doesn't leave a hole.
9. **Amber is spread thin.** The course page has four amber underlined lesson titles, plus the primary button, plus the current-item bar (course-en-*). Home has three amber "Start the first lesson" actions. The focal point gets diluted. Fix: lesson titles in `--text` with an underline on hover, amber only for the "Next up" row; `src/features/catalog/components/course-page.tsx:129`.
10. **Signed-in header on two rows at 375** (your decision 6; I challenge it). profile-en-375 and profile-ar-375 spend 117 px on chrome, and Sign out appears twice on that page. Fix: below 640 px the header shows only Profile, and Sign out stays in Account.
11. **Home copy.** The lede and step 03 say the same "what went in / what should come out / what your program printed" triple, in different tenses ("went" against "goes", `en.json` `home.lede`, `home.steps.check.body`). Fix: drop that clause from the lede.
12. **"Lesson 1 of 1" next to "0/4"** (lesson-en-1280) reads as contradictory to a beginner. Say it is the chapter, for example "Lesson 1 of 1 in this chapter".
13. **The typing now starts the Python download on every visit.** `src/features/workspace/components/home-editor.tsx:98-100` still says Python waits for the first Run or edit. Lines 233-235 now start it whenever the typing finishes, and at once under reduced motion. The plan asks for this, but the comment is now wrong and the mobile data cost is not stated. Fix the comment and name the cost for the owner.
14. **`supabase/.temp/cli-latest` was committed** (faec0d00). Remove it and ignore `supabase/.temp/`.
15. **The screenshot folder kept changing during the review.** 33 of the 75 wp-10.2 PNGs in the working tree differ from HEAD and were rewritten while I reviewed (courses-en-375 went from two cards to one). About 280 screenshots from older packages were also overwritten and not committed. Commit one deliberate set and do not commit the older packages' files. I checked the key findings (3, 5, 8) against the HEAD copies.
16. **R-37: the three numbered steps.** The plan asks for them, but antislop R-05 names "How it works always 3 steps". They have no round icons and are the real process, so I would keep them. Name the pattern and the owner's choice in the description.

## NIT

- The breadcrumb landmark name "Where this lesson is" would read better as "Breadcrumb".
- "Courses" is not marked as the current header link on course pages.
- The site footer appears inside the phone workspace (lesson-en-375).
- The eyebrow "Python lessons for beginners" mostly repeats the headline.
- Guest cards say "0 of 4 lessons completed"; the plan asks for a lesson count.
- The glyph is drawn inline and pinned to `brand/track-glyph.svg` by a test, not imported as `DESIGN.md` section 1 says. That is reasonable for the animation; note it.

## Arabic
I can judge the Arabic.
- Mostly sound, formal and short.
- "Sign in with Google" is English on /ar (`ar.json:158`). Google provides "تسجيل الدخول باستخدام Google".
- "وحدة التحكم" for Console reads as "control unit / game console"; "الناتج" or "الطرفية" is clearer.
- "إعادة تعيين الشيفرة" is a calque; "استعادة الشيفرة الأصلية" is clearer.
- The notice label is "معلومة" on lessons but "ملاحظة" on legal pages; pick one.
- The status "نجح" might read better as "ناجح".

## Your decisions
1. **Sign-in order:** agree; the plan wins. Open a `spec-change` pull request for 03 section 5.4 (rule 11).
2. **Three numbered steps:** keep them, with the R-37 note (item 16).
3. **Course action at the header's end:** agree.
4. **Lesson bar replaces the wordmark row:** agree, once item 3 is fixed.
5. **Plex Sans Arabic fallback:** fine. CLS after the change is not verified.
6. **Signed-in header on two rows:** challenged (item 10).

## Not verified
- Motion was checked by reading the code only: the typing, caret, row-by-row reveal and completion rise.
- The action bar above the phone keyboard.
- Focus rings, forced-colors mode.
- CLS after the font fix, Lighthouse.
- The axe results (the helper checks every impact, but I saw no run output).
- The filter pills: only one track exists, so they are correctly hidden.

## Screenshots looked at (75)
All in `docs/reports/screens/wp-10.2/`:
- home: en and ar at 375, 768, 1280
- courses: en and ar at 375, 768, 1280
- course: en and ar at 375, 768, 1280
- lesson: en and ar at 375, 768, 1280
- lesson-checked: en and ar at 375, 768, 1280
- lesson-untranslated: ar at 375, 768, 1280
- sign-in: en and ar at 375, 768, 1280
- privacy: en and ar at 375, 768, 1280
- terms: en and ar at 375, 768, 1280
- not-found: en and ar at 375, 768, 1280
- error: en and ar at 375, 768, 1280
- profile-empty: en and ar at 375, 768, 1280
- profile: en and ar at 375, 768, 1280

I also opened the committed HEAD copies of home-en-768, courses-en-375, lesson-untranslated-ar-1280 and lesson-checked-en-1280.
## What was done

Commits after the rebase onto `e0520a7`.

- **BLOCKER 1, no description:** written at `docs/reports/pull-requests/wp/10.2-learner-screens.md`. It holds the Delivery Gate report, the axe evidence and the Lighthouse comparison.
- **BLOCKER 2, DESIGN.md unsigned:** listed under "Needs the owner".
- **MAJOR 3, English title in the Arabic bar:** fixed in `94639dfe`. The `h1` keeps the page's direction and the title is an inline `<span lang dir>`. J-14 checks that the title's right edge matches the breadcrumb's first item.
- **MAJOR 4, glyph draw:** fixed in `c090ed6d` with `pathLength={140}`, pinned to the token by a test.
- **MAJOR 5, results pushed out of view:** fixed in `22299e05`. The order is now summary, bar, rows, completion, invitation. A unit test checks the order.
- **MAJOR 6, lesson structure:** recorded under "Decisions taken without the owner" in the description:
  - The panes still stack below 768 px, because FR-WSP-01 (Must) asks for two panes from 768.
  - The disclosure list, the Console and Tests tabs, the "Your code" heading and the prose task are kept from the existing workspace.
- **MAJOR 7, missing states:**
  - Added in `a70b329b`, in both languages at 375, 768 and 1280 px: `lesson-failed`, `lesson-python-failed`, `courses-progress`, `course-progress`, `sign-in-code`, `sign-in-code-rejected` and `profile-delete-question`.
  - States that only a development page can reach stay in the English galleries: an empty catalog, too many codes or tries, sign-in down, a profile that cannot load, deleted.
  - Those development pages are outside the locale segment, so they have no Arabic captures. This is listed as a deviation.
- **MINOR 8, empty row at 768:** fixed in `6df4e1c6`. The home editor's status does not reserve the row (`reserveRow={false}`).
- **MINOR 9, amber spread thin:** fixed in `56c0ca1a`. Lesson titles use the text color, and only the row marked `aria-current="step"` turns amber.
- **MINOR 10, signed-in header on two rows at 375:** built in `94639dfe`, then reversed after security review 2 (MINOR 1). Spec 03 lists "Profile, Sign out", and the profile page is the error page during an outage, so a phone user would have had no Sign out. The header keeps two rows at 375 px when signed in. This is recorded as decision 15.
- **MINOR 11, lede:** shortened in `585e9073` to "Short lessons that you read, write, and run in your browser."
- **MINOR 12, "Lesson 1 of 1":** now "Lesson 1 of 1 in this chapter" (`585e9073`).
- **MINOR 13, download on every visit:** the comments were corrected, and the cost is under "Needs the owner".
- **MINOR 14, `supabase/.temp`:** removed from history and ignored.
- **MINOR 15, changing screenshots:** one set was produced by a single full run after the last code change. Older packages' regenerated screenshots were restored and are not committed.
- **MINOR 16, three steps:** named in the Delivery Gate report with antislop R-05, and kept as the plan asks.
- **NITs:**
  - The breadcrumb landmark is now "Breadcrumb" ("مسار التنقل").
  - Guest cards give the lesson count (`56c0ca1a`).
  - The inline glyph is recorded as a decision.
  - Not changed: "Courses" is not marked current on course pages: `aria-current="page"` there would name the wrong page (`courses-nav-link.tsx`). The footer stays in the phone workspace, and the eyebrow stays. These are listed in the description.
- **Arabic:**
  - "الطرفية" now names the console, and "استعادة الشيفرة الأصلية" names the reset.
  - The Google button stays English: its text sits beside Google's own mark, as Google's English button artwork.
  - "معلومة" (lesson notice) and "ملاحظة" (legal note) are kept apart because they are different notices.
  - "نجح" is kept, paired with "لم ينجح". All of these are recorded as decisions.
