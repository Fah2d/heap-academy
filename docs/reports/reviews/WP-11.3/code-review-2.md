# WP-11.3 code review 2

Reviewer: `code-reviewer`, on `9e90c2b0..84b74504`. Verdict: **APPROVE**, on one condition: re-run `pnpm verify` on a quiet machine before the pull request (one timing test failed under the load of a concurrent e2e run).

All three earlier fixes are correct, and I found no blocker or major. Four minor findings remain.

## What changed since review 1

- **Arabic waits (`e2e/stack-course.ts:109-133`).** Each address is now asked in a fresh context with no cookie and `maxRedirects: 0`, within one `ON_SITE_MS`, the pattern of `e2e/canary-journey.spec.ts:201-227`. The base address comes from `test.info().project.use`; all 9 callers run inside a test or a hook, so `test.info()` is safe. Without `arabic`, behavior is as before.
- **Test budgets.** The doubled budgets are gone. J-14 goes from 120 s to `ON_SITE_MS + 120_000`: a wait J-14 did not have at `596ae0d5`, so it covers a real precondition rather than hiding a race. The two tests in `arabic-content-journey.spec.ts` fit a 75 s wait plus one page inside the file's 120 s; `learner-screens-journey.spec.ts:227` has the file's 180 s. One doubled budget is left, at `arabic-content-journey.spec.ts:230`; it predates this package (`449985cc`) and covers two waits in a row, so it is justified.
- **Chapter guard (`20261205090000_python_basics_arabic.sql:69-70`).** Chapters are written only when the course has exactly 7. I tried two wrong versions of the guard: `>= 7` fails the second assertion, and `<= 7` passes it but the first run still writes, which the rest of the file checks. A missing guard fails too.
- **Test-case `hint_ar` (`:629-636`).** Every way of breaking it fails a test: restoring the old `- 'name_ar' - 'hint_ar'` fails the "kept" assertion; dropping the empty-hint branch fails `:155-159`; flipping the condition fails the hint assertion on lesson `…0001`.
- **Other course stays empty.** Asserted at `:203-208`.
- **Migration against the files.** Compared by script: course title, summary and outcomes, all 7 chapters, all 21 lessons (title, Markdown, hints) and all 45 test-case rows match. No test case in the files has an Arabic hint without an English one.
- **Seed and e2e text.** The new wording in the seed matches the e2e expectations. No old string is left in `e2e/`, `supabase/` or `content/`.

## Findings

- **MINOR**, `e2e/python-basics-arabic-journey.spec.ts:157`. The comment says "code left to right", but nothing asserts direction. Add a `dir`/direction assertion or drop that part of the comment.
- **MINOR**, `e2e/python-basics-arabic-journey.spec.ts:170`. `for (const test of lesson.tests)` hides the imported Playwright `test`. Rename it to `testCase`.
- **MINOR**, `e2e/stack-course.ts:38,127`. With `arabic`, `onSite` ignores the `request` argument it still requires. Consider a short note on the parameter.
- **MINOR**, `docs/reports/pull-requests/wp/`. The description `11.3-*.md` does not exist yet; it must be written and committed before the package counts as finished.

## What I ran

- `pnpm verify`: exit 1. One test failed, `src/grader/node-runner/runner.test.ts:107` (`expected 541.29… to be less than or equal to 500`); the other 3484 passed. The branch does not touch `src/grader`. That file run alone, with `scripts/content-python-basics.test.ts`: 2 files, 179 tests passed. I put the failure down to load from the concurrent e2e run.
- The migration-to-files script: `missing: 0, noHintButAr: 0, cases: 45, rows: 45, lessonsN: 21, chapters: 7`.
- A grep of the new Arabic for the 2.1 "Never" words and the 2.2 cut list: only false positives (`!=`, `Go!`, "الرقم بين" matching "قم ب").
- `git log --format=fuller 596ae0d5..HEAD`: no attribution text.

## What I did not check

- e2e, as instructed. `supabase test db` on file 17 (its `disable trigger` would lock `public.lessons` under the e2e run). Whether `supabase db push` shows the `raise notice` lines in the deploy log.

## What the implementer did

- The three e2e minors: fixed in the commit after `a3d17523` (a direction assertion on `area(3, 4)` in the checked test names, `testCase`, a note on `request`).
- `pnpm verify` re-run with no e2e running; the result is in the description.
- The description is written and committed on the branch.
