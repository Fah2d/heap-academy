# WP-11.3 code review 1

Reviewer: `code-reviewer`, on `596ae0d5..9e90c2b0` (the committed state; the uncommitted `hint_ar` change was seen on disk). Verdict: CHANGES REQUIRED.

No blockers. One major finding in the e2e wait helper; the rest is minor. The content, the migration and the seed hold up against the plan. I checked the migration and the English fields of the content files against the files by script, not by eye.

## Findings

- **MAJOR**, `e2e/stack-course.ts:106-116`. The new `onSite(request, { arabic: true })` repeats the trap WP-11.1 documented, and doubles the wait without a cause.
  - **Cookie trap.** It polls the English and `/ar` addresses through one cookie-keeping `request` context and follows redirects. Once an `/ar` answer sets the language cookie, each English address redirects to the Arabic page (`src/proxy.ts:40-46`). So the English 200s it reports are really Arabic answers. The comment "as a guest would see it" is not true in this mode. `e2e/canary-journey.spec.ts:203-216` gives the reason and the fix: a fresh context per address, with `maxRedirects: 0`.
  - **Doubled wait.** It also raises the poll timeout to `2 * ON_SITE_MS`, saying the Arabic list "may lag the English one by a minute". Both lists are polled at the same time from the start, though. The canary already waits for English and `/ar` together within a single `ON_SITE_MS`, and `ON_SITE_MS` is defined as the cache minute plus one read. The same doubling appears in the test budgets built on it: `j14-arabic-learner-journey.spec.ts:59`, `arabic-content-journey.spec.ts:181,203`, `learner-screens-journey.spec.ts:227`, `python-basics-arabic-journey.spec.ts:18,124`.
  - **Why it matters.** This is a raised timeout without a measured reason (CLAUDE.md rule 2, `.claude/rules/testing.md`). Just after a package about a cache defect, a 150 s budget can hide a second cache regression on Arabic pages.
  - **Fix.** Poll each address in its own cookie-free context with `maxRedirects: 0`, and keep `ON_SITE_MS`.

- **MINOR**, `supabase/migrations/20261205090000_python_basics_arabic.sql:61-66`. Chapters are matched by `row_number()`, which departs from section 4 ("chapter position") and has no guard. If production has a chapter inserted in the middle, every later chapter gets the wrong Arabic title, and the notice still reports 7 chapters. Consider skipping chapters unless the course has exactly 7, or also matching the English title. Record it under "Decisions taken without the owner", along with `updated_at` moving.

- **MINOR**, `supabase/tests/database/17_python_basics_arabic.test.sql:118-128,166-178`. Nothing asserts that the other course's `title_ar` and `summary_ar` stay null. If someone drops `where id = course` from the course update, every test still passes. Fix: one assertion that `other-course` and its chapter have null Arabic.

- **MINOR**, uncommitted work in the worktree during the review (the `hint_ar` change, plan 23 to 25). Re-run the pgTAP file after a reset, and commit. Edge case left open: a test case whose English hint is empty but which already has a `hint_ar` keeps it.

- **MINOR**, the function stays in production. If anyone calls it after the owner edits the Arabic in the dashboard, those edits are overwritten. Say so in the description, or drop it in a later migration.

- **MINOR**, staging keeps the old wording. The seed skips itself when the sample course exists, so staging keeps the old sample Arabic, including "تحتاج إلى سطر واحد من الشيفرة". List it under "Needs the owner".

- **MINOR**, `scripts/content-python-basics.test.ts:123`. The style tests on lesson content cite NFR-I18N-01, which covers catalogs, not lesson prose. NFR-I18N-04 or the plan section is the more honest reference.

- **MINOR**, nothing ties the migration text to the files. A permanent equality test would be wrong, because the migration is frozen and the files will change. So the evidence belongs in the description. I checked by script: course title, summary and outcomes, all 7 chapters, all 21 lessons (title, Markdown, hints) and all 45 test-case rows match the files exactly. The English fields of all 21 lesson files are identical to `596ae0d5` apart from `version` 1 to 2.

## The choices you asked me to challenge

- Function rather than inline SQL: acceptable; the cost is the leftover function.
- Row number instead of position: defensible, but unguarded, and it departs from the plan.
- Arabic outcomes and hints only when the counts match: correct, and tested for both.
- `updated_at` moves: correct given the editor's version check, but record it.
- Raised e2e timeouts: not justified as written; see the major finding.

## What I ran

- `pnpm verify`: exit 0; 196 test files and 3485 tests passed.
- `supabase test db supabase/tests/database/17_python_basics_arabic.test.sql` on the committed function: 23 of 23 passed.
- A script comparing the migration with the files (all matched), and the English-field check of every content file against `596ae0d5` (all the same).
- `git log --format=fuller 596ae0d5..HEAD`: no attribution text in any message.
- Screens `course-card-ar-375.png` and `lesson-more-choices-with-elif-ar-375.png`: Arabic, code left to right.

## What I did not check

- e2e, at the implementer's request. The full `pnpm test:db` suite. Whether `supabase db push` shows the `raise notice` lines in the deploy log.

## What the implementer did (`84b74504`)

- MAJOR: `onSite(request, { arabic: true })` asks each address in its own cookie-free context with `maxRedirects: 0`, within one `ON_SITE_MS`. The doubled budgets are gone; J-14 adds one `ON_SITE_MS` to its 120 s for the wait it now has, and the other new tests fit their file's budget.
- Chapters: written only when the course has exactly as many chapters as the files (7); a pgTAP assertion adds a chapter and sees none written, and the notice says `chapters 0`. Recorded as a decision with `updated_at`.
- Other course untouched: asserted.
- `hint_ar`: committed in `f9914b30`, pgTAP re-run after a reset.
- Function left in production, staging seed: in the description.
- Requirement ID: the content style tests cite NFR-I18N-04.
