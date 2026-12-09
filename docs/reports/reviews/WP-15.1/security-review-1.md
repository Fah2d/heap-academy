CHANGES REQUIRED

# Security review 1: WP-15.1, leaderboard data

Scope: `9e858e8e..eb5598a7`, in `/Users/fahad/heap-fix/.claude/worktrees/wp151`. The reviewer was asked not to touch the local stack while an e2e run used it.

**BLOCKER 1: anyone can mint a signed URL that keeps serving a picture after the learner leaves or is removed.**
- Where: `supabase/migrations/20261209090000_leaderboard.sql:249-251`. Wrong claims follow from it at `docs/spec/06-security-privacy.md:79` (T-26) and `docs/adr/0038-a-listed-learners-picture-is-public.md:17`.
- Threat: T-26, T-08.
- Attack: while a learner is listed, anyone sends `POST {SUPABASE_URL}/storage/v1/object/sign/avatars/<path>` with the public key and a very large `expiresIn`. The URL that comes back keeps working after the owner removes the learner, or the learner leaves. It stops only when the learner replaces the picture or the URL expires. A circulated unsuitable picture, the case T-26 exists for, stays live on the project's own domain. So the answer to "can anon read a picture of someone not listed" is yes.
- Evidence, from the running Storage server (`storage-api:v1.96.0`, read only):
  - Signing (`/app/dist/storage/object.js:1383`, `signObjectUrl`) checks only that the caller can see the object, through `findObject`. The new anon policy grants that.
  - Serving a signed URL (`/app/dist/http/routes/object/getSignedObject.js`) checks the token signature, then reads the object with `request.storage.asSuperUser()`, so row level security is never checked again.
  - The only limit on `expiresIn` is `MAX_ABSOLUTE_JWT_EXPIRATION_SECONDS` (`/app/dist/internal/auth/jwt.js:349-362`).
  - So ADR-0038's line "A copy can stay ... for up to an hour" is false. No test covers signing.
- Fix: Storage sets `storage.operation` on every request (`/app/dist/internal/database/postgres/scope.js:34`), and the database has `storage.operation()`.
  - Add `and storage.operation() = 'storage.object.get_authenticated'` to the public policy. Signing (`storage.object.sign`, `storage.object.sign_many`) and listing (`storage.object.list`, `storage.object.list_v2`) are then refused. Check the operation names against current Supabase docs and the hosted Storage version first.
  - Add pgTAP cases that set `storage.operation` to each of the sign and list values and expect no rows as anon.
  - If the owner prefers to accept the risk instead, correct ADR-0038 and the T-26 control text, and add a residual-risk row in section 6.

**MAJOR 2: user IDs and picture paths are exposed beyond the accepted exposure, and direct Storage reads are outside T-25.**
- Where: migration `:113-127` and `:249-251`; `docs/spec/06-security-privacy.md:159` and `:81`.
- Threat: T-25, T-08.
- Attack, three paths:
  - Anon calls Storage's list endpoint on `avatars`. `storage.search` and `list_objects_with_delimiter` run as the caller (`prosecdef = f`), and anon has `SELECT` on `storage.objects`. So the list returns the folder (the user ID) and object name of every listed learner with a picture, not only the first 50.
  - `public.leaderboard()` also returns `picture_path` to anon. The accepted exposure (plan section 4, spec section 6 row) names only the user ID.
  - With the path, anyone can download from `/storage/v1/object/authenticated/avatars/...` directly. That skips the host's one-hour cache and the Vercel firewall that the plan's T-25 control relies on ("The firewall rule covers both addresses").
- Evidence: the function and grant queries above. The test file checks only `select ... from storage.objects` as anon. Listing and direct download are untested, and the T-25 row is unchanged.
- Fix: the operation check from finding 1 closes listing. Then:
  - Record `picture_path`, and Storage egress through direct download, in section 6 and T-25 (plan section 4 row 5), or stop returning `picture_path` from `leaderboard()`.
  - Add a pgTAP case for listing as anon.

**MINOR 3: the picture check scans the whole `profiles` table for every object it checks.**
- Where: migration `:240-243`. Threat: T-25.
- `EXPLAIN` shows a `Seq Scan on profiles ... Filter: (on_leaderboard AND (NOT leaderboard_blocked) AND (avatar_path = ...))`, with no index on `avatar_path`. Security definer functions are not inlined, so the policy runs this once per row.
- Attack: one anon list request over the bucket costs (objects × profiles), with only anon's 3-second statement timeout as a limit. That is cheap database CPU burn on the free tier.
- Fix: match on `profile.user_id = split_part(object_name, '/', 1)::uuid`, which uses the primary key, guarded by the existing path regex. Or add a partial index on `profiles (avatar_path) where on_leaderboard and not leaderboard_blocked`.

**MINOR 4: the backfill breaks T-27's tie-break rule for completions stored before this migration.**
- Where: migration `:66-69`. Threat: T-27.
- `reached_at = max(completed_at)` uses a time the client can set back (clamped only to no later than `now()`). A learner who backdated completions before this migration wins ties among backfilled learners. T-27 (`06:80`) says the client's `completed_at` is never used.
- The plan section 1.1 requires this backfill, so this is a wording fix: add "except for completions stored before 2026-12-09" to T-27, or backfill with one fixed time (the migration's `now()`) for every learner.

**MINOR 5: some cases from the four-caller rule and the trigger-break rule are not tested.**
- File: `supabase/tests/database/20_leaderboard.test.sql`.
- `leaderboard()` is tested only as anon, not as a learner or an admin at aal1 or aal2.
- The picture policy is not tested as an admin at aal1 or aal2.
- A direct `update profiles set leaderboard_blocked` is tested as a learner, not as an admin at aal2.
- There is no `delete from public.completions` attempt for the drift rule. Only the update is tested (`:182-184`). The grants refuse the delete today, but rule 5 of `.claude/rules/testing.md` asks for a test that tries it.

**MINOR 6: nothing in code stops WP-15.2 from passing the user ID or picture path to the browser.**
- Where: `src/content/leaderboard.ts:56-64`.
- `LeaderboardRow` carries `userId` and `picturePath`, and a comment is the only thing saying they must stay on the server. If WP-15.2 passes a row to a client component, it breaks "no user ID to a browser".
- Suggest React taint (`experimental_taintUniqueValue`) or a separate client-safe row type in WP-15.2.

**Questions asked:**
- **Can anon or a learner read a picture or name of anyone not listed?** Names: no. Pictures: yes, through a signed URL minted while the learner was listed (finding 1).
- **Can a learner set `leaderboard_blocked`, or another learner's `on_leaderboard`?** No. There is no column grant for `leaderboard_blocked`. The update policy limits writes to the caller's own row. Both are tested.
- **Can the stored total drift, or be written by a client?** No client write path. Completions have only select and insert grants, `xp_totals` has no grant, and the trigger is security definer with a pinned search path. The only drift is the backfill wording in finding 4, plus manual deletes by a privileged user, which ADR-0037 records.
- **Are the admin functions gated at aal2?** Yes. They are gated in the database by `private.is_admin()` and in the wrapper (aal2 and `is_admin`). Both are tested for a learner and an admin at aal1.
- **Is there a cache-poisoning or cost (T-25) problem?** Poisoning: no. The cache key is fixed (`leaderboard-1` plus the database address), the client has no session, and only the admin action expires the tag. Cost: the uncached paths are findings 2 and 3.

**What I ran:**
- `pnpm verify`: format, lint, typecheck and attribution passed. The test step stopped because another Vitest process held the coverage folder, so the full suite with coverage was not run.
- `vitest run --coverage.enabled=false` on the 8 leaderboard, content and logging test files: 8 files, 105 tests passed.
- Read-only queries on the local database: function security settings, search paths and access lists; schema access lists; table and column grants; storage policies; how the Storage list functions run; anon and authenticated statement timeouts; `EXPLAIN` of the picture check.
- Read the Storage server's code inside its container (read only).

**What I could not check:**
- `pnpm test:db` and the e2e tests: not run, as asked.
- The signed-URL attack itself was not run; the conclusion comes from the server code.
- That the hosted project's "Exposed schemas" leaves out `listing`. `supabase/config.toml` covers local only.
- That the hosted Storage version sets `storage.operation` the same way.
- Vercel firewall coverage, which lives outside the repository.
