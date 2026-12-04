# WP-10.3 design review 3

- Reviewer: `design-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `520bde6..ffd7873`
- Verdict: **CHANGES REQUIRED**. One MAJOR, two MINORs, two NITs.

## Report

antislop active: during (session override).

CHANGES REQUIRED

The three round 2 fixes work. The re-taken courses screen exposed a new MAJOR that I missed in round 2: an English course card on /ar is misaligned. The d5ba42d fix also moved the copy button by 12 px.

## Round 2 findings

| # | Status | Evidence |
|---|---|---|
| MAJOR 1, interface words inside the `lang="en"` block | **Resolved in the markup, with a side effect (MINOR 1) and one open question (NIT 1)** | `copy-code-button.tsx:40` spreads the page's `lang`/`dir` onto the button's container. `link.tsx:86` marks the new-tab words. `lesson-content.tsx` names code blocks and tables through hidden spans with `lang={locale}`, referenced by `aria-labelledby`. The new test in `lesson-content.test.tsx` checks each one. |
| MINOR 2, failed-hint screens don't show the name | **Resolved** | `lesson-failed-name-ar-1280.png` and `-768.png` show "الاختبارات الناجحة: 0 من 1" and the row "يطبع `I am learning Python.`", with the full stop inside the code. `-375.png` is byte-identical to `lesson-failed-hint-ar-375.png`. That is fine, because at 375 the name and the hint fit on one screen. |
| NIT 1, seed summary | **Resolved** | "دورة نموذجية لقاعدة البيانات المحلية ولبيئة التجربة قبل النشر." matches the English summary and reads naturally. |
| NIT 2 | Accepted as covered. | |
| NIT 3 | Not changed, which is acceptable. | |
| NIT 4 | **Resolved** | `inline-code.ts` is now shared by `lesson-content.tsx` and `text-with-code.tsx`. |
| 561b1a2, admin help text | **Accurate** | `TextWithCode` is used for hints and test case texts in both languages, so the help text is true on English pages too. Wording note in NIT 2. |

## New findings

**MAJOR 1. On /ar, a course with no Arabic shows its English summary starting in the middle of the card.**
- Screen: `courses-ar-768.png` as re-taken by the e2e run now in progress (working tree, not committed). The canary spec's course "Canary 882cc92f3029" got into it (see MINOR 2).
  - The title starts at the card's left padding (x≈57).
  - "A course made by the canary test." starts at x≈167.
- File: `src/features/catalog/components/course-rows.tsx:46-51`.
  - The `<p>` has `max-inline-prose` and sits in an RTL `flex-col`, so its box is pinned to the right side of the card.
  - `textLanguage` then gives it `dir="ltr"`, so the text starts at the box's left edge, inside the card.
  - At 1280 the gap would be wider.
- The same pattern is in `course-page.tsx:107-112` (chapter summary, `max-inline-prose`). The course page header (`course-page.tsx:46`, `items-start`) shrink-wraps English titles to the right. Check that header against the card once the fix is in.
- The cause came in with c0aba51 (this package). No committed screen shows a course without Arabic, which is how round 2 missed it.
- Fix: give each block that is marked English and has a width limit `me-auto` (margin-inline-end: auto). It resolves against the element's own `dir`, so an English paragraph's box moves to the left and Arabic text is unchanged. Then add `courses-ar-*` and `course-ar-*` screens with a course left in English, as was done for `lesson-untranslated-ar-*`.

**MINOR 1. In an English lesson on /ar, the copy button now sits 12 px further in from the code block's edge.**
- Screens: `lesson-untranslated-ar-1280.png`, `-768.png`, `-375.png`. I compared the 1280 screen with the round 2 version from `520bde6`.
  - The button's right edge is now about 24 px from the block's edge. The block's padding is 12 px.
  - In translated lessons (`lesson-failed-name-ar-1280.png`) the button still sits flush at 12 px.
- File: `copy-code-button.tsx:40`. Putting `dir="rtl"` on the flex container reverses the order of its children. The always-present, empty `role="status"` span plus `gap-3` now sits between the button and the edge. When copying fails, "تعذّر النسخ" will appear on the outer side of the button.
- Fix: put `lang` alone on the container, and `dir` on the status span and on the button's label span, so the layout keeps following the block's direction.

**MINOR 2. The re-taken screens are not stable while the canary spec runs alongside.**
- `courses-ar-768.png` in the working tree now shows a second, fixture course. The 375 and 1280 re-takes don't. The brief said the re-takes "should look the same"; this one doesn't.
- File: `e2e/arabic-content-journey.spec.ts`, the `courses-ar` capture.
- Fix:
  - Don't commit this re-take.
  - Make the capture deterministic: assert exactly one course row before `saveScreen`, or keep the canary spec out of that window.
  - For MAJOR 1's screen, capture the untranslated course on purpose instead.

**NIT 1. Whether screen readers honor the hidden name's `lang` is not verified.**
- That technique was my round 2 advice. Browsers expose an accessible name as a flat string on the group or region node, so the voice may still follow that node's `lang="en"`.
- A sturdier option, if a screen-reader check shows the voice does not switch: put `lang={locale}` on the group and region elements themselves, and `lang` for the lesson's language on the `<pre>` and `<table>` inside them.
- The DOM marking is correct as tested.

**NIT 2. Admin hint help text.**
- File: `src/messages/admin.ts:259`.
- "as plain text in which text between backticks shows as code" says "text" twice and is long.
- Suggest: "Up to five, each at most 300 characters. Learners see them one at a time. Text between backticks shows as code."

## Checked and fine

- In `lesson-untranslated-ar-*`, the copy button still reads "نسخ الشيفرة", there is still one accent, and the 375 action bar targets are still at least 44 px.
- The Arabic note above the English lesson stays right to left.
- `courses-ar-1280.png` and `-375.png` (working tree), and `courses-ar-768.png` at HEAD, show only the seed course with the new summary.
- No em dashes, buzzwords, new tokens, icons or assets in the changed code or copy.

## Not verified

- The Delivery Gate report and the axe result. `docs/reports/pull-requests/wp/10.3-arabic-content.md` is untracked and is not a PR yet, so I did not audit it.
- Screen-reader voice switching (NIT 1).

## Screenshots I looked at

In `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/screens/WP-10.3/` (working tree, including re-takes from the run in progress):
- `lesson-failed-name-ar-375.png`, `lesson-failed-name-ar-768.png`, `lesson-failed-name-ar-1280.png`
- `lesson-failed-hint-ar-768.png`, `lesson-failed-hint-ar-1280.png` (`-375` checked by hash: identical to `lesson-failed-name-ar-375.png`)
- `lesson-untranslated-ar-375.png`, `lesson-untranslated-ar-768.png`, `lesson-untranslated-ar-1280.png`
- `courses-ar-375.png`, `courses-ar-768.png`, `courses-ar-1280.png`
- `profile-ar-768.png`

Committed or earlier versions, extracted to `/tmp/wp103-r3-old/`:
- `head-courses-ar-768.png` (HEAD)
- `head-lesson-untranslated-ar-1280.png` (HEAD)
- `untranslated-1280.png` and `courses-768.png` (round 2, `520bde6`)
- `old-crop.png` and `new-crop.png` (the copy-button comparison)

## What was done

- MAJOR 1, an English course summary pinned mid-card on `/ar`: fixed in ce9bec6. `me-auto` on the course card summary, the course page title and summary, and the chapter summary; it resolves against each block's own `dir`. An English outcome now carries its language on its text, so its marker stays on the list's side. The journey adds an English course and measures that its summary starts where its title starts, within 40 px of the card's edge, at 375, 768 and 1280, with screens `courses-ar-english-card-*` and `course-ar-english-*` (449985c).
- MINOR 1, the copy button offset: fixed with code review 3 MINOR 1 (4fb71b6).
- MINOR 2, unstable list screens: `courses-ar-*` and `courses-ar-english-card-*` now capture the course's own card, so other journeys' courses do not change them.
- NIT 1: not verified with a screen reader; stated in the pull request.
- NIT 2: the hint help text is the suggested wording (98f65c1).
