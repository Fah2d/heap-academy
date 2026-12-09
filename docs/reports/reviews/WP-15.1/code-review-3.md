CHANGES REQUIRED

# Code review 3: WP-15.1, leaderboard data

Scope: `535d7140..249502d0` (a0e4ae69, e8cfe8a6, 249502d0), in `/Users/fahad/heap-fix/.claude/worktrees/wp151`. Fixing the escape problem below should be enough to approve.

## Earlier findings

1. MAJOR, the SQL name rule was weaker than the app's: **mostly closed.** The list covers format characters, variation selectors, tags, blank fillers and combining marks, and the probes catch a missing range. A small gap is left (new MINOR 2).
2. MAJOR, a learner kept off the list by their name never knew why: **closed in the data layer.** `leaderboard_standing()` returns `name_shown`, the store's schema requires it, `isListed` checks it, with tests at all three layers. The plan does not yet say what the page should show (new MINOR 3).
3. MAJOR, implementer decisions written as the owner's: **closed.** The PR body must ask the owner about the three points; if he turns down "leaving is not limited per hour", the code has to change.
4. MINOR, a made-up Storage operation name: **closed.** All three names appear in the local Storage build.
5. MINOR, the live Storage check after the operation clause: **closed on the implementer's word.**
6. MINOR, stray PNGs and AGENTS.md: **closed for the commits.** The worktree has changed PNGs and an untracked `AGENTS.md` from the running e2e; clean them before pushing.

## New findings

- **MAJOR** migration `:102` and `:105`: the `\uXXXX` escapes from 535d7140 have become the raw invisible characters, including U+202A-U+202E and U+2066-U+2069. Line 105 holds 48 raw characters of the same kind (U+00A0, U+00AD, U+034F, U+FEFF, ...). An unclosed U+202E reverses how the rest of the line is drawn; GitHub flags the file; nobody can review the rule by eye; a tool that normalizes characters would quietly weaken it. No behaviour change yet (the function's md5 matches the file, the probes pass). Fix: go back to `\uXXXX` escapes.
- **MINOR** migration `:89-95`: the comment says "The app refuses the same names", but `private.is_public_name` is true for U+1BCA0, U+13430, U+16FE4, U+0941 ×3, U+0E47 and U+E000, which the app refuses. Python's `unicodedata` finds these format and space characters missing: 0600–0605, 06DD, 070F, 08E2, 110BD, 110CD, 13430–13438, 1BCA0–1BCA3. Fix: add the remaining format ranges (including U+13439–1343F and U+0890–0891) with a probe, and say the SQL list is a written-out subset.
- **MINOR** `docs/spec/15-leaderboard-and-frames-plan.md` section 2.4: ADR-0036 says the standing lets "the page tell them why they are not listed", but section 2.4's panel table and the message table have no row or key for a learner who joined, has XP, is not removed, and whose name cannot be shown. Fix: add a proposed row and key, or list the gap in the PR body for the owner.

Attribution is clean: every author and committer in `eb5598a7..HEAD` is Fahad, and no message credits Claude, Claude Code or Anthropic.

## What I ran

`git log --format=fuller`, `git diff 535d7140..HEAD`; byte and code-point dumps of the migration and a scan of every changed file for invisible characters; `pnpm exec vitest run --coverage.enabled=false` on 3 files, 80 tests passed; `pnpm typecheck` exit 0; `pnpm lint` exit 0 ("351 keys match"); read-only psql probes of `is_public_name`, the profiles constraints, the function's result type and body md5; the operation names in the local Storage build.

## What I did not check

`supabase test db`, `pnpm test:db`, `pnpm verify`, `pnpm test:e2e`, `pnpm build` (asked not to); the live Storage check; the review reports added in 249502d0 beyond an attribution scan.
