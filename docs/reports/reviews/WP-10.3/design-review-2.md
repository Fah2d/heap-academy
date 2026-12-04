# WP-10.3 design review 2

- Reviewer: `design-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `8515c24..520bde6`, and the branch from `f2ccc21`
- Verdict: **CHANGES REQUIRED**. One MAJOR, one MINOR, four NITs, no BLOCKER.

## Report

CHANGES REQUIRED

antislop active: during (session override).

The round 1 fixes work. In the screens, backticked code now reads in the right order, English hints are marked English, the seed writes "Python" in Latin letters, and the missing screens were added. I found one new MAJOR, in the same class as round 1 MAJOR 2. Round 1 missed it.

## Round 1 findings

| # | Status | Evidence |
|---|---|---|
| MAJOR 1, code in Arabic names and hints drawn out of order | **Resolved** | `lesson-failed-hint-ar-375.png`: the name reads "يطبع `I am learning Python.`" with the full stop inside the code, at its end. `lesson-hints-ar-*`: `print()` in Arabic hint 2 is drawn as code. `text-with-code.tsx:24` uses the same classes as lesson inline code (`lesson-content.tsx:38`), and `base.css:96-102` isolates the code left to right. The unit tests cover lone and empty backticks. |
| MAJOR 2, English hints and test names had no `lang="en"` | **Resolved** | `hints.tsx:57-59` and `tests-panel.tsx:146-147` and `:254` now mark each text with its own language. `lesson-hints-ar-*`: the English hint 3 runs left to right with its full stop at the end. |
| MAJOR 3, missing screens | **Resolved, with one gap (MINOR 2 below)** | All nine sets exist at 375, 768 and 1280. `lesson-translated-ar-checked-1280` now shows the summary, the completion line and the whole invitation. |
| MINOR 4, "بايثون" | **Resolved** | `seed.sql:131,228`: "لغة Python". |
| MINOR 5, next/previous links and back link have no `lang` | **Open, deferred** | `lesson-hints-ar-*` still shows "الدرس التالي: Leave a comment" with no mark. It is listed in the PR. I accept the deferral. |
| MINOR 6, DESIGN.md test-name font exception | **Open, with the owner** | Not a blocker for this package. |
| MINOR 7, seed course summary | **Changed, still not learner wording** | See NIT 1. |

## New findings

**MAJOR 1. On an untranslated lesson, interface strings sit inside the `lang="en"` block.**
- Screens: `lesson-untranslated-ar-1280.png`, `-768.png` and `-375.png`. The copy button reads "نسخ الشيفرة" inside the English lesson.
- Files: `src/features/catalog/components/lesson-page.tsx:171` wraps the whole of `LessonContent` in `textLanguage("en", "ar")`, which gives `lang="en" dir="ltr"`. That block also holds Arabic interface text from `src/features/workspace/components/lesson-content.tsx`:
  - the copy button and its status (`copy-code-button.tsx:38-54`, used at `:91`)
  - the `aria-label` on the code block (`:74`) and on the table (`:159`)
  - the "opens in new tab" label (`:56`)
- A screen reader reads all of this Arabic with an English voice. That fails WCAG 3.1.2 in the opposite direction from round 1 MAJOR 2. This package introduced the wrapper (c0aba51), so the fault is new here.
- The button also moves sides between lessons: on the inline end of an English lesson (right) and of an Arabic lesson (left). That follows the block's direction and is acceptable once the language is fixed.
- Fix:
  - Mark interface text inside `LessonContent` with the page's language. Put `lang={locale}` and the page `dir` on the root of `CopyCodeButton` and on the new-tab label span.
  - For the code block and table names, use `aria-labelledby` pointing at a visually hidden span that carries `lang={locale}`. An `aria-label` always takes the element's `lang`.
  - Add a unit test like the `[NFR-I18N-04]` ones in `workspace-output.test.tsx`.

**MINOR 2. Two of the three failed-hint screens don't show the test name.**
- Screens: `lesson-failed-hint-ar-1280.png` and `-768.png`. The tests panel is scrolled to the hint, so the summary and the "يطبع `I am learning Python.`" row are off screen. At 768, the "المخرجات المتوقعة" label is cut off under the tab bar.
- "What was done" item 1 says `lesson-failed-hint-ar-*` shows the name in order. Only the 375 screen supports that.
- Fix: in `e2e/arabic-content-journey.spec.ts`, scroll the open row's name into view before the 768 and 1280 captures, or add a capture of the name.

**NIT 1. Seed course summary.**
- File: `supabase/seed.sql:36-37`.
- "دورة نموذجية لقاعدتي بيانات التطوير المحلي وبيئة الاختبار" is now more technical than before, and "بيئة الاختبار" still means "test environment", not "staging". It shows on `courses-ar-*`, `course-ar-*` and `profile-ar-*`. Local and staging seed only.

**NIT 2. The checked screen at 768 cuts off the invitation's actions.**
- Screen: `lesson-translated-ar-checked-768.png`. The link and the hide button are hidden under the lesson nav. `-checked-names-768` shows them, so the state is covered across the two shots.

**NIT 3. The profile screens show a fixture handle.**
- Screens: `profile-ar-*`. The display name is "arabic-7a67f5bd20c848a1". A plausible name in the e2e fixture would make the screen read as a real profile. The direction is correct.

**NIT 4. The inline code class string is duplicated.**
- Files: `text-with-code.tsx:24` and `lesson-content.tsx:38` both write `rounded-control bg-surface-2 px-1 font-mono text-text`. A shared constant keeps the two from drifting apart.

## Checked and fine

- Arabic hints and test names: code chips match lesson inline code. No new colour, token, icon or asset. There is one accent, used on the primary action, the selected tab and links.
- The English fallback hint on `lesson-hints-ar-*` starts at the left and keeps its full stop at the end. Its Arabic heading "التلميح 3 من 3" stays right-aligned.
- Test names stay in Plex Sans Arabic with Plex Mono for the code inside them. Pass and fail show an icon and a word, not just colour.
- The 375 action bar (تشغيل, تحقّق, إيقاف) is at least 44 px tall. Each layout is designed for its width, not squeezed.
- No em dashes or buzzwords in the changed seed text or the hint wording.

## Out of scope (WP-10.2 or earlier packages)

- The disclosure chevron on test rows still points right on /ar.
- The "الفصل 1" mono label on `course-ar-*`.
- At 375, the completion line breaks between "10" and "XP." (`lesson-translated-ar-checked-375.png`). A no-break space in the catalog string would fix it.

## Not verified

- The Delivery Gate report and the axe result. There is no PR yet for this branch.

## Screenshots I looked at

All are in `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/screens/WP-10.3/`:
- `course-ar-375.png`, `course-ar-768.png`, `course-ar-1280.png`
- `courses-ar-375.png`, `courses-ar-768.png`, `courses-ar-1280.png`
- `lesson-translated-ar-375.png`, `lesson-translated-ar-768.png`, `lesson-translated-ar-1280.png`
- `lesson-translated-ar-checked-375.png`, `lesson-translated-ar-checked-768.png`, `lesson-translated-ar-checked-1280.png`
- `lesson-translated-ar-checked-names-375.png`, `lesson-translated-ar-checked-names-768.png`, `lesson-translated-ar-checked-names-1280.png`
- `lesson-failed-hint-ar-375.png`, `lesson-failed-hint-ar-768.png`, `lesson-failed-hint-ar-1280.png`
- `lesson-hints-ar-375.png`, `lesson-hints-ar-768.png`, `lesson-hints-ar-1280.png`
- `lesson-untranslated-ar-375.png`, `lesson-untranslated-ar-768.png`, `lesson-untranslated-ar-1280.png`
- `profile-ar-375.png`, `profile-ar-768.png`, `profile-ar-1280.png`

## What was done

- MAJOR 1, interface strings inside the `lang="en"` block: fixed in d5ba42d. Inside `LessonContent`, the copy control carries the page's `lang` and `dir`, the "opens in a new tab" words carry the page's language, and the names of code blocks and tables are hidden spans in the page's language referenced by `aria-labelledby`. A unit test renders an English lesson on an Arabic page and checks each one.
- MINOR 2: a new screen `lesson-failed-name-ar-*` shows the failed test case's name with its code, before `lesson-failed-hint-ar-*` shows the hint (d1daf39).
- NIT 1: the seed summary now reads "دورة نموذجية لقاعدة البيانات المحلية ولبيئة التجربة قبل النشر."
- NIT 2: covered by the two screens, as the reviewer says.
- NIT 3: the profile screens show the account's default name from its address; not changed.
- NIT 4: the inline code class is shared (`inline-code.ts`).
