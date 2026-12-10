# ADR-0039: XP is earned once and spent separately

- Status: Accepted (owner, 2026-12-09, `docs/spec/15-leaderboard-and-frames-plan.md` section 0, "Two numbers", "Cosmetics" and "Frames"). Recorded in WP-15.3.
- Decision due: WP-15.3
- Date proposed: 2026-12-09
- Decider: the owner
- Relates to: FR-PRG-04, FR-FRM-01 to FR-FRM-04, FR-LDB-03, T-10, T-14, T-30; ADR-0012, ADR-0036, ADR-0037

## Context

The owner's brief of 2026-12-09 asks for cosmetics a learner buys with XP "without losing anything from the total the leaderboard counts". The leaderboard orders learners by XP earned (ADR-0036, ADR-0037), so a purchase that lowered that number would move a learner down for buying something, and would make the order depend on spending. XP earned is a sum of completions that never goes down (ADR-0012). A purchase needs a balance that does go down, and two purchases sent together must not both spend the same XP.

## Decision

- **Two numbers.** XP earned is the sum of a learner's completions, derived where it is shown (ADR-0012) and stored in `private.xp_totals` for ranking (ADR-0037). XP to spend is XP earned minus the sum of the prices of the learner's purchases. No column stores XP to spend.
- **Buying never writes XP earned.** Nothing in the frames migration writes `private.xp_totals`; `public.buy_cosmetic()` reads it under `select ... for update` and writes only `public.purchases` and `profiles.frame`. A database test holds `xp_totals`, `leaderboard()` and `leaderboard_standing()` equal before and after purchases.
- **The catalog lives in the database.** `public.cosmetics` (ID, kind, price, position, active), added by migration, readable by anyone where active, written by no client role. The look lives in code (`src/ui/frame.css`, `src/domain/frames.ts`); a unit test fails when an active row has no look or no name in either message catalog.
- **Only two functions write.** Each counts the change against thirty an hour per learner itself. `public.buy_cosmetic(cosmetic)` runs only under Read Committed, locks the caller's `xp_totals` row, refuses an inactive or unknown item, an item already owned, or a price above XP to spend, and otherwise inserts the purchase at the catalog's price and wears it. `public.wear_frame(cosmetic)` wears an owned frame or takes it off. No client role may insert, update or delete a purchase or update `profiles.frame`.
- **A purchase keeps its price.** The price is copied into the purchase; a later catalog change does not touch it.
- **Frames only, kept simple.** `kind` is `'frame'` alone; another kind is a migration. No refunds, gifts, trades, timed items or real money.

## Consequences

- Gain: spending can never move anyone on the leaderboard, and a learner sees that in the lede and the shop's line.
- Gain: one lock per learner serializes their purchases, so XP to spend cannot go below 0 whatever the client sends at once (e2e: two sessions, the second waits and is refused).
- Gain: prices and the catalog change by migration with a reviewed diff; a past purchase is never repriced.
- Cost: XP to spend is computed on each read from purchases, and the profile computes it from completions while the purchase function computes it from `xp_totals`. A database test holds those two sums equal (ADR-0037); if they ever disagreed, the database's answer wins and the page shows a refusal.
- Cost: no admin editor for the catalog; a new frame needs a migration and its look in code in the same release.
- Cost: forged completions (T-10) now also buy frames. The bound is unchanged: at most the XP of every published lesson.

## Alternatives considered

- **One balance that purchases lower.** Simplest to show, but the leaderboard would then rank by what a learner did not spend, which the brief rules out.
- **A stored XP-to-spend column, updated by triggers.** Saves a sum on read, but adds a second stored number that can drift from purchases and needs its own tests; the purchase count per learner is at most eight.
- **Purchases written by the server with the privileged client.** Puts the rule in application code and widens the privileged client beyond account deletion (`CLAUDE.md` rule 8). The database function keeps the rule where row level security already decides.

## Evidence

- `supabase/tests/database/21_frames.test.sql`: not enough XP writes nothing; one purchase at the catalog's price; buying twice charges once; inactive and unknown items are not found; wearing, refusing and taking off; no direct write; the brief's rule.
- `e2e/frames-journey.spec.ts`: four purchases sent at once by a learner who can afford one end as one; in two database sessions the second purchase waits for the first's lock and then answers `not_enough_xp`.
- The rule rests on PostgreSQL's row lock under Read Committed: a statement waiting on `FOR UPDATE` proceeds once the first transaction commits, and its transaction's next statement, with a new snapshot, sees the first purchase. The two-session test above shows exactly this on the local stack; the documentation was not re-read for this record.

## Revisit when

The owner asks for a second kind of cosmetic, a refund, or a price an admin can change without a migration; or a learner's purchases grow past what a sum on each read can serve within the profile's time budget.
