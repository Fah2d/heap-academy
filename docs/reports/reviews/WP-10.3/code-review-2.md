# WP-10.3 code review 2

- Reviewer: `code-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `8515c24..520bde6`, and the branch from `f2ccc21`
- Verdict: **CHANGES REQUIRED**. One MAJOR, three MINORs, one NIT, no BLOCKER.

## Report

antislop active: during (session override).

CHANGES REQUIRED

All round 1 findings are fixed or deferred with a stated reason. The round 1 MAJOR is fixed properly. The cause of this verdict is new code in 1b5a5b7 that changes what learners see on English pages too. It goes beyond what the round 1 fix asked for, and it makes a line of admin help text false. It is cheap to resolve but needs your decision. No BLOCKER.

**Round 1 findings**

- **MAJOR, language of each hint and test text: resolved.**
  - `published.ts:314,317` keep `Localized[]` for hints and add `testLanguages`.
  - `lesson-page.tsx:84-89` passes both to the workspace.
  - `hints.tsx:58`, `tests-panel.tsx:146,167,254` use `textLanguage` instead of `dir="auto"`.
  - `testLanguages` (`localize.ts:107-122`) follows the same rule as `localizedTests`.
  - An Arabic name that starts with backticked code now takes the page's right-to-left direction, and the code is isolated left to right by `base.css:95-101`.
- **MINOR, `cachedReader` default tag: resolved.** `tags` is now required and non-empty (`published.ts:339`). The unused exports are gone from `src/content/index.ts`.
- **MINOR, invisible characters: resolved.** `20261204010000_arabic_content.sql:92` is back to the `\u....` escapes.
- **MINOR, wrong requirement cited: resolved.** NFR-I18N-04 is proposed (addc7d9) and the tests are retagged. One wording problem with it is below.
- **MINOR, `hints_ar` drift and the stale `04-content-system.md`: deferred.** The fix notes say both are recorded "in the pull request", but no pull request and no `docs/reports/pull-requests/wp/10.3-*.md` exist yet (`gh pr list --head wp/10.3-arabic-content` returns `[]`). Not verifiable yet; see MINOR 4.
- **NITs:** dealt with as described, except the back label and the neighbour titles (MINOR 2).

**MAJOR**

1. **Backticks now render as code in every hint and test name, on English pages too, and this contradicts the admin help text.**
   - Where: `/Users/fahad/heap-fix/.claude/worktrees/wp103/src/features/workspace/components/text-with-code.tsx:1-32`, used at `tests-panel.tsx:150,255` and `hints.tsx:61`.
   - The admin help text still says hints are plain text:
     - `src/messages/admin.ts:259`: `"Up to five, each at most 300 characters. Learners see them as plain text, one at a time."`
   - Why it matters:
     - The round 1 finding only asked for each text's language and direction. Drawing code spans is a new content-format decision. It changes every English learner page: the seed's "Prints `3`, `2`, `1`, `Go!` on four lines" used to show literal backticks and now shows code chips.
     - Neither the spec nor the help text says hints or test names use any markup.
     - `.claude/rules/content.md` says "Never add a second rendering path". This is a small second inline-code renderer beside `lesson-content.tsx:36-40`, with the class string copied (`rounded-control bg-surface-2 px-1 font-mono text-text`).
     - Hints and test names are not lesson Markdown, so this is a reading of the rule, not a clear break. It is still the kind of change `CLAUDE.md` rule 12 says to ask about.
   - Fix, either:
     - Keep it: get your decision, record it under "Decisions taken without the owner", propose a `spec-change` to `04-content-system.md` sections 1 and 3 ("a pair of backticks is shown as code"), update `admin.ts:259`, and share the code-span style with `lesson-content.tsx`.
     - Or drop `TextWithCode`: the language fix alone already gives an Arabic name the right base direction.

**MINOR**

1. **The panel test cannot tell a name's language from its hint's.**
   - Where: `src/features/workspace/components/workspace-output.test.tsx:187-235`.
   - `englishTest` is `{ name: "en", hint: "en" }`. `arabicTest` is `{ name: "ar", hint: "ar" }` but has no result, so its hint is never drawn.
   - A wrong implementation that passes `languages?.[test.id]?.name` as `hintLanguage` (`tests-panel.tsx:167`) passes every test.
   - Fix: add a failed test case with `{ name: "ar", hint: "en" }` and assert that the hint has `lang="en"` and the name has no `lang`.

2. **NFR-I18N-04, as written in this branch, is not met by the neighbour links or the back label, and the seed shows it.**
   - The new row says "English text on an Arabic page carries `lang="en"` and runs left to right".
   - `src/features/workspace/components/lesson-nav.tsx:33,43` and `src/features/catalog/components/lesson-page.tsx:123` put an English title inside an Arabic message with no `lang`.
   - In the seed, `/ar/learn/sample-course/print-several-lines` (position 1) links to `write-comments`, titled "Leave a comment" and untranslated. Its "next lesson" link reads Arabic plus "Leave a comment", unmarked.
   - The pull request lists this as a deviation, but the requirement proposed for your approval says the opposite.
   - Fix, either:
     - Mark the title with `t.rich` and a tag in both catalogs (`check-messages` keeps the keys in step).
     - Or narrow the NFR-I18N-04 wording before you approve it, naming the exception.

3. **No test covers the profile's language mark.**
   - Where: `src/features/profile/components/profile-view.tsx:69`, `profile.test.tsx:185`.
   - The span gets `textLanguage(course.lang, locale)`. The only Arabic-page test draws an English title ("Basics", `lang: "en"`) and asserts only `href`.
   - Removing the span, or passing the page's locale instead of `course.lang`, fails no test. The e2e profile check only looks for the Arabic title.
   - Fix: on that test, also assert `lang="en"` and `dir="ltr"` on the title.

4. **Items deferred to "the pull request" are not there yet.**
   - The "What was done" section of `docs/reports/reviews/WP-10.3/code-review-1.md` relies on a pull request that does not exist yet. It should carry:
     - the WP-10.4 constraint on keeping `hints_ar` in step with the English hints;
     - the `04-content-system.md` section 8 `spec-change`;
     - the course query's `instructions_md_ar` deviation;
     - the fallback decisions;
     - the new NFR-I18N-04 row in `docs/spec/01-requirements.md`, which `CLAUDE.md` rule 11 says changes only on purpose. It must be flagged in the PR for your approval.
   - Make sure all of them are in the body when it is written.

**NIT**

- Tests that check `lang`/`dir` marking of content still cite only NFR-I18N-03, though NFR-I18N-04 now owns "English text on an Arabic page carries `lang="en"`":
  - `src/features/catalog/catalog.test.tsx:501`
  - `src/features/profile/server/profile.test.ts:141`
  - `src/features/workspace/components/workspace-output.test.tsx` (the "test case name's family" block)

**Checks that hold**

- **Tests:**
  - The new Hints test catches an off-by-one index, a swapped condition, and ignored languages.
  - The `loadLesson` test (`lesson-page.test.ts:102`) checks how languages are mapped.
  - `codeParts` covers an unpaired backtick and an empty pair.
  - The `TextWithCode` test asserts the code element and the full `textContent`.
- **Database tests:**
  - 45 assertions match `plan(45)`.
  - The new `throws_ok` (Arabic name together with a changed expected output) runs while the lesson is published, so the trigger must refuse it.
  - The learner and `aal1` admin `is_empty` reads of draft Arabic add the missing callers for T-21.
- **Canary:** the e2e now puts the token in every Arabic field, including `name_ar` and `hint_ar` in test cases and the draft course's chapter.
- **Safety:** nothing user-controlled is rendered as HTML. `TextWithCode` emits only text nodes and `<code>` (T-07 holds).
- **Rules:**
  - The client components import only `@/ui`, `@/grader` types and `next-intl`. No inline strings. Logical padding only (`px-1` is `padding-inline` in this CSS framework).
  - Commits: all 16 have author and committer فهد, with no Claude/Anthropic/co-author/"Generated" text.
  - The diff adds no `eslint-disable`, `ts-ignore`, `.skip`/`.only`, TODO, retry or timeout change.

**What I ran**

- `pnpm verify`: exit 0.
  - prettier clean.
  - eslint/stylelint, and `check-messages: 283 keys match.`
  - `tsc --noEmit` clean.
  - attribution check passed.
  - vitest `Test Files 187 passed (187)`, `Tests 3157 passed (3157)`.
- `git log --format` for authors, committers and trailers over `f2ccc21..520bde6`.
- A scan of the full diff for added suppressions.
- A count of pgTAP assertions against the plan.
- `gh pr list` for the branch.
- I read every source, test, seed, migration and e2e change in `8515c24..520bde6`, and the profile, shell, catalog-server and invalidate changes of the full branch.

**What I did not check**

- `pnpm test:db` and Playwright: not run, as instructed. The new database cases and e2e journeys were read, not run.
- The screenshots in `docs/reports/screens/WP-10.3/`: not viewed.
- The Arabic wording in the seed.
- How Arabic bidi actually renders beyond the computed-style assertion in the e2e spec.

## What was done

- MAJOR, backticks drawn as code on every page: kept, as the design review's round 1 MAJOR 1 required for Arabic names. The admin help text now says text between backticks shows as code (561b1a2). The class string is shared from `inline-code.ts`. Recorded under "Decisions taken without the owner", and a `spec-change` to `04-content-system.md` is listed under "Needs the owner".
- MINOR 1: a failed test case with an Arabic name and an English hint now asserts each language separately (1ddad8f).
- MINOR 2: NFR-I18N-04 now names the texts it covers and says a title quoted inside an interface sentence is not yet covered (c61fcd4).
- MINOR 3: the profile test asserts `lang="en" dir="ltr"` on an English title and no `lang` on an Arabic one (1ddad8f).
- MINOR 4: every deferred item is in `docs/reports/pull-requests/wp/10.3-arabic-content.md`.
- NIT: the content-marking tests also cite NFR-I18N-04 (1ddad8f).
