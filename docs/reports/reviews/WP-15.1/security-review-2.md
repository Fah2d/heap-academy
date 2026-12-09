CHANGES REQUIRED

# Security review 2: WP-15.1, leaderboard data

Scope: the fix commits `eb5598a7..535d7140`, checked against review 1, in `/Users/fahad/heap-fix/.claude/worktrees/wp151`. The reviewer was asked not to touch the local stack while an e2e run used it.

All six earlier findings are closed or deferred as planned. One new MAJOR and two new MINORs remain. The MAJOR comes from the code reviewer's display-name finding, which is only half fixed.

## Earlier findings

- **BLOCKER 1 (anon could sign a URL that outlives removal): closed.** The live policy now requires `storage.operation() = 'storage.object.get_authenticated'`, read in `pg_policies` on the local stack. `storage.operation()` only reads the transaction setting `storage.operation`, which Storage sets for each request. The Data API exposes only `public`, so a client cannot set it or reach `storage.objects`. pgTAP now covers sign, sign_many, list, info, copy and an empty operation for anon, plus a learner trying to sign someone else's picture. Refusing copy also closes copying a listed picture into your own folder. The policy fails closed if Storage renames the operation, and ADR-0038 records that.
- **MAJOR 2: closed in code; the accepted-risk wording is a new MINOR (finding 2).** List is refused (the implementer's live result was `[]`). The `picture_path` exposure and the direct Storage download outside T-25 are now written into ADR-0036, ADR-0038 and 06 section 6.
- **MINOR 3 (seq scan in the picture check): closed.** `EXPLAIN` shows `Index Scan using profiles_pkey` with `Index Cond: (user_id = ...)`. Malformed names (`foo/bar.webp`, a non-hex UUID, `../x`, NULL) return `f` and do not raise, over six executions of a prepared statement, so the generic plan is fine too.
- **MINOR 4 (backfill vs T-27): closed.** 06 T-27 now records the exception. Its claim holds: `completions_before_insert` caps the time at `least(coalesce(new.completed_at, now()), now())` (`20261120120400_completions.sql:56`).
- **MINOR 5 (missing caller cases): closed.**
- **MINOR 6 (nothing stops 15.2 leaking user ID or path): still open, deferred to 15.2 as agreed.**
- **Code reviewer, display names: only half fixed** (finding 1).
- **Code reviewer, tie-break test: closed.** Only `reached_at` can put H ahead now.

## New findings

**1. MAJOR**: `supabase/migrations/20261209090000_leaderboard.sql:88` and `:97-101`, also `docs/spec/06-security-privacy.md:80`. Threats T-26 and T-07.
- Attack: a learner sends a Data API PATCH setting `profiles.display_name` to an invisible string, joins, and appears on the public list with a blank name.
- Evidence: `private.is_public_name` returns `t` for U+00AD, U+2062, U+034F, U+FE0F, U+E0020, U+180E and a string of only combining marks (U+0301 U+0301). `parseDisplayName` refuses all seven. So the comment "The same rule as src/domain/display-name.ts" is wrong.
- Also: `[[:space:]]` depends on the locale. The local database uses ICU en_US.UTF-8; the hosted one was not checked.
- Fix: make the SQL rule match the app's, or strip the format characters and combining marks explicitly, and add pgTAP cases. Or narrow the T-26 wording.

**2. MINOR**: `docs/spec/06-security-privacy.md:159` and `docs/adr/0038-a-listed-learners-picture-is-public.md:19`. Threat T-25. The widened residual risk (picture path, plus direct download from Storage that bypasses the app's address, its one-hour cache and the firewall rule) is marked "Accepted by the owner on 2026-12-09 (plan section 4)", but plan section 4 accepts the user ID only, and plan line 256 still says "The firewall rule covers both addresses". Fix: say "proposed in WP-15.1, pending the owner's acceptance", ask the owner, and correct plan section 4 once he accepts.

**3. MINOR**: `supabase/tests/database/20_leaderboard.test.sql`, the unsafe-name block. Threat T-26. No test shows that the picture of a learner with an unsafe name is unreadable. Fix: give 3059 an `avatar_path` and a stored object, and assert that anon cannot see it under `storage.object.get_authenticated`.

## Notes (not findings)

- The ten-joins-an-hour limit applies only through the app; a direct PATCH of `on_leaderboard` skips it. Same pattern as pictures; harmless because joining and leaving never expire the cache.
- The bucket allows only the declared type `image/webp`, so a learner can upload any bytes under that type to their own folder. Not new. For 15.2: serve proxied pictures with `nosniff` and a fixed content type.
- Leaving without an hourly limit is fine: it does not expire the cache.
- Account deletion calls `leaderboardChanged()` only when deletion succeeds, and the test covers both cases.

## What I ran

- Read the full `git diff eb5598a7..HEAD`, the whole migration, `membership.ts`, `avatar-store.ts`, `display-name.ts`, and plan sections 0, 1, 4 and 8.
- Read-only `psql`: `storage.operation()`, the policies on `storage.objects`, the bucket settings, column grants and constraints on `profiles`, constraints and triggers on `completions`, the database locale, `EXPLAIN` of the picture check, probes of `is_listed_picture` and `is_public_name`.
- A Node check of the app's name regexes.
- `pnpm exec vitest run --coverage.enabled=false` on 13 files: 236 tests passed. `pnpm exec eslint` on the four changed server files: no output.

## What I did not check

`pnpm test:db`, `pnpm verify`, `pnpm test:e2e` (asked not to); `tsc`; live Storage results (relied on the implementer's); hosted Storage operation names; whether Supabase's CDN caches authenticated downloads (uploads set no `cacheControl`, so the client default of 3600 seconds applies, and a removed picture could stay readable directly from Storage for up to an hour); the hosted database's locale.
