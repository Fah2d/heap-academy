# Security review 2: WP-12.1, learner profile pictures

**APPROVE**

Scope: the fix commits `bb6cdb30..938d65c8`, checked against review 1 (`git diff bff88991..HEAD`), and the untracked pull request description. Worktree: `/Users/fahad/heap-fix/.claude/worktrees/wp121`. Threats weighed: T-08, T-14, T-17, T-20 and T-25.

Both MAJORs from review 1 are fixed. The lock is correct, the runbooks now cover deleting by hand, and the chunk check works. Nothing I found lets one learner read, change or delete another learner's picture or anyone's content. Three MINORs remain. None blocks the merge.

## Review 1 findings

| # | Status | Notes |
|---|---|---|
| MAJOR 1: parallel uploads beat the cap of three | **Fixed** | Details below. |
| MAJOR 2: deleting an account by hand left the picture behind | **Fixed** | `deletion-request.md:21`: the Storage folder is deleted before **Delete user**, then you check it is gone. `restore.md:83`: pictures are not in the backup, and how to clear `avatar_path`. Both are correct. `restore.md` section 5 needs nothing more: a restore goes into a new project, whose bucket is empty. |
| MINOR 3: arbitrary bytes and EXIF accepted | **Fixed** (the direct-Storage residual is described under "Risks") | Parser checked below. A small gap is left (new MINOR 2). |
| MINOR 4: picture cached after sign-out, no CORP | **Partly fixed, rest answered** | `Cross-Origin-Resource-Policy: same-origin` is on the 200 response, and `avatar-response.test.ts:34` asserts it. Keeping `private, max-age=3600` is "Needs the owner" 3, and the risk is stated plainly under "Risks". |
| MINOR 5: no timeout on the route's database calls | **Fixed** | `avatar-route.ts` uses `createSessionClient("read-only")`, which wraps `fetch` in `fetchWithin(AUTH_TIMEOUT_MS)`. The proxy matcher (`src/proxy.ts:162`) covers `/api/avatar`, so the session is refreshed before the route runs. |
| MINOR 6: the spec does not match the feature | **Answered, still open** | "Needs the owner" 2 lists the `spec-change` work. The spec has not changed yet. |

### MAJOR 1 in detail (`supabase/migrations/20261206090000_avatars.sql:41-56`)

- **Lock key:** `hashtextextended('avatars:' || auth.uid()::text, 0)`, a 64-bit key in the single-key advisory space. Nothing else in `supabase/`, `src/` or `scripts/` uses advisory locks, so no unrelated lock can share the key. Two users sharing a key is possible only through a 64-bit hash collision, and the only effect would be a short wait.
- **Lock held to transaction end:** `pg_advisory_xact_lock` is released at commit or rollback. PostgreSQL makes a commit visible before it releases locks, so a waiting upload sees the committed rows when it gets the lock.
- **Count sees committed rows:** the function is `plpgsql volatile`, so the `select count(*)` after the lock takes a new snapshot. Local `default_transaction_isolation` is `read committed`. The e2e test shows it: the second session waits, then gets "new row violates row-level security policy", and the folder ends at 3.
- **No learner can block another:** the key comes from `auth.uid()`, which reads the verified JWT claims. The function takes no argument, so there is no way to pass someone else's uid. `private` is not exposed through the Data API (`config.toml:8` exposes only `public`), and a learner cannot run `set_config` on the claims from PostgREST or Storage. As far as I know, storage-api takes the lock only inside its short database transactions (the permission test, then `completeUpload`), never while it streams the file. So the worst case is a learner's uploads waiting for each other.
- **No uid:** if the claims have no `sub`, the key is null. `pg_advisory_xact_lock` is strict, so it takes no lock and returns null. The count is then 0, but the policy's name regex is also null, so the insert is refused anyway.
- **`security definer`:** `search_path = ''`. `pg_catalog.pg_advisory_xact_lock`, `pg_catalog.hashtextextended`, `storage.objects`, `storage.foldername` and `auth.uid` are all fully qualified. The unqualified `count` and `||` still resolve to `pg_catalog`, which is always searched first. Execute is revoked from public and granted only to `authenticated`. The function returns only the caller's own count. It is in the `01_admin_gate` inventory.
- **Applied locally:** `provolatile = v`, `prosecdef = t`, `proconfig = {search_path=""}`, and the body contains the lock.
- **Test:** `e2e/picture-cap-journey.spec.ts` opens two psql sessions as the same `sub` and waits for a condition, not a time. The description shows it failing against the old function. I did not run it, as instructed.

### MINOR 3 in detail (`src/domain/avatar.ts:47-119`)

- **Bounds:** `at + 8 > length` and `at + 8 + size > length` are checked before any read. `le32` returns an unsigned 32-bit value, and JS numbers cannot overflow at that size. The VP8 chunk must be at least 10 bytes and VP8L at least 5, which covers every byte read. The RIFF size must equal the file length exactly.
- **Odd padding:** `+ (size % 2)` is correct. If the last chunk has odd length and no padding byte, the file is refused (`at !== length`). That is strict and safe.
- **Chunk order:** the image must be the last chunk. Between `VP8X` and the image, only `ICCP` then `ALPH` may appear, each at most once. Tests cover a duplicate, the wrong order, two images, a chunk after the image and trailing bytes.
- **Flags:** the masks are right for byte 0 of VP8X (animation 0x02, XMP 0x04, EXIF 0x08). The check is redundant anyway, because the chunk allow-list already refuses those chunks.
- **Canvas and frame:** the canvas is `le24` at offsets +4 and +7, plus 1, and must equal the frame size. There is a test for a mismatch.

### Stale clean-up (`src/features/profile/server/avatar.ts:49-99`)

The clean-up cannot be steered into another user's objects:
- `userId` comes from the wrapper's verified claims, and the input is `strictObject({ picture })`.
- `list(userId)` and `remove(...)` run with the caller's session, so the select and delete policies limit them to the caller's own folder.
- The paths are `${userId}/${entry.name}`, built from names Storage returned. The insert regex allows no subfolder and no `..`, and Storage deletes by exact name match. So even a crafted name cannot point at another folder.

Within the caller's own folder:
- The picture the profile names is never in the stale set.
- Objects younger than 10 minutes, or with no `created_at`, are kept.
- If the profile cannot be read, nothing is deleted.

The only way to delete a picture the profile names is a single request that takes more than 10 minutes between its upload and `setAvatarPath`. That cannot happen within function time limits. Clock skew between Vercel and the database only moves the 10-minute line.

## Findings

### MINOR 1. A deleted account's access token can still upload into its old folder, and the description says the runbook catches leftovers when it does not (T-17)

- **Where:**
  - `supabase/migrations/20261206090000_avatars.sql:63-69`: the insert policy checks only the claims' `sub`.
  - `src/features/profile/server/delete-account.ts:56-66`.
  - PR description, "Risks and rollback", the "deletion window" bullet: "the runbook's manual step finds it".
- **Attack:** A learner copies their access token from the cookies, then deletes their account from the profile page. Until the token expires (about an hour, assuming the hosted expiry is the default `jwt_expiry` of 3600), they `POST /storage/v1/object/avatars/<their uid>/<hex>.webp`.
  - `storage.objects` has no foreign key to `auth.users`. The only foreign key is `objects_bucketId_fkey`.
  - The policy and `own_avatar_count()` do not check that the user still exists.
  - The file stays forever, in a folder nobody can reach any more.
  - The action path is safe, because `count_avatar_change` fails on its foreign key once the user is gone. Direct Storage writes are not.
- **Evidence:** I inserted into `storage.objects` as `authenticated` with `sub = 00000000-0000-4000-8000-00000000dead`, a user with no row in `auth.users`, inside a transaction I rolled back. Output: `INSERT 0 1`, then `inserted for a user who does not exist: 1`.
- **Impact:** Low. Only the learner, or someone holding the learner's token, can do this, and only to their own photo. The cap of three still applies. But it makes the privacy notice's "We delete it when you ... delete your account" false for that learner. And the description's claim is wrong: a self-service deletion has no manual step, so nothing ever finds such a file.
- **Fix:** Pick one or both:
  - In `own_avatar_count()`, refuse when the profile row does not exist. Profiles cascade from `auth.users`. For example, return a count of 3 when `not exists (select 1 from public.profiles where user_id = folder::uuid)`. Add a pgTAP case for a caller with no user row.
  - Run `removeAllPictures` again with the same session after `deleteUser`. The token stays valid, so this still works, and it also closes the in-flight window.

  Also correct the description's bullet. It should say what remains and that no process finds it, not that the runbook does.

### MINOR 2. The chunk allow-list still stores free bytes in `VP8X`, `ICCP` and the image payload; the description's decision 7 says a little more than the code does (T-14, privacy)

- **Where:**
  - `src/domain/avatar.ts:106` (`first.size < 10`).
  - PR description line 260 onwards (decision 7): "So no location data is kept from a client that skips the browser's re-encoding."
- **Attack:** A hand-built client sends a valid 256 by 256 frame header, with arbitrary bytes in any of these places:
  - a `VP8X` chunk larger than 10 bytes;
  - the `ICCP` payload, which is never parsed;
  - the VP8/VP8L bitstream after its header.

  `checkAvatar` accepts it.
- **Impact:** Very low. Only the uploader is ever served the bytes, and they could already write any file straight to Storage (the "Risks" bullet). A real camera file is never a 256 by 256 WebP, so the accidental case the claim is about is covered.
- **Fix:**
  - Require `first.size === 10`. As far as I recall, libwebp refuses any other VP8X size, so a real file never has one; I did not check this against current libwebp.
  - Add a test for an odd-length `ICCP` with its padding byte, the only branch of `chunksOf` with no direct test.
  - Change decision 7's wording to "no EXIF or XMP chunk is stored". Do not imply that no data beyond the image can ride along.

### MINOR 3. Carried from review 1: two items wait on the owner (T-08, process)

- The cache header (decision 9, "Needs the owner" 3) is still `private, max-age=3600`, as `avatar-response.ts:37` and its test show. My recommendation is unchanged: `private, no-cache` with an `ETag` and 304 responses.
- The spec still says "Only the four" route handlers (02 section 9.2, `.claude/rules/server.md:25`). 06 sections 2, 4, 6 and 7.1 do not mention pictures. This is "Needs the owner" 2.

## Description claims

Accurate:
- The lock (line 12).
- The chunk set (line 17).
- The route headers (line 21).
- The runbooks (line 31).
- "Direct Storage writes skip the server's checks ... the effect is on that learner alone". With the lock, the cap of three now does bound storage.
- The cache residual.
- The note that pictures are not in the backup.
- "Untested: hosted Storage".
- The review-1 summary at line 229.

Not accurate:
- The deletion-window bullet: "the runbook's manual step finds it" (MINOR 1).
- Decision 7 says a little more than the code guarantees (MINOR 2).

## What I ran

- `pnpm vitest run` on the five picture test files:
  ```
   Test Files  5 passed (5)
        Tests  93 passed (93)
  ```
  The files were `src/domain/avatar.test.ts`, `src/features/profile/server/avatar.test.ts`, `avatar-response.test.ts`, `src/infrastructure/db/avatar-store.test.ts` and `actions.test.ts`.
- `pnpm test:db`: exit 1.
  - `19_avatars ... ok`, `01_admin_gate ... ok`.
  - `14_action_counters` failed 2 of 39: test 15 "the refused anonymous calls changed no row" and test 20 "the refused learner calls changed no row", each `have: 1, want: 0`.
  - The cause is one leftover row in `private.action_counters`: `request-email-code ... 2026-12-06 01:03:00+00 | 2`, left by an earlier e2e run. This package does not touch that file.
  - So a clean `test:db` on this branch is **not verified by me**. The description reports a pass after `supabase db reset`.
- Read-only queries on the local database:
  - `own_avatar_count` is `v | t | {search_path=""}` and contains the lock.
  - The only foreign key on `storage.objects` is to `storage.buckets`.
  - The three `avatars` policies (select, insert, delete) exist, with no update policy.
  - Isolation is `read committed`.
  - `postgres` has `bypassrls`.
  - The `avatars` bucket holds 0 objects, before and after my test.
- One rolled-back transaction (MINOR 1 evidence). Nothing was committed, and the object count was still 0 afterwards.
- Checked that the fix commits change no dependency, lockfile, workflow, `next.config`, proxy or header code.
- Read the fix diff, the migration, `19_avatars` and the cap e2e test side by side, `delete-account.ts`, both runbooks and the description.

## What I could not check from here

- `pnpm test:e2e`, including `picture-cap-journey.spec.ts`: not run, as instructed.
- `pnpm verify`: not run, since only vitest and `test:db` were allowed.
- The hosted Storage service:
  - whether it re-runs the insert policy as the caller when a signed or resumable upload completes;
  - whether it refuses an access token whose session or user has been deleted (this would remove MINOR 1 on the hosted side);
  - its isolation level and its JWT expiry.
- Supabase's security advisor on the new bucket and function, and `pnpm infra:verify` for the deployed `/api/avatar` headers.

Relevant files:
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/supabase/migrations/20261206090000_avatars.sql`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/e2e/picture-cap-journey.spec.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/domain/avatar.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/avatar.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/avatar-route.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/avatar-response.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/delete-account.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/runbooks/deletion-request.md`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/runbooks/restore.md`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/reports/pull-requests/wp/12.1-profile-picture.md`
