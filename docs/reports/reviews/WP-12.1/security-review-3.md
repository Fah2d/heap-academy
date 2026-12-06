# Security review 3: WP-12.1, learner profile pictures

**APPROVE**

Scope: the fix commits `938d65c8..a1bf6490`, checked against my review 2 and code review 2's MAJOR 1. I also read the untracked description `docs/reports/pull-requests/wp/12.1-profile-picture.md`. Worktree: `/Users/fahad/heap-fix/.claude/worktrees/wp121`. Threats weighed: T-08, T-14, T-17, T-20 and T-25.

The trigger is correct. It holds the cap of three on the row Storage really commits, on every Storage path that inserts a row. No learner can use it to read, change or delete another learner's picture or anyone's content. I found no BLOCKER and no MAJOR. There are four MINORs:
- The trigger runs before row level security. So a learner who knows another learner's user ID can learn two small facts about them, and can briefly take their folder's lock.
- The guarded `do` block's leftover risk is stated in full in one place only. Failing the migration outright would cost little.
- A narrow race remains between an upload and the account deletion.
- The two owner items carried from review 1.

The working tree also has uncommitted changes to three e2e files (`picture-files.ts`, `profile-gallery.spec.ts`, `profile-picture-journey.spec.ts`). I read them. They are design-review tests with nothing security-relevant, and they are outside this range.

## Review 2 findings

| # | Status | Notes |
|---|---|---|
| MINOR 1: a deleted account's token can upload into its old folder | **Fixed** (if the trigger exists on the hosted project; see MINOR 2 and MINOR 3) | The trigger refuses a folder with no `public.profiles` row. Profiles cascade from `auth.users` (`profiles_user_id_fkey`, `confdeltype = c`). pgTAP covers this for the owner role and for a token whose user does not exist (`19_avatars.test.sql:657-669`). The second sweep (`delete-account.ts:72`) closes the in-flight window. The description's deletion-window bullet is corrected. |
| MINOR 2: free bytes in VP8X; decision 7 claimed too much | **Fixed** | `src/domain/avatar.ts:106` is now `first.size !== 10`, with a test for a 12-byte VP8X. The odd-length `ICCP` case with its padding byte is tested at `avatar.test.ts:93-98`. Decision 7 now says "no EXIF or XMP chunk is stored", and that `ICCP` and the image bytes can still carry other data. |
| MINOR 3: cache header and spec text wait on the owner | **Open, owner** | The route still sends `private, max-age=3600` (`avatar-response.ts:37`), and `.claude/rules/server.md:25` still says "Only the four". These are "Needs the owner" 2 and 3. |

## Question 1: the trigger (`supabase/migrations/20261206090000_avatars.sql:72-111`)

**It works as built on the local stack.**
- The trigger exists as `BEFORE INSERT ... FOR EACH ROW WHEN (new.bucket_id = 'avatars')`.
- The function is `prosecdef = t` with `search_path=""`, owned by `postgres`, and its ACL is `{postgres=X/postgres}` only.
- It still fires for `authenticated`, despite the revoke, as both pgTAP and my probe show.
- It is in the `01_admin_gate` inventory.

**Lock key.** The key is `hashtextextended('avatars:' || folder, 0)`, where the folder comes from the object name.
- **A name with no folder:** the folder is `''`. All such names share one key, and all are refused at once by the profile check. I verified: `insert ... 'nofolder.webp'` as a learner gave `avatars: no learner owns this folder`. A legitimate upload never uses that key.
- **An arbitrary name:** it gets its own key. It only meets a victim's key if the name *is* the victim's user ID, or through a 64-bit hash collision.
- **Storage's own locks:** storage-api's object locks share the same single-key space. They are djb2 32-bit keys (`hashStringToInt`, `pg.js:3097`), so they lie in [0, 2^32). A collision needs our signed 64-bit key to land in that range, which happens about once in 2^32 folders. That is negligible.
- **The victim's own user ID:** this case is real, because the trigger runs **before** the insert policy. A learner who knows B's ID takes B's lock for the length of one refused statement. See MINOR 1. The lock goes at the rollback: I measured 1 advisory lock held inside a savepoint and 0 after `rollback to savepoint`. So the worst case is B's upload waiting behind refused probes for microseconds each.

**Bypass paths.** I read storage-api v1.96.0 in the local container, read-only.
- **Update or rename by a learner:** there is no update policy. A learner's `update storage.objects set name = '<B>/...'` gave `UPDATE 0` (in a transaction I rolled back).
- **Move:**
  - An unversioned move authorizes with the caller's `updateObject` (`object.js:89-101`). That throws `NoSuchKey` when no row is updated (`pg.js`, `row.id === null`). So a learner never reaches the superuser `UPDATE`, which the insert trigger would not see.
  - A versioned move uses `upsertObject`, which is an insert, so the trigger applies. The bucket's versioning is disabled, and only the service role can change that.
- **Copy:** the caller's `authorizeUpload` checks the destination, then the superuser's `upsertObject` inserts it (`object.js:834-843`). The trigger fires.
- **Upsert (`x-upsert`):**
  - On an existing name, `writeCurrentVersion` updates the row in place. No row is added, and the caller's check needs the update path, which has no policy.
  - On a new name, it is an insert, and the trigger fires.
  - I did not exercise this over HTTP.
- **Signed upload URLs, resumable uploads and the S3 protocol:** all finish in a superuser insert. The trigger is the only check at that point, and it holds.
- **Bytes of a refused upload:** if the trigger refuses at `completeUpload`, `uploader.js` catches the error and queues `ObjectAdminDelete` for the bytes. I did not check that the local or hosted queue runs it.

**`security definer`.**
- Names are qualified, apart from `count`, `exists` and `coalesce`, which always come from `pg_catalog`.
- A trigger function cannot be called directly, and execute is revoked.
- It leaks two facts through its error messages, because it runs before the policy: whether a user ID has a profile, and whether that folder holds three objects. See MINOR 1.

**The guarded `do` block.** It is acceptable only as a decision the owner has seen, and failing closed would be cheap. The residual is stated in full only in "Needs the owner" 5. See MINOR 2.

## Question 2: the second sweep

This is correct, and I found no new exposure.
- `removeAllPictures` runs with the caller's own session client (`actions.ts:80`), not the privileged one.
- The user ID comes from verified claims.
- The list and delete policies keep it inside the caller's own folder.
- The delete policy checks only `foldername = auth.uid()`, not the profile, so it still works after the user is deleted.
- storage-api checks the token's signature and expiry, not whether the session row still exists. That is true locally; hosted is not verified.
- If hosted Storage refuses the token, the sweep fails, `error:deletion-pictures-after` is logged with request ID, route and outcome only, and the deletion still succeeds. The description states this.
- The only gap is a narrow race that the trigger's profile check does not lock against (MINOR 3).

## Findings

### MINOR 1. The trigger runs before the insert policy, so its messages tell a learner whether a user ID exists and whether that folder is full, and the probe takes that folder's lock (T-20, T-14)

- **Where:** `supabase/migrations/20261206090000_avatars.sql:80-89`. Storage passes the message through at `/app/dist/storage/database/errors.js:35-37`: for code `42501`, any message without "row-level security" goes to the client verbatim, in the 403 body.
- **Attack:** learner A sends `POST /storage/v1/object/avatars/<uuid>/<32 hex>.webp`. The 403 message says one of:
  - `avatars: no learner owns this folder`: no learner has that ID;
  - `avatars: this folder is full`: a learner has it, and holds three objects;
  - `new row violates row-level security policy`: a learner has it, with fewer than three objects.

  Each probe also takes that folder's lock, and does a sequential scan of `profiles` (`user_id::text = folder` cannot use the primary key; the EXPLAIN output is `Seq Scan on profiles`).
- **Evidence:** a transaction I rolled back, as `authenticated` with A's `sub`:
  ```
  insert ... '<B>/4444...webp'      -> ERROR:  avatars: this folder is full
  insert ... '<unknown>/4444...webp' -> ERROR:  avatars: no learner owns this folder
  insert ... '<A>/4444...webp'      -> INSERT 0 1
  ```
  `after rollback|0` objects.
- **Impact:** low. User IDs never reach another learner: they are used only server-side in `profile-page.tsx` and `account-control.tsx`, and nowhere in rendered output. So the attacker needs an ID from somewhere else. The lock wait is microseconds.
- **Fix:**
  - Raise both refusals with a message that contains "row-level security", for example `new row violates row-level security policy for table "objects"`. Keep the code `42501`. Storage then returns the same generic text in all three cases.
  - Compare as `user_id = folder::uuid`, after checking the folder matches the UUID pattern, so the lookup uses the primary key.
  - Optionally, refuse before taking the lock when `auth.uid()` is set and differs from the folder. Verify first that Storage's superuser insert still carries the caller's claims; I did not check that.
  - Add a pgTAP case: as learner A, inserts into B's full folder, B's non-full folder and an unknown folder all give the same error.

### MINOR 2. The `do` block keeps going without the trigger; its residual is incomplete in the migration and in decision 14, and failing closed would only stop staging (T-14, T-17, T-25)

- **Where:**
  - `20261206090000_avatars.sql:96-111`.
  - The description: decision 14 (line 351) and "Needs the owner" 5 (line 370).
  - `delete-account.ts:68-71`.
- **The problem:**
  - The migration comment (lines 96-99) and decision 14 name only parallel uploads. Without the trigger, the T-17 protection also goes, because `own_avatar_count()` no longer checks the profile. A deleted account's token can then upload into its old folder until it expires, even one upload at a time. The comment in `delete-account.ts` ("After this the database refuses any upload into it") is then false.
  - Only "Needs the owner" 5 states both effects. Detection depends on someone reading a warning in the output of `supabase db push`. I did not check that the CLI prints `WARNING` lines.
- **Why failing closed costs little:** `.github/workflows/deploy.yml` applies migrations to staging first, and production `needs: staging-migrations`. A failed `create trigger` would stop at staging, before production. That is exactly when the owner should decide. The decision's argument, "A failed migration would instead stop the whole deploy", treats that stop as a cost, when it is the safe outcome.
- **Fix:** recommended: remove the `exception` clause (decision 14's "Reverse"). If the owner keeps it:
  - put the profile check back into `own_avatar_count()`, for example return 3 when no profile exists, so T-17 does not depend on the trigger for uploads one at a time;
  - state both effects at migration lines 96-99, in the warning text, and in decision 14.

### MINOR 3. An upload whose trigger runs just before the account deletion commits can outlive both sweeps (T-17)

- **Where:** `20261206090000_avatars.sql:83`. The description's deletion-window bullet (line 408): "After the deletion the trigger refuses any upload into the folder".
- **Attack:** the learner has two tabs. Tab B's upload reaches `completeUpload` while tab A's `deleteUser` cascade is deleting the profile.
  - Under `read committed`, a plain `exists` does not wait for the uncommitted delete. It sees the profile and passes.
  - If B commits after the second sweep's `list`, the file stays.
  - The window is milliseconds, and the learner can only do this to their own photo.
- **Fix:**
  - `select 1 from public.profiles where user_id = folder::uuid for key share`. The cascade then waits for the upload to commit, so the second sweep sees the file. If the delete is first, the trigger waits, finds the row gone, and refuses.
  - Reword the description bullet to name this window, or say it is closed once the fix is in.

### MINOR 4. Carried from review 1: two items wait on the owner (T-08, process)

- The cache header is still `private, max-age=3600` ("Needs the owner" 3). My recommendation is unchanged: `private, no-cache` with an `ETag`.
- The spec and `.claude/rules/server.md:25` still say "Only the four" route handlers, and `06-security-privacy.md` does not mention pictures ("Needs the owner" 2).

## Description claims

Accurate:
- Line 13: what the trigger does and why, matching the source and storage-api's flow.
- Line 97: the pgTAP coverage.
- Line 111 onwards: the six-upload test and its run before the fix (not re-run by me).
- Line 335: decision 7.
- Line 370: "Needs the owner" 5, both effects of a missing trigger.
- Line 406: "the cap of three, held by the trigger, bounds storage", where the trigger exists.
- "Untested: the hosted Storage service".

Not accurate or incomplete:
- Line 351, decision 14: names only parallel uploads (MINOR 2).
- Line 408: "After the deletion the trigger refuses any upload" (MINOR 3).
- The migration comment at lines 96-99 and `delete-account.ts:68-71` are code comments, not description, but they make the same incomplete claims.

## What I ran

- Targeted unit tests:
  ```
  pnpm vitest run --coverage.enabled=false src/domain/avatar.test.ts src/features/profile/server/avatar.test.ts src/features/profile/server/delete-account.test.ts src/features/profile/server/actions.test.ts src/features/profile/server/avatar-response.test.ts src/infrastructure/db/avatar-store.test.ts scripts/avatar-limits.test.ts
   Test Files  7 passed (7)
        Tests  113 passed (113)
  ```
- Read-only queries in `supabase_db_heap-academy`:
  - `storage.objects` is owned by `supabase_storage_admin`;
  - `postgres` has `TRIGGER` on it;
  - its triggers, and the guard's definition;
  - the function's ACL and `proconfig`;
  - the three `avatars` policies, with no update policy;
  - the bucket is private;
  - role flags;
  - the EXPLAIN of the profile lookup;
  - `profiles` cascades from `auth.users`;
  - 0 objects in `avatars`.
- Two transactions, both rolled back:
  - The MINOR 1 probe, plus a rename into B's folder (`UPDATE 0`). It ended with `after rollback|0`.
  - An advisory lock taken in a savepoint: held 1, then 0 after `rollback to savepoint`.
- Read storage-api v1.96.0 source in `supabase_storage_heap-academy`, read-only: `uploader.js` (upload, `completeUpload`, the bytes queued for deletion on failure), `object.js` (move, copy, `authorizeMove`), `database/pg.js` (`updateObject`, `upsertObject`, lock keys), `database/errors.js`, `internal/errors/codes.js`, `internal/hashing/string-to-int.js`.
- Read the full fix diff, the migration, `19_avatars`, `01_admin_gate`, `e2e/picture-cap-journey.spec.ts`, `delete-account.ts`, `avatar.ts`, `actions.ts`, `scripts/apply-migrations.sh`, the deploy workflow's job order, and the description.

## What I could not check from here

- `pnpm test:e2e`, `pnpm verify`, `pnpm test:db` and `supabase db reset`: not run, as instructed. I rely on your `test:db` result: Files=21, Tests=654, PASS.
- Whether hosted Supabase lets the migration role create a trigger on `storage.objects`.
- Whether the hosted Storage version follows the same upload, move and copy paths as v1.96.0.
- Whether hosted Storage refuses a deleted user's token.
- Whether `supabase db push` shows the `WARNING` in the deploy log.
- Whether the queue that deletes a refused upload's bytes runs, locally or hosted.
- `x-upsert` and move over HTTP: checked from source only.
- Supabase's security advisor on the new trigger function, and `pnpm infra:verify`.

Relevant files:
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/supabase/migrations/20261206090000_avatars.sql`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/supabase/tests/database/19_avatars.test.sql`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/supabase/tests/database/01_admin_gate.test.sql`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/e2e/picture-cap-journey.spec.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/delete-account.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/avatar.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/actions.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/domain/avatar.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/scripts/apply-migrations.sh`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/.github/workflows/deploy.yml`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/reports/pull-requests/wp/12.1-profile-picture.md`
