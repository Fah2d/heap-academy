# WP-10.3 design review 4

- Reviewer: `design-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `ffd7873..346e29f`
- Verdict: **CHANGES REQUIRED**. One MAJOR, two MINORs, two NITs.

## Report

antislop active: during (session override).

CHANGES REQUIRED

All three round 3 findings are fixed in the screens. One new problem shows up on a screen added this round: on `/ar`, the course page puts the English title of a course with no Arabic part-way across the page, at 768 and 1280. My round 3 fix (`me-auto`) caused it there. It works on the card but not in this header.

## Round 3 findings

| # | Status | Evidence |
|---|---|---|
| MAJOR 1, English summary starting mid-card | **Fixed on the card** | `courses-ar-english-card-{375,768,1280}.png`: the title and summary both start at the card's left padding (x≈25). The Arabic card `courses-ar-*` is unchanged. The e2e test measures the summary against the title and the card edge. On the course page header the fix works differently (MAJOR 1 below). |
| MINOR 1, copy button 12 px in | **Fixed** | `lesson-untranslated-ar-1280.png`: the button's right edge is at x≈1235, 12 px from the block edge (1247). In round 3 (`ffd7873`) it was at about 1222. The 768 and 375 screens agree. In `copy-code-button.tsx`, `lang` is now on the row and `dir` only on the two spans, and the unit test checks that the row has no `dir`. |
| MINOR 2, unstable list screens | **Fixed** | `courses-ar-*` and `courses-ar-english-card-*` are crops of the course's own card. The working tree matches HEAD. |
| NIT 1, screen-reader voice | **Not verified, and the PR draft does not say so** | See MINOR 2. |
| NIT 2, hint help text | **Fixed** | `src/messages/admin.ts:259` uses the suggested wording. |

## Findings

**MAJOR 1. On the `/ar` course page, an English title and summary line up with an invisible edge part-way across the page.**
- Screens: `course-ar-english-1280.png`, `course-ar-english-768.png`. At 375 it looks fine.
- File: `src/features/catalog/components/course-page.tsx:46-57`.
- What happens:
  - The `<header>` is limited to `max-inline-prose` (about 544 px) and sits at the right of the page in RTL.
  - `me-auto` pushes the `dir="ltr"` title and summary to the left edge of that hidden column: x≈624 at 1280 and x≈192 at 768.
  - The page's content edges are 112 and 1168 at 1280, and 32 and 736 at 768.
  - So the English lines start at an edge nothing else uses. Their ragged right ends stop 70 to 220 px short of the right edge, where the size lines, the primary action and "الفصول" sit.
  - An Arabic reader starts top right and finds nothing there.
- The same page already places English text three ways: a lesson title sits flush right next to its number (`course-ar-768.png`, "Leave a comment"), the chapter title sits flush left in its card, and the header floats as above.
- I suggested `me-auto` in round 3. It is right where the container has visible edges (the card). It is wrong in a header whose width limit cannot be seen.
- Fix: choose one rule for this header, then measure it in the `a course with no Arabic` e2e test as the card is measured.
  - **(a) Recommended.** Keep English header lines on the column's right edge. Remove `me-auto` from the `h1` and the summary `p`; `items-start` already makes a short line hug the right. For lines that wrap, align the marked block to the page's start side. The title then stays next to its action, and it matches how English lesson titles and outcomes (inline `span` in an RTL `li`) already sit.
  - **(b)** Make the header full width and put `max-inline-prose me-auto` on the text blocks only. English then starts at the content's left edge (x=112), the same edge as the chapter card. The cost is that at 1280 the title sits about 1000 px from its action.
- The draft Delivery Gate's C-4 line ("breaks in a state, breakpoint ... NO") is contradicted by these two screens. If the PR opens with that line before this is fixed, it is a BLOCKER.

**MINOR 1. The outcome and chapter-summary changes in ce9bec6 appear in no screen.**
- Files: `course-page.tsx:79-84` (the outcome language moved onto a `span`) and `course-page.tsx:110-116` (`me-auto` on the chapter summary). Also `e2e/arabic-content-journey.spec.ts`, the `a course with no Arabic` block.
- Neither the seed course (`course-ar-768.png`) nor the English fixture has outcomes or a chapter summary. These two visual changes are covered only by attribute checks in `catalog.test.tsx`.
- Round 3's MAJOR was missed for exactly this reason: no screen showed the case.
- From the markup, English outcomes will sit flush right with their markers on the right, while the header's English sits left. MAJOR 1's rule should settle both.
- Fix: give the fixture course one or two outcomes and a chapter summary (extend the `stackCourse` SQL or add one statement after `write()`), and let `course-ar-english-*` show them.

**MINOR 2. "What was done" says the screen-reader caveat is stated in the pull request. It is not.**
- File: `docs/reports/pull-requests/wp/10.3-arabic-content.md` (draft, untracked).
- No line says that switching voice through the hidden `aria-labelledby` names was not checked with a screen reader. "VERIFY_PLACEHOLDER" is still unfilled.
- Fix: add one line under "How it was verified" or "Needs the owner": "Not verified: whether a screen reader switches voice for code block and table names (design review 3 NIT 1)."

**NIT 1. `courses-ar-*` no longer shows the page.**
- The card crops dropped the list heading and the shell, so this package has no full-page view of the course list on `/ar`.
- That is acceptable because the page chrome is not this package's. If you want the context back, take one full-page capture after checking the row count.

**NIT 2. The Delivery Gate's R-37 line cites `DESIGN.md` revision 3 without saying it is unsigned.**
- `DESIGN.md:233` reads "Signed: awaiting the owner".
- Add "(unsigned; WP-10.1 'Needs the owner')" so the line matches the file.

## Checked and fine

- In `courses-ar-english-card-*`, the title, summary and action read clearly at all three widths. The Arabic progress line stays on the right, and the card shows nothing in amber except the links. At 375 the summary wraps cleanly with no overflow.
- `course-ar-english-375.png`: the header is full width, the title and summary start at the left padding, the button is at least 44 px tall, and nothing overflows.
- The lesson row "Say hello" in `course-ar-english-*` is marked English (unit test) and sits correctly next to "1.1".
- The `profile-ar-*` changes are only the random display name (I compared with `ffd7873`).
- The changed lesson screens differ by a few bytes, and I saw no visible change except the copy button.
- The new fixture copy, the help text and the code comments have no em dashes, buzzwords, new tokens, icons or assets.

## Not verified

- axe results: claimed in the draft and run in the journey, but I did not run e2e (as the brief said).
- Screen-reader voice switching.

## Screenshots I looked at

Committed versions (`git show HEAD:`), extracted to `/tmp/wp103-r4/`. The working tree matched HEAD when I started.
- `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/screens/WP-10.3/courses-ar-english-card-375.png`, `-768.png`, `-1280.png`
- `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/screens/WP-10.3/course-ar-english-375.png`, `-768.png`, `-1280.png`
- `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/screens/WP-10.3/courses-ar-375.png`, `-768.png`, `-1280.png`
- `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/screens/WP-10.3/course-ar-768.png`
- `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/screens/WP-10.3/lesson-untranslated-ar-375.png`, `-768.png`, `-1280.png`
- `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/screens/WP-10.3/profile-ar-768.png`
- Round 3 versions for comparison: `/tmp/wp103-r4/r3-untranslated-1280.png` and `/tmp/wp103-r4/r3-profile-768.png` (from `ffd7873`)

## What was done

- MAJOR 1, the course header's English lines on an invisible edge: fixed with the reviewer's option (a) in ce925ea. `me-auto` is removed from the header's title and summary, so `items-start` keeps a short English line on the page's start side, beside the action. The journey measures that the English title's end lines up with the action's end at 375, 768 and 1280 (0344b84). Not reviewed again after this fix.
- MINOR 1: the English fixture course now has two outcomes and a chapter summary, shown in `course-ar-english-*`. The journey checks that the chapter summary starts under the chapter title, and that the outcome is marked English.
- MINOR 2: the pull request says under "How it was verified" that screen-reader voice switching for the hidden names was not checked.
- NIT 1: kept; the card crops are deterministic, and the page chrome is WP-10.1's.
- NIT 2: the Delivery Gate's R-37 line says `DESIGN.md` revision 3 is unsigned.
