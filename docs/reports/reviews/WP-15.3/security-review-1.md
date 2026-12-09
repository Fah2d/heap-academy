# WP-15.3 security review 1

Reviewer: `security-reviewer`, on `origin/wp/15.2-leaderboard-page..44b2aac4`. Saved as returned; my response is at the end.

**APPROVE.** No BLOCKER or MAJOR. Four MINORs and one environment note.

- Privileges on the live database: `anon` and `authenticated` hold only SELECT on `cosmetics`, `authenticated` only SELECT on `purchases`; no right on `private.frame_changes`; `profiles` has column UPDATE grants on `avatar_path`, `display_name`, `on_leaderboard` and `time_zone` only, none on `frame`. All five functions are security definer with `search_path=""`; execute is granted as the migration says; `private.count_frame_change` is not callable by clients.
- The lock, probed in a rolled-back transaction: after `buy_cosmetic`, the caller's `xp_totals` row is locked; a second buy answered `not_enough_xp`; wearing a frame not owned answered `not_owned`.
- A learner with no `xp_totals` row: no lock is taken, `earned` falls back to 0 and every price is at least 1, so nothing is bought; a completion inserted at the same moment does not change this.
- User IDs in the browser: `ShownRow`, `PanelState` and `HeaderProfile` carry a frame and no user ID; the admin table still uses `learnerKey(userId)`; a removed learner's frame is null; `[T-26] what reaches a browser` passes. Frame IDs are limited by the format check and the foreign key, and only reach a `data-frame` attribute, which React escapes.
- Account deletion: `purchases` and `frame_changes` cascade; 13 and J-10 name them.

## Findings

**MINOR 1: the 30-an-hour limit applies only through the app** (`20261209100000_frames.sql:83`, `:144`; T-30, T-14). A learner calling `rpc/wear_frame` directly with their own token is not counted: 100 direct `wear_frame(null)` calls answered `taken_off` and `private.frame_changes` held 0 rows. Impact small (direct writes to `display_name` and `time_zone` are already unlimited; buys are capped at the eight items), but T-30 states the limit as if it held everywhere. Fix: count inside both functions and answer `rate_limited`, or reword T-30.

**MINOR 2: the no-overspend rule depends on Read Committed and does not check it** (`:108-126`). Under Repeatable Read or Serializable a second buy would get the lock without a serialization error and sum purchases from its old snapshot. Not reachable today: the default is `read committed`, the roles do not change it, and neither the Data API nor GraphQL lets a client pick an isolation level. Fix: refuse the buy unless `current_setting('transaction_isolation')` is `read committed`.

**MINOR 3: catalog reads not tested for learners and admins** (`21_frames.test.sql:132`; the four-caller rule). Only anonymous is shown to see the eight active rows; `wardrobe()` relies on the policy to hide retired frames. Fix: the count for a learner, an admin at `aal1` and at `aal2`.

**MINOR 4: `wear_frame` can report success when nothing changed** (`:159`, `:172`): with no `profiles` row the update touches nothing and the function still answers `wearing` or `taken_off`. Fix: check `found` after the update.

**Environment note, not this package:** `14_action_counters.test.sql` failed 2 of 836 on the shared stack, which held 5 counter rows from a session running at the time. Re-run on an empty database before merging.

## What I could not check from here

The two-session e2e (it needs committed writes, and the stack was in use); hosted settings (default isolation, Data API rate limits); host firewall; production bundles.

## Response

- MINOR 1: fixed. Both functions count the change themselves through `private.count_frame_change()` and answer `rate_limited` past thirty an hour, so a direct call is counted too; `public.count_frame_change()` is gone, and the use case no longer calls a counter. Tests in `21_frames.test.sql` (direct calls counted, the thirty-first refused for both functions) and the use-case tests.
- MINOR 2: fixed. `buy_cosmetic` raises `25000` (invalid transaction state) under any other isolation level; a test runs it under Repeatable Read and expects the refusal.
- MINOR 3: fixed. The catalog count for a learner, an admin at `aal1` and an admin at `aal2`.
- MINOR 4: fixed. Both functions raise `P0002` when the caller has no profile row; the purchase is then rolled back with it, and the store answers `unavailable`.
- Environment note: `14_action_counters` is run on a stack with the expired local rows cleared (Evidence).
