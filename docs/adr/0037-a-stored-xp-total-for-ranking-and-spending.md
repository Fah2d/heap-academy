# ADR-0037: A stored XP total for ranking and spending

- Status: Accepted (owner, 2026-12-09, `docs/spec/15-leaderboard-and-frames-plan.md` section 0, "The ranking number"). Recorded in WP-15.1. Amends ADR-0012.
- Decision due: WP-15.1
- Date proposed: 2026-12-09
- Decider: the owner
- Relates to: FR-PRG-04, T-10, T-17; amends ADR-0012; ADR-0036

## Context

ADR-0012 stores no totals: XP is summed from a learner's completions on each read, so it cannot drift. Its cost line said rankings would need aggregates later, and its trigger to revisit is leaderboards. Ordering every listed learner by XP on each request would sum every completion of every learner. Frames, which a learner buys with XP (WP-15.3), need the same total under a lock.

## Decision

- `private.xp_totals` holds one row per learner with completions: `xp` (above 0) and `reached_at`, the database's time when the total last rose.
- A trigger after insert on `public.completions`, for each row, adds the new completion's XP and sets `reached_at` to `now()`. Completions are insert only for every client role, so no update can make the total drift. A merge that resends a lesson the account already has inserts nothing and adds nothing.
- The migration backfills the total from the completions already stored, with the latest `completed_at` as `reached_at`.
- The table has row level security on, no policy and no grant. Only the trigger and the leaderboard functions, which run as its owner, read or write it. It goes with its user by cascade.
- The profile, the header and the course page keep deriving XP from completions, as ADR-0012 says. A database test holds the stored total equal to the sum for every learner, and equal to what the learner reads from their own completions.

## Consequences

- Gain: the ranking reads one indexed row per learner.
- Gain: one number to lock when XP is spent (WP-15.3).
- Cost: the same rule exists twice, a sum on read and a sum kept by the trigger. The database test is what keeps them equal.
- Cost: a completion deleted or changed by hand in the database, outside any client role, would leave the total wrong until fixed by hand.

## Alternatives considered

- **Sum on every request.** Lost: the cost grows with every completion of every learner, on a public, uncached-on-miss read.
- **A materialized view refreshed on a schedule.** Lost: stale between refreshes, and a learner's own place would lag behind their own completion.
- **Replace the derived XP everywhere with the stored total.** Lost: it would change every screen that shows XP in a package meant to change none.

## Evidence

`supabase/tests/database/20_leaderboard.test.sql`: the total after one insert, several in one statement, a merge, and deletions.

## Revisit when

The stored total and the sum ever disagree in production, or completions gain an update or delete path.
