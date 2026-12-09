CHANGES REQUIRED

# Code review 2: WP-15.1, leaderboard data

Scope: `git diff eb5598a7..535d7140`, in `/Users/fahad/heap-fix/.claude/worktrees/wp151`.

Of the 13 earlier findings, 10 are closed and 3 are only partly closed: the database name check, the decisions that need recording, and the evidence for the signing fix. Three new MAJOR findings and three MINOR ones. No BLOCKERs.

## Earlier findings

- **BLOCKER, signed URLs outlive removal: closed.** The policy needs `storage.operation() = 'storage.object.get_authenticated'`. Checked against the local Storage source (`storage-api` v1.96.0): `scope.js` runs `set_config('storage.operation', $9, true)` per request; `operations.js` defines `GET_AUTH_OBJECT: "storage.object.get_authenticated"`; in `getObject.js` both `GET /object/authenticated/:bucket/*` and `GET /object/:bucket/*` use that operation, so the session-less download WP-15.2 plans will work.
- **MAJOR, listing reveals user IDs: closed.**
- **MAJOR, tie-break test could not fail: closed.**
- **MAJOR, display names checked only in app code: partly closed** (new MAJOR 1).
- **MINOR, place 50: closed.**
- **MINOR, backfill untested / T-27 wording: closed as wording.** The backfill was checked by hand; the description should say that.
- **MINOR, leave counted toward 10 an hour: closed in code.** It changes plan section 1.3 (new MAJOR 3).
- **MINOR, branded UserId: closed.**
- **MINOR, counter decision to record: closed.**
- **MINOR, T-26/T-27 order: closed.** Row 3 is moved to WP-15.3, and that has to be in the description.
- **MINOR, deletion should expire the tag: closed.**
- **MINOR, IDs on each test title: closed.**
- **MINOR, stray PNGs / AGENTS.md: closed in the commits, but the files are back in the working tree** (MINOR 3).

## New findings

- **MAJOR** `supabase/migrations/20261209090000_leaderboard.sql:86-102` (`private.is_public_name`): the comment says it is "the same rule as src/domain/display-name.ts", but it is weaker. A direct Data API write of a name that draws nothing still gets listed: U+00AD, U+0301, U+2062, U+FE0F, U+180E, U+034F and U+E0020 all return `t`; the app refuses all seven. T-26 and ADR-0036 say "nothing that draws keeps the learner off the list, checked by the database", which is not yet true. Fix: remove all format characters, combining marks and variation selectors in SQL, require something left, correct the comment, add pgTAP cases.

- **MAJOR** migration `:156-157` and `src/domain/leaderboard.ts:55`: a learner whose name the list refuses joins successfully and is then never listed, with no way to tell why. `private.create_profile` copies the provider's `full_name` unchecked. Their standing is `on_leaderboard=true, blocked=false, xp>0, place=null`, which `isListed` cannot tell apart from a broken standing. Adding a field after merge would need another migration. Fix, one of: `leaderboard_standing()` also returns whether the name can be listed; `joinLeaderboard` refuses with a typed error; `create_profile` strips unsafe characters. Decide now, with a test.

- **MAJOR** `docs/adr/0036-...md:21-23`, `docs/adr/0038-...md:17-19`, `docs/spec/06-security-privacy.md:159`: new decisions are written as if the owner had already accepted them: leaving is never limited per hour (plan 1.3 counts both); unsafe names are filtered out of the list; anyone with a picture path can download it from Storage directly, outside the firewall rule (plan section 4 row 5 says "The firewall rule covers both addresses"). Fix: mark each "proposed in WP-15.1, awaiting the owner", and list them in the PR as decisions he needs to make.

- **MINOR** `supabase/tests/database/20_leaderboard.test.sql:414`: `storage.object.get_authenticated_info` does not exist. The real names are `object.get_authenticated_info`, `object.head_authenticated_info` and `storage.object.info_authenticated`. Use the real names.

- **MINOR** ADR-0038 Evidence: re-run the live Storage check after the operation clause (listed download 200, `POST /object/sign` refused) and paste both into the description.

- **MINOR** Working tree: 292 screen PNGs modified again and `AGENTS.md` back, from the running e2e job. Make sure none is committed.

## What I ran

`git log`/`git diff eb5598a7..HEAD`; `pnpm exec vitest run --coverage.enabled=false` on 13 files, 236 tests passed; `pnpm typecheck` exit 0; `pnpm lint` exit 0 ("check-messages: 351 keys match"); a search for suppressions, `.skip`/`.only` and TODOs: none; commit messages: no attribution, every author and committer is Fahad; pgTAP assertions: 94, matching `plan(94)`; read-only `psql` probes of `is_public_name`, `storage.operation()` and the live policy; reads of the local Storage container's `dist`.

## What I did not check

`supabase test db`, `pnpm verify`, e2e, a live Storage request (asked not to); hosted Storage operation names; the by-hand backfill check; the security reviewer's findings.
