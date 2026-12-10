# Code review 1: WP-15.2, leaderboard page

Reviewer: `code-reviewer`, fresh context. Scope: `c4bb28b1..d8b9b1aa`. The reviewer works read-only, so the implementer saved this report as the reviewer returned it.

Verdict: **CHANGES REQUIRED**. No BLOCKER, four MAJOR, five MINOR.

## Findings

**MAJOR** `src/proxy.ts:143-147` (used at `:60`): the bypass covers every path that starts with `/api/leaderboard/picture/`. A deeper path such as `/api/leaderboard/picture/a/b` matches no handler, so Next.js renders the not-found page inside the root layout, whose `AccountControl` and `accountLessons` read a session nobody refreshed. `getClaims()` then refreshes on a read-only client whose `setAll` throws the new cookies away, the refresh token is lost, and reuse detection can end the session. Fix: bypass only one final 32-hex segment, and test that `/api/leaderboard/picture/a/b` still refreshes.

**MAJOR** `src/features/admin/components/leaderboard-admin.tsx:8-15, 54`, `learners-page.tsx:41, 49`: every listed and removed learner's user ID goes to the admin's browser in a client component's props. Plan section 0 says no page sends a user ID to a browser. Fix: keep the ID on the server (a closed-over action or a per-row token resolved on the server), or record it as a decision for the owner and add it to 06 section 6.

**MAJOR** (missing capture): the profile line is a required capture of plan section 5; `/dev/profile?leaderboard=listed` exists but nothing visits it, so the state has no screenshot and no axe run.

**MAJOR** `e2e/j10-delete-account-journey.spec.ts:72`: plan section 6 asks J-10 to list the new tables and check that a deleted learner is gone from the leaderboard. `rowsPerTable` reads only `public` and `auth`, and no journey checks the leaderboard after a deletion.

**MINOR** threat IDs: T-28 and T-29 name tests whose titles cite T-26 or T-25. Retag them.

**MINOR** `src/features/leaderboard/server/page-model.ts:63-66`: the name check comes before the XP check, so a joined learner with 0 XP and a hidden name is told only about the name. Say both, or order deliberately and record why.

**MINOR** `src/features/profile/components/profile-page.tsx:51`: the profile line shows only when listed; plan 2.6 says "when the learner has joined". Sensible, but record it as a decision.

**MINOR** U+1D159 still passes both name rules (carried from 15.1).

**MINOR** `leaderboard.test.tsx`, `leaderboard-admin.test.tsx`: most test titles do not start with an ID.

## What holds up

The page model keeps IDs and paths on the server, with a serialization test; the picture guard, the WebP check and the headers are tested; the header marks the current page only on exact paths; eager and lazy pictures are tested at rows 10 and 11; the journey sees fresh data without sleeping; the changed tests follow plan sections 2.2, 2.7 and 2.8; no attribution.

## What the reviewer ran

`git log --format=fuller`, `git diff`, `pnpm vitest run` on the changed areas (39 files, 528 tests passed), `pnpm typecheck`, searches for suppressions, skips, `.only`, sleeps and attribution, and a read of `auth-js` 2.119.2's `getClaims()`. Not run: verify, test:db, e2e; the screenshots were not looked at.

## Implementer's response (fixed in `c90a916a` unless noted)

- Proxy: only `^/api/leaderboard/picture/[0-9a-f]{32}$` skips session work; tests for a deeper path, a two-segment path and upper-case hex.
- Admin user IDs: each row carries the SHA-256 of the user ID (`src/features/admin/server/learner-key.ts`); `setLeaderboardBlock` takes `{ learner, blocked }` and finds the learner among `admin_leaderboard()`'s rows on the server. A test holds the section's props free of user IDs and paths.
- Profile line: the journey captures `/profile` and `/ar/profile` while listed, at 375, 768 and 1280 px, with axe.
- J-10: `private` is among the inspected schemas, with `xp_totals`, `leaderboard_changes` and `avatar_changes` named; the learner joins before deleting and is gone from `/leaderboard` after.
- Threat IDs and title IDs: retagged.
- Name before XP: kept, recorded as a decision (the name is the learner's own fix and takes longer to find; telling it first saves a lesson that would not list them).
- Listed, not joined, for the profile line: recorded as a decision.
- U+1D159: added to the app's rule; the database's rule waits for the next migration.
