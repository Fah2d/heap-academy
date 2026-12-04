# WP-10.3 security review 1

- Reviewer: `security-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `f2ccc21..8515c24`
- Verdict: **APPROVE**. Four MINORs, no BLOCKER or MAJOR.

## Report

APPROVE

I found no blocker or major issue. There are four minor findings, listed after the answers.

**Your questions**

- **T-22: can a change to only the Arabic test texts keep a lesson validated while its graded content changes?** No.
  - The database trigger (`supabase/migrations/20261204010000_arabic_content.sql:162`) leaves out only `name_ar` and `hint_ar` when it compares test cases. The app's `gradableText` (`src/grader/test-case-list.ts:126`) leaves out the same two fields, so the save hash and the database agree.
  - Nothing in the grader or runtime reads `name`, `hint`, `name_ar` or `hint_ar` to decide pass or fail. I checked `src/grader` and `src/runtime`.
  - So text hidden in `name_ar` cannot change a result. Any change to `id`, `name`, `stdin`, `afterCode`, `expected`, `match` or `hint`, or to the starter or solution, still clears validation. The pgTAP tests show both cases, at lines 176–195 of the test file.
- **T-21: does anything new reach a non-admin browser?** No.
  - The new columns are on the same rows, and row level security decides at the row level. Anonymous and authenticated callers have table-wide grants, so there are no column grants to get wrong. I checked this in the local database.
  - Public reads use the session-less client. `localizedTests` removes the `_ar` keys before anything is sent to the page.
  - The course page reads `instructions_md_ar` only to work out a true/false value. That text is not in the cached result.
  - Solutions and wrong answers have no Arabic columns. Export goes through the admin wrapper and the admin session.
  - Arabic Markdown goes through the same `renderMarkdown`. Hints and test names are shown as text. The diff adds no `dangerouslySetInnerHTML`, `eval` or privileged client.
- **Function grants and `search_path`.** Correct. In the local database:
  - `gradable_tests` and `valid_translated_list`: not `security definer`, `search_path=""`, immutable, execute only for `authenticated`. The trigger and the check constraints run as the writing role, so that grant is needed.
  - `valid_test_case` kept its grant after `create or replace`. `lessons_before_write` has no execute grants, and a trigger needs none.
  - The `private` schema is not exposed through the API (`schemas = ["public"]` in config).
- **Can the cache serve one database's or one locale's answer for another?** No. Each locale has its own key part (`published-*-3-en` / `-ar`), and duplicates are refused. The database address is the first argument of every cache key. Each locale has its own tag, and `contentChanged` expires both. A test shows the two languages kept apart (`warm-cache.test.ts`). The locale comes typed from next-intl's `AppConfig`.
- **Is the import's extra insert safe against a crafted file?** Yes.
  - The parser is a `strictObject`. `title_ar` gets the trimmed 1–60 rule. `instructions_md_ar` is 1 to 20,000 characters, `hints_ar` is at most 5 items of at most 300, and `null` is allowed.
  - The app's limits count UTF-16 code units, which are at least the database's character count, so the app is never looser than the database. The action caps the request size.
  - The insert uses the admin's session, so the `aal2` admin insert policy decides again. If `save_lesson` then fails, the row is deleted. The lesson is never marked validated.

**Findings**

1. **MINOR** `src/content/published.ts:332`, T-21/FR-ADM-11 (stale content). `cachedReader` still defaults to the tag `content`, but `contentChanged` (`src/content/invalidate.ts:13`) no longer expires that tag. A future reader that uses the default would keep showing unpublished or changed content for up to 60 s after an admin's change. Fix: make `tags` a required argument, or add `CONTENT_TAG` to `CONTENT_TAGS`.
2. **MINOR** `supabase/tests/database/15_arabic_content.test.sql:208-230`, T-21/T-20. The tests check anonymous reading a draft's Arabic, but not a learner or an admin at `aal1` doing the same. The policies did not change and the row-level tests in `02_content_policies` apply, but the four-caller rule asks for it. Fix: add `is_empty` checks for the learner and the `aal1` admin on `draft-lesson`.
3. **MINOR** Same file, around line 183, T-22. There is no test that changes `name_ar` together with a graded field on a published lesson and expects `lesson_not_validated`. The existing English-name test leaves `name_ar` unchanged. Fix: add that `throws_ok`.
4. **MINOR** `e2e/canary-journey.spec.ts:102`, T-21. The canary visits the `/ar` pages but puts no tokens in the new Arabic columns of its draft rows. Fix: put tokens in `title_ar`, `instructions_md_ar`, `hints_ar` and the test cases' `name_ar`/`hint_ar` on the draft lesson.

**What I ran**

- Read the diff `f2ccc21..HEAD` for the migration, the pgTAP test, `src/content`, the admin import and export, the grader parser and `gradableText`, the lesson page and the workspace panels.
- Read-only `psql` queries on the local database for function security, settings and grants, schema usage, table and column grants, the policy list, and the applied migration version.
- `pnpm verify`: format, lint, types and the attribution check passed. Unit tests: 3150 passed and 1 failed. The failure is the timing test `[NFR-PERF-06]` in `src/grader/node-runner/runner.test.ts` (688 ms against a 500 ms limit). It ran while the shared e2e run was using the machine. I ran it once more on its own and it passed. This change does not touch the runner, so I treat the failure as load, but `verify` was not fully green here.

**What I could not check**

- I did not run `supabase test db` or Playwright, as instructed. The pgTAP file 15 and the canary run are not verified by me.
- Production's grants and exposed schemas, and how Next's data cache behaves on the hosting platform, live outside the repository.

## What was done

1. `cachedReader` default tag: fixed; tags are required and non-empty, unused exports removed.
2. pgTAP `is_empty` for a learner and an aal1 admin reading a draft's Arabic: added (22938a4).
3. `throws_ok` for `name_ar` changed together with a graded field on a published lesson: added (22938a4). `supabase test db`: Files=17, Tests=495, PASS.
4. Canary tokens in the Arabic columns: the draft and archived lessons carry the token in `title_ar`, `instructions_md_ar`, `hints_ar`, `name_ar` and `hint_ar`; the draft course and chapter in `title_ar`, `summary_ar` and `outcomes_ar` (435640b).
- The `[NFR-PERF-06]` runner timing test the reviewer saw fail under load passed in every `pnpm verify` run of this package; not changed.
