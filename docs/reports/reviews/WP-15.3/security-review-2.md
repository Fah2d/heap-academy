# WP-15.3 security review 2

Reviewer: `security-reviewer`, on `846d757f` (head `7daff7b9`). Saved as returned, shortened.

**APPROVE.** All four round 1 findings fixed; nothing new. Each probed on the reset local database inside rolled-back transactions.

| Round 1 finding | Fixed in the code | What the probe showed |
|---|---|---|
| MINOR 1: limit only through the app | Both functions call `private.count_frame_change()`; `public.count_frame_change()` dropped; only `postgres` can execute the private counter; the use case and store no longer call a counter; `rate_limited` parsed and mapped. | As a learner calling directly: one buy, 28 wears and a take-off went through; the 31st change answered `rate_limited`, and so did the next buy; `hits` = 32; the worn frame unchanged; `to_regprocedure('public.count_frame_change()')` is null. |
| MINOR 2: Read Committed unchecked | `buy_cosmetic` refuses any other level, before counting. | Under `begin isolation level repeatable read`: `buy_cosmetic needs read committed` (25000). |
| MINOR 3: catalog reads untested for learners and admins | The count of 8 active rows for a learner (and both admin levels, per the response). | Covered by the test. |
| MINOR 4: success when nothing changed | Both raise P0002 without a profile row; `buy_cosmetic` wears only kind `frame`. | `wear_frame(null)` raised `no_profile`; `buy_cosmetic` with XP and no profile raised `no_profile` and left 0 purchases. |

Other checks: every buy and wear first locks the learner's counter row, then a buy locks `xp_totals`; same order everywhere, no new deadlock risk. Retired frames keep a card at the price paid; only known IDs get one; no user ID in the card data. Editing the unmerged migration in place is acceptable: the deploy workflow applies migrations only on a push to `main`. T-30 now matches the code; the Repeatable Read refusal is tested only in `e2e/frames-journey.spec.ts` (pgTAP runs inside an already started transaction).

Ran: the diff of the migration, `01_admin_gate`, `frames.ts`, `frame-store.ts`, the types and the spec; `pg_proc` for definer status, search path and grants; three rolled-back probes; `pnpm verify` (exit 0, 233 files, 4393 tests). Not run: `supabase test db` and the e2e (the stack was in use); hosted settings.
