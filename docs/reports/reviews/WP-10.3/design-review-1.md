# WP-10.3 design review 1

- Reviewer: `design-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `f2ccc21..8515c24`
- Verdict: **CHANGES REQUIRED**. Two MAJORs on behaviour, one on missing screens, four MINORs.

## Report

CHANGES REQUIRED

antislop active: during (session override).

I found no blockers. The notice, the `lang`/`dir` on titles, and the Plex Sans fix for Arabic test names all show correctly in the screenshots. Three faults would still reach a learner or a screen reader, and the screenshots don't cover the screens where they appear.

**MAJOR 1. Code inside an Arabic test name or hint is drawn out of order.** No screenshot shows this; it is visible on lessons 2.1 and 2.2 on /ar.
- Files: `src/features/workspace/components/tests-panel.tsx:140-146` and `:245`, `src/features/workspace/components/hints.tsx:52`, seed text in `supabase/seed.sql`.
- Test names and hints are plain text, and the backticks stay literal. Inside an RTL paragraph, the punctuation at the end of the Latin part moves to the wrong side. The learner sees "`.I am learning Python` يطبع" with the full stop at the front. That full stop is exactly what this test checks: its hint says "check the full stop". In the same way, "`Go!`" shows as "`!Go`" and "`print()`" shows as "`()print`".
- Inline code in the lesson prose is fine, because `base.css:96-102` sets `direction: ltr; unicode-bidi: isolate` on `code`. Names and hints never become a `code` element.
- Fix: split names and hints on backtick pairs and render each code span as `<code>`. That also brings back Plex Mono for the code part, which `testNameFont` currently drops for the whole name. Then add a screenshot of the 2.1 tests panel on /ar, failed, with its hint open.

**MAJOR 2. English hints and test names on an Arabic page carry no `lang="en"`.** This breaks WCAG 3.1.2, and the brief says English text gets `lang="en" dir="ltr"`.
- Files: `src/content/published.ts:309`, `src/content/localize.ts:83-96`, `hints.tsx:52`, `tests-panel.tsx:142`.
- `localizedList` works out a `lang` for each hint, and `published.ts:309` then throws it away (`.map(({ text }) => text)`). `localizedTests` does the same to the test name language.
- The hints sit outside the `lang`/`dir` wrapper in `lesson-page.tsx:167`. So on the untranslated "Leave a comment" lesson, the English hints and the test name "Prints only the opening and closing lines" are read with an Arabic voice. `dir="auto"` fixes the direction only.
- Fix: carry `Localized` through to `WorkspaceLesson` for hints, test names and test hints, and spread `textLanguage(lang, locale)` on each paragraph or span.

**MAJOR 3. Screenshots are missing for states this change touches.**
- Course page: only 1280 exists (`course-ar-1280.png`). `course-page.tsx` and `course-rows.tsx` changed, and `.claude/rules/ui-design.md` asks for 375, 768 and 1280.
- No hints-revealed screenshot on /ar, either Arabic or the English fallback.
- No failed test showing an Arabic `hint_ar`.
- No course list (`course-rows.tsx`) or profile (`profile-view.tsx`) on /ar.
- `lesson-translated-ar-checked-1280.png` and `-768.png`: the tests panel is scrolled, so the summary and the completion line are hidden. The sign-in invitation text is cut off under the tab bar. Only the 375 shot shows the checked state whole.

**MINOR 4. "بايثون" in the seed contradicts the rule that Python stays in Latin letters.**
- File: `supabase/seed.sql`, Arabic for lessons 2.1 ("وتسمّي بايثون") and 2.2 ("تشغّل بايثون").
- Section 4.1 keeps "Python" in Latin, and `ar.json` uses "Python" everywhere. So the learner sees two spellings on one screen.
- Fix: use "Python".

**MINOR 5. Next and previous links don't mark an English title.**
- File: `src/features/workspace/components/lesson-nav.tsx:33,43`.
- On lesson 2.2 on /ar, "الدرس التالي: Leave a comment" has no `lang` or isolation. The same goes for the back link `backToCourse` when the course is English.
- Fix: put the title into the message as a rich-text chunk wrapped in `<span {...textLanguage(...)}>`.

**MINOR 6. DESIGN.md doesn't record the test-name font exception.**
- File: `DESIGN.md:22`.
- DESIGN.md says test case names are set in Plex Mono. The change sets Arabic names in sans, and the reason is sound (Plex Mono has no Arabic letters). But it is now an unwritten exception to the signed direction (R-31).
- Fix: add one line to DESIGN.md section 2 in a `spec-change` PR.

**MINOR 7. The seed course summary isn't learner wording.**
- The summary reads "دورة تجريبية لقاعدة البيانات المحلية وبيئة الاختبار." "بيئة الاختبار" means a test environment, not staging.
- This is local and staging seed only, and the English says the same thing. Leave it, or write a summary a learner could read.

**Checked and fine:**
- The notice wording in both languages, its placement above the instructions, the Notice token use, and the kind label "معلومة" as a word.
- `lang`/`dir` on the lesson title in the bar. At 375 it sits left-aligned on its own row, which is correct for an English heading.
- Arabic test names now join their letters correctly in Plex Sans Arabic.
- Code blocks and inline `input()` read left to right inside Arabic prose.
- No em dashes in the new strings or the seed. No new colour, icon or asset. Tap targets in the 375 action bar look at least 44 px.
- The Arabic for lessons 1.1, 2.1 and 2.2 is clear, formal Arabic, and the tasks say the same as the English.

**Not verified:**
- The Delivery Gate report and the axe result: there is no PR for this branch yet (`gh pr list` returned `[]`).

**Out of scope, for WP-10.2:**
- The disclosure arrow on test rows still points right on /ar (`lesson-translated-ar-checked-*.png`).
- The known "الفصل 1" mono label.

**Screenshots I looked at**, all in `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/screens/WP-10.3/`:
- `course-ar-1280.png`
- `lesson-translated-ar-375.png`
- `lesson-translated-ar-768.png`
- `lesson-translated-ar-1280.png`
- `lesson-translated-ar-checked-375.png`
- `lesson-translated-ar-checked-768.png`
- `lesson-translated-ar-checked-1280.png`
- `lesson-untranslated-ar-375.png`
- `lesson-untranslated-ar-768.png`
- `lesson-untranslated-ar-1280.png`

## What was done

1. Backticked code in Arabic test names and hints drawn out of order: fixed in 1b5a5b7. `TextWithCode` draws each backtick pair as `<code>` styled as lesson inline code; base.css isolates it left to right. Screen `lesson-failed-hint-ar-*` shows the name in order.
2. `lang="en"` on English hints and test names: fixed with the code review's MAJOR (same commit).
3. Missing screens: added (c13b16d): `course-ar` and `courses-ar` at three widths, `lesson-hints-ar` (Arabic hints and the English fallback), `lesson-failed-hint-ar` (a failed test case with its Arabic hint), `profile-ar`, and the checked lesson both at its summary (`lesson-translated-ar-checked-*`) and at its test names (`lesson-translated-ar-checked-names-*`).
4. "بايثون" in the seed: now "Python", as the catalogs write it.
5. Next and previous links and the back label lack `lang`: not done; see the code review's NIT. Listed in the pull request.
6. The DESIGN.md test-name font exception: listed under "Needs the owner".
7. Seed course wording: now "دورة نموذجية" with a clearer summary.
- Out of scope, as the reviewer said: the disclosure arrow direction and the "الفصل 1" mono label (WP-10.2).
