# WP-10.3 security review 2

- Reviewer: `security-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `8515c24..520bde6`, and the branch from `f2ccc21`
- Verdict: **APPROVE**. Two NITs.

## Report

antslop active: none (no session or global mode applies to this read-only security review; it touches no UI, copy or comment work).

APPROVE

I found no BLOCKER, MAJOR or MINOR issues. All four round 1 MINORs are fixed. There are two NITs, listed after the round 1 check.

**Round 1 findings**

1. **`cachedReader` default tag: fixed.**
   - In `/Users/fahad/heap-fix/.claude/worktrees/wp103/src/content/published.ts:339`, `tags` is now `readonly [string, ...string[]]` with no default, so a missing tag fails the type check.
   - `CONTENT_TAG` is no longer exported (line 36).
   - The only caller is `localeReaders` (line 361), which passes `[contentTag(locale)]`. `CONTENT_TAGS` (line 382) is built from the same function, and `contentChanged` expires every entry in it. A reader cached under a tag that nothing expires is no longer possible.
2. **A learner and an `aal1` admin reading a draft's Arabic: fixed.** `/Users/fahad/heap-fix/.claude/worktrees/wp103/supabase/tests/database/15_arabic_content.test.sql` lines 231 and 245 add `is_empty` checks on `title_ar, instructions_md_ar, hints_ar` of `draft-lesson`:
   - as user 701, a learner who is not on the admin list;
   - as user 702, an admin, with `aal: aal1`.
3. **T-22, `name_ar` changed together with a graded field: fixed.** Line 188 is a `throws_ok ... 'lesson_not_validated'` test. Before it runs, the published row has `expected: "hi"` and an Arabic name and hint. The update changes `expected` to `"hi!"` and replaces `name_ar`. The test therefore proves that a change hidden behind an Arabic text still clears validation. The trigger's `gradable_tests` still drops only `name_ar` and `hint_ar` (line 202).
4. **Canary tokens in the Arabic columns: fixed in code.** In `/Users/fahad/heap-fix/.claude/worktrees/wp103/e2e/canary-journey.spec.ts`:
   - Lines 101–125: the draft and archived lessons now carry their token in `title_ar`, `instructions_md_ar` and `hints_ar`, and in each test case's `hint`, `name_ar` and `hint_ar`. The English `hint` had no token before, so this also closes an older gap.
   - Lines 178–186: the draft course and its chapter carry the token in `title_ar`, `summary_ar`, `outcomes` and `outcomes_ar`, plus the chapter's `summary`.
   - Lines 247–275: `inBothLanguages` sends every learner page and every hidden address through `/ar` as well, both as a document and as the router's payload.

**New changes: T-21**

- `testLanguages` (`/Users/fahad/heap-fix/.claude/worktrees/wp103/src/content/localize.ts:107`) sends only `"ar"` or `"en"` for each test case ID. No Arabic text goes into it. The unit tests check that `_ar` never appears in an English answer or in a lesson with partial Arabic.
- `lesson-page.tsx:84-89` passes the workspace the hint texts and their languages, both taken from the already-resolved `PublishedLesson`. No new field reaches the browser.
- Test case IDs must match `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`, in the parser and in the database. So `__proto__` cannot be used as a key in the language map. `constructor` can, but it is always written as the object's own property, so a lookup cannot reach `Object.prototype`.

**New changes: T-07 (rendering)**

- `TextWithCode` (`/Users/fahad/heap-fix/.claude/worktrees/wp103/src/features/workspace/components/text-with-code.tsx`) splits text on backticks and puts it into React text nodes and `<code>` elements only. There is no HTML parsing and no `dangerouslySetInnerHTML`.
- The pattern `` /`([^`]+)`/g `` runs in linear time, on inputs capped at 80, 200 and 300 characters.
- `textLanguage` sets only `lang` and `dir`, chosen from a fixed set of values.
- A search of the changed source files for `dangerouslySetInnerHTML`, `eval(` and `new Function` found nothing.

**New changes: T-22 and the migration fix (d7b7b4a)**

- The new class is `[^ \t\n\u000b\f\r\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]`. I compared the bytes of the old literal-character version: it lists the same characters. The new one matches `content_checks.sql:50` exactly, and both match JavaScript's `trim()` whitespace set.
- `05_limits.test.sql` ("a test case name of Unicode spaces is refused") runs against the replaced `valid_test_case`, so this rule has a test.
- The edited migration exists only on this branch. `git log main` has no history for it, and the branch has no remote, so no applied migration was edited.

**Findings**

1. **NIT** `/Users/fahad/heap-fix/.claude/worktrees/wp103/src/content/published.ts:378`. `PublishedLesson` changed shape after round 1 (`hints` became `Localized[]` and `testLanguages` was added), but the key part is still `published-lesson-3`. The comment at lines 370–375 says a shape change takes the next number. No harm today, because version 3 has never been deployed and the branch was never pushed, so nothing has cached the old shape. If any preview of an earlier commit ever existed, bump the number to 4. Otherwise leave it.
2. **NIT** `/Users/fahad/heap-fix/.claude/worktrees/wp103/supabase/tests/database/15_arabic_content.test.sql:248-260`. The `aal2` section writes but never reads the draft's Arabic, so the four-caller set for that read is complete only through the row-level tests in `02_content_policies`. Optional fix: add an `isnt_empty` check on the draft's `title_ar` as the `aal2` admin.

**What I ran**

- `git log` and `git diff 8515c24..HEAD` for `src/content`, `src/features`, `src/grader`, the migration, the seed, pgTAP file 15 and the canary spec. I read the setup and the policy section of file 15.
- `od -c` on the regex line removed in d7b7b4a, to compare it with the escaped version.
- Searched for `TEST_CASE_ID`, the regex in both migrations, the blank-name tests in `05_limits`, every `cachedReader` and tag caller, and unsafe sinks in the changed files.
- Checked that the migration is not on `main` and that the branch has no remote (`git branch -r --contains c0aba51` returned nothing).
- `pnpm verify`: exit 0. Format, lint, types and the attribution check passed. Test Files 187 passed (187); Tests 3157 passed (3157).

**What I could not check**

- I did not run `supabase test db` or Playwright, as instructed. The pgTAP result (Files=17, Tests=495) is the implementer's.
- The "What was done" section gives no run result for the updated canary (item 4). The new Arabic tokens are not verified until a canary run passes. That result, including the `/ar` addresses, should be in the PR before merge.
- The worktree has uncommitted changes to screenshots under `docs/reports/screens/` (WP-2.2, 2.3, 5.1, 10.1 and 10.3), probably from the e2e run in progress. They are not part of the reviewed range, and they should not be committed by accident.
- Production grants, the exposed schemas, and how the hosting platform's data cache behaves across deployments are set outside the repository.

## What was done

- NIT 1, key part `published-lesson-3`: kept. Version 3 was never deployed or pushed before this branch's first push, so no cached answer of the earlier shape exists outside this machine (decision 14 in the pull request).
- NIT 2: an `aal2` admin read of the draft's Arabic is added (7b204e5). `supabase test db` on a fresh stack: Files=17, Tests=496, PASS.
- The canary run result is in the pull request ("How it was verified").
