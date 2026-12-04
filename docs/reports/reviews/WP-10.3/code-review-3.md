# WP-10.3 code review 3

- Reviewer: `code-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `520bde6..ffd7873`
- Verdict: **APPROVE**. Two MINORs, two NITs.

## Report

antislop active: during (session override).

APPROVE

All round 2 findings are resolved or sent to you with a stated reason, and `pnpm verify` passes. The new code in d5ba42d works and its test would catch a wrong implementation. I found two MINORs and two NITs. None blocks the pull request.

**Round 2 findings**

- **MAJOR, backticks drawn as code: handled as a decision for you, not a code change.**
  - The implementer kept the code drawing because the design review requires it.
  - 561b1a2 makes the help text match the code: `src/messages/admin.ts:259`, `:380` and `:393` now say that text between backticks shows as code.
  - The class string has one home: `src/features/workspace/components/inline-code.ts:2`, used by `lesson-content.tsx` and `text-with-code.tsx`.
  - The PR draft records it as decision 6. The `04-content-system.md` spec change is owner item 2, with the option to remove the feature instead. That is the route I asked for.
- **MINOR 1, the panel test could not tell a name's language from its hint's: resolved.** `workspace-output.test.tsx:230-248` gives a name in Arabic and its hint in English.
  - If the code used the name's language for the hint, the hint would have no `lang` and the test fails.
  - If it did the reverse, the name would get `lang="en"` and the test fails.
- **MINOR 2, NFR-I18N-04 versus the neighbour links: resolved by narrowing the requirement.** `docs/spec/01-requirements.md:255` now lists the texts it covers and names the "Next: {title}" exception. The PR draft lists it as decision 12, deferred to WP-10.2.
- **MINOR 3, the profile's language mark: resolved.** `profile.test.tsx:194-205` checks `lang="en" dir="ltr"` on the English title and no `lang` on the Arabic one.
  - It would fail if the span were removed, or if it took the page's locale instead of `course.lang`.
- **MINOR 4, deferred items missing from the PR: resolved.** The draft now carries all five:
  - the `hints_ar` constraint for WP-10.4 (decision 3);
  - the `04-content-system.md` section 8 spec change (owner item 2);
  - the course query reading the full `instructions_md_ar` (decision 13);
  - the fallback decisions (1 to 4);
  - NFR-I18N-04 flagged for your approval (owner item 1).
- **NIT, requirement IDs in test titles: resolved.** `catalog.test.tsx:501,526`, `profile.test.ts:141` and `workspace-output.test.tsx:158` now also cite NFR-I18N-04.

**MINOR**

1. **The copy button on an English lesson under `/ar` now sits about 12px further in from the code block's edge than on any other page** (`src/features/workspace/components/copy-code-button.tsx:40`).
   - Cause: `{...language}` puts `dir="rtl"` on the button's flex row. Inside that row, the empty status span (`:41`) moves to the outer, right-hand side, so the `gap-3` space now sits between the button and the edge.
   - Before this change, and on every other page, the empty span is on the inner side and the button touches the block's padding.
   - Evidence: in `docs/reports/screens/WP-10.3/lesson-untranslated-ar-1280.png`, the code text starts about 13px inside the block's left border, but the "نسخ الشيفرة" button ends about 25px inside its right border.
   - Fix: put `{...language}` on the button and the status span instead of their shared row. The other option is to drop the gap while the status is empty.
2. **There is no evidence that a screen reader uses the hidden spans' `lang` for the code-block and table names** (`src/features/workspace/components/lesson-content.tsx:45-52`, `:105-112`, `:137-143`).
   - An accessible name made from `aria-labelledby` is a flat string. The ARIA name rules say nothing about the language of the element it points to, and screen readers usually speak a group's name in the group's own language. Here the group is inside the `lang="en"` lesson block.
   - The test at `lesson-content.test.tsx:203-212` only checks the attribute on the hidden span, which is all jsdom can check.
   - The copy button does work: the button inherits the language of its row. The "opens in a new tab" words also work when a screen reader reads the page line by line.
   - The PR's "What and why" says this fixes the code block and table names. It should say "not verified with a screen reader". If you need it to work, a stronger fix is to put the page's language on the group and region themselves and re-mark the lesson text inside them.

**NIT**

- `docs/spec/01-requirements.md:255`: "is not yet covered" names no follow-up. Adding "(WP-10.2)" would let the row be checked later, as decision 12 in the PR already does.
- `src/features/workspace/components/lesson-content.tsx:58,101`: `useInterfaceLanguage` adds `lang="en" dir="ltr"` to every copy control, "opens in a new tab" label and hidden name on English pages too. Nothing breaks. But `textLanguage`'s rule is to mark nothing when a text is already in the page's language, and this adds attributes to every English lesson.

**PR draft**

- The placeholders `TIME_TAKEN_PLACEHOLDER`, `VERIFY_PLACEHOLDER`, `SCREENS_PLACEHOLDER`, `REVIEWS_PLACEHOLDER` and `DOD_PLACEHOLDER` are still empty. They must be filled with real output before the PR opens.
- The decisions are now numbered in order 1 to 15.
- The opening summary still says English text on `/ar` "is marked `lang="en"`" without the exception for titles quoted in "Next: {title}". Worth adding a few words.

**Checks that hold**

- **Server rendering:** `LessonContent` is a server component on the lesson page. `useId` is in React 19.3.1's server build, and next-intl exports `useLocale` there, so the new hooks are allowed.
- **Boundaries:** `src/ui/primitives/link.tsx` takes `newTabLanguage` as a plain object and imports nothing new. The feature importing `@/messages/locale` is allowed by architecture section 4.1, and lint is clean.
- **The new test bites:**
  - `lesson-content.test.tsx:179-220` fails if the hidden names take the lesson's language or the default locale, if `aria-label` comes back (an empty id makes the selector throw), if the copy row loses `lang` or `dir`, or if one wrapper marks the whole lesson Arabic.
- **Database test:** `15_arabic_content.test.sql` has 46 assertions, matching `plan(46)`. The new check at `:273-276` runs as an `aal2` admin (`:256-258`) against the draft lesson inserted at `:39-40`.
- **Seed and e2e:** the new course summary is changed in `seed.sql:37` and `e2e/arabic-content-journey.spec.ts:152` together. The old wording appears nowhere else.
- **Commits:** all 7 new commits (`520bde6..ffd7873`) have author and committer فهد. None carries Claude, Anthropic, co-author or "Generated" text.
- **No weakened checks:** the new diff adds no `eslint-disable`, `ts-ignore`, `.skip` or `.only`, TODO, retry or timeout.

**What I ran**

- `pnpm verify`: exit 0.
  - prettier clean.
  - eslint and stylelint clean, and `check-messages: 283 keys match.`
  - `tsc --noEmit` clean.
  - Attribution check passed.
  - vitest: `Test Files 187 passed (187)`, `Tests 3160 passed (3160)`, three more than round 2.
  - The log also shows lines such as `missing in .../ar.json: shell.skipLink` and `restore: refused`. These come from tests feeding bad input to the check scripts, and the run still passed.
- `git log` over `520bde6..ffd7873` for authors, committers and trailers.
- A scan of the new diff for suppressions.
- A count of pgTAP assertions against the plan.
- An md5 check of the two new 375px screenshots. `lesson-failed-name-ar-375.png` and `lesson-failed-hint-ar-375.png` are the same image, which is expected because both texts fit on one screen at that width.
- I read every change in `520bde6..ffd7873`, the files around them, and the whole PR draft. I viewed two screenshots.

**What I did not check**

- `pnpm test:db` and Playwright: not run, as instructed.
- Real screen reader speech for the hidden-span names (MINOR 2).
- The other new screenshots, and the Arabic wording.

Files: `/Users/fahad/heap-fix/.claude/worktrees/wp103/src/features/workspace/components/copy-code-button.tsx`, `/Users/fahad/heap-fix/.claude/worktrees/wp103/src/features/workspace/components/lesson-content.tsx`, `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/spec/01-requirements.md`, `/Users/fahad/heap-fix/.claude/worktrees/wp103/docs/reports/pull-requests/wp/10.3-arabic-content.md`

## What was done

- MINOR 1, the copy button 12 px further in: fixed in 4fb71b6. The row carries only `lang`; `dir` is on the status words and the button's label, so the row keeps the code block's direction. The unit test checks that the row has no `dir`.
- MINOR 2, screen readers and the hidden names' `lang`: not verified with a screen reader. The pull request says so.
- NIT 1: NFR-I18N-04 names WP-10.2 for quoted titles (98f65c1).
- NIT 2, interface marks on English pages too: kept. `LessonContent` cannot know the block's language, and a redundant `lang` matching the page changes nothing for readers.
- PR draft: placeholders filled; the summary names the exception for quoted titles.
