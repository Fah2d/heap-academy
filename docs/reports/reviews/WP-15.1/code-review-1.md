CHANGES REQUIRED

# Code review 1: WP-15.1, leaderboard data

Scope: the committed range `9e858e8e..eb5598a7`, in `/Users/fahad/heap-fix/.claude/worktrees/wp151`. Uncommitted edits made during the review (the Storage operation fix) were not counted.

## Findings

- **BLOCKER** `supabase/migrations/20261209090000_leaderboard.sql:249-251`: **a picture stays public after the learner leaves or the owner removes them.**
  - The policy is only `bucket_id = 'avatars' and (select listing.is_listed_picture(name))`. It does not limit which Storage operation runs.
  - Creating a signed URL only needs select on `storage.objects`. Storage then serves that URL with no policy check until it expires, and the caller picks the expiry. So `anon` can sign a listed learner's picture for years.
  - That breaks plan section 0 ("A removed learner's name and picture are public nowhere"), T-26's control, and the 1.2 cases "not a removed learner's" and "a learner who left".
  - The tests only run plain `select`s, so this passes them.
  - Fix: allow only the authenticated download operation, and test that sign, sign_many, list and info are refused for anon, a learner, and an admin at aal1 and aal2. In WP-15.2 confirm that the route the session-less client uses really sets `storage.object.get_authenticated`.

- **MAJOR** Same policy, plus `docs/spec/06-security-privacy.md:159`: **Storage's list call reveals the user ID of every listed learner with a picture, not only the first 50.** With the select policy alone, `anon` can list the `avatars` bucket. Every visible folder is named by a user ID. The recorded accepted risk says "user ID of each of the first 50 listed learners", so the record understates what is exposed. Fix: refuse listing in the policy, or record the true scope for the owner to accept.

- **MAJOR** `supabase/tests/database/20_leaderboard.test.sql:78-81, 144-149`: **the tie-break test passes even if the ranking ignores `reached_at`.** G (`...2007`) has both the earlier `reached_at` and the lower user ID. If `row_number()` ordered by `(xp desc, user_id)` only, the asserted order G, H would still come out. Fix: make the honest learner who got there first the one with the higher user ID, and expect H then G.

- **MAJOR** `src/content/leaderboard.ts:37` and the migration `:86-90`: **a public name is only checked by app code, which a learner can skip.** The rules that refuse control characters, bidi overrides and names that draw nothing (`src/domain/display-name.ts`) run only in the app. The database checks only `char_length 1..40`, and `authenticated` holds `update (display_name)` on its own row. So a learner can send a PATCH through the Data API and publish a name with U+202E, or one made only of U+3164. Before this package only the learner saw their own name. Fix: filter in `listed_learners` or the content schema (the latter must not shift places), or add a database check. Ask the owner which.

- **MINOR** `src/domain/leaderboard.ts:80`: changing `<= LEADERBOARD_SIZE` to `<` would pass every test. Add a case at place 50.
- **MINOR** Migration lines 66-69: the backfill has no test, since test data arrives after migrations; and the T-27 row says the tie-break is "never the client's `completed_at`", which is false for backfilled rows. Test the statement, or record how it was checked.
- **MINOR** `src/features/leaderboard/server/membership.ts:23-34`: leaving also counts toward 10 an hour. A learner whose tenth change was a join cannot leave, so their name and picture stay public for up to an hour. Question for the owner: let leave always through, as sign-out is uncounted.
- **MINOR** `membership.ts:38,43` and `src/infrastructure/db/leaderboard-store.ts:17`: these take `userId: string`, not the branded `UserId`.
- **MINOR** The plan's "existing action counter at 10 an hour per learner": the implementation adds a new per-learner table (`private.leaderboard_changes`). A fair reading, but it belongs under "Decisions taken without the owner".
- **MINOR** `docs/spec/06-security-privacy.md:79-80`: T-26 and T-27 sit above T-25. Row 3 of plan section 4 (spending more XP than earned) is missing; it probably belongs in 15.3, but the description should say so.
- **MINOR** Account deletion does not expire the `leaderboard` tag, so a deleted learner's name can stay in the public list for up to 60 seconds.
- **MINOR** Test names in `src/features/leaderboard/server/actions.test.ts` and the first describe of `leaderboard-actions.test.ts` cite IDs only on the `describe`, not in each test name.
- **MINOR** The worktree holds hundreds of modified PNGs (the e2e run rewriting captures) and an untracked `AGENTS.md`. None of these should be committed.

**Looked at and fine:** `viewerList` follows the 1.3 rule, with a test for each listed case. The admin action is behind the admin wrapper and expires the tag. The trigger adds only rows actually inserted, which the merge test proves. Grants, the pinned search path, and the `01`/`05` tests are correct. The `13` test gained checks. The `19` test excludes one policy by name, which is justified because `20` tests that policy's command and roles exactly. `published.test.ts` was extended, not weakened. No suppressions, skips or TODOs. `pnpm attribution` passed. No component, page or message catalog changed.

## What I ran

- `git log --format=fuller`, `git diff 9e858e8e...HEAD`, `git status`, and `git diff` on the uncommitted edits.
- `pnpm verify`, which exited 1: format, lint, typecheck and attribution passed. Unit tests: 3 failed out of 4095, all in files this package does not touch (the timing check `[NFR-PERF-06]` in `src/grader/node-runner/runner.test.ts`, 556 ms against 500 ms, and two 5-second timeouts in `src/features/admin/components/lesson-editor.test.tsx`). Run alone, those two files pass, 98 of 98. The machine was loaded by the e2e run. Node 26.13.1; the plan says Node 24, which is not installed here.
- `pnpm exec vitest run` on the 8 changed or new test files: 105 of 105 passed.
- pgTAP assertion count against `plan()`: 76 of 76 for `20_leaderboard` and 17 of 17 for `13_account_deletion`, at the version read.
- A Node check that zod 4.6.7's `.max(40)` counts code points, the same way the database counts name length.

## What I did not check

`pnpm test:db`, `pnpm test:e2e` and the real Storage behaviour (asked not to). The uncommitted fix beyond its diff. The description file, which did not exist yet. The `security-reviewer` result.
