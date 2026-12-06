CHANGES REQUIRED

# Security review 1: WP-12.1, learner profile pictures

Scope: `git diff origin/docs/plan-12...HEAD` (14 commits, `1bd20dc7..bff88991`), in `/Users/fahad/heap-fix/.claude/worktrees/wp121`.
Threats weighed: T-07, T-08, T-14, T-15, T-17, T-20, T-25, and the privacy inventory (06 section 7.1).

Most controls hold. The bucket is private. Every policy is checked against `auth.uid()`. There is no update policy. The path check is tested for every writer. Identity comes from `getClaims()`. All reads and writes use the session client. The route forces `image/webp` and `nosniff`. Deletion checks the fresh sign-in before it removes anything. No log line carries personal data. The CSP is unchanged. No dependency or workflow changed.

Two controls do less than the code and the plan say, so the verdict is CHANGES REQUIRED.

## Findings

### MAJOR 1. The three-object cap on a folder can be beaten by parallel uploads (T-14)

- **Where:** `supabase/migrations/20261206090000_avatars.sql:31-41` and `:49-55`. The comment at `:48` says "A caller holding the public key and a session cannot fill storage."
- **Attack:** A learner takes the access token from their own cookies (`@supabase/ssr` cookies can be read by JavaScript). They send N uploads to `POST /storage/v1/object/avatars/<uid>/<hex>.webp` at the same moment. Each upload gets its own transaction, and `private.own_avatar_count()` is `stable` and takes no lock. So every insert counts only committed rows, sees fewer than 3, and passes.
  - The folder ends up with about N objects of up to 256 KB each.
  - New sign-ups are cheap (email code plus bot challenge), so many accounts can do this. That eats into the free-tier storage limit (ADR-0029, T-25).
  - The action's hourly counter does not help, because this path never touches the action.
- **Evidence:** I ran two rolled-back transactions at the same time, both as the same `sub`, against the local database. Each inserted 3 objects and each reported `session inserted|3`. Neither was refused. If both had committed, the folder would hold 6.
  - Storage-api v1.96.0 (local container, `uploader.js` `completeUpload`) runs the insert policy as the caller inside its own transaction. It locks only the object name (`waitObjectLock`), not the folder, so the race happens in production the same way.
  - `19_avatars.test.sql` tests the cap only one insert after another.
- **Fix:**
  - Make the count serialise per user. Change `private.own_avatar_count()` to `language plpgsql volatile`. Have it first `perform pg_advisory_xact_lock(hashtextextended('avatars:' || auth.uid()::text, 0));` and then count. A volatile function takes a fresh snapshot for each statement, so the count after the lock sees the other transaction's committed row.
  - Add a test that proves the cap holds under concurrency. pgTAP runs in one session, so this needs a two-connection test in `pnpm test:db`, or a script test that uses `dblink`.
  - Correct the comment at `:48`.

### MAJOR 2. Deleting an account by hand leaves the picture in Storage (T-17)

- **Where:** `docs/runbooks/deletion-request.md:21` (step 4, Studio **Delete user**) and `docs/runbooks/restore.md:88` (re-applying deletions with `delete from auth.users`). This diff changes neither file.
- **Attack / failure:** The owner follows the runbook for a learner who cannot use the profile page. The profile and completions are deleted by cascade. `storage.objects` has no cascade from `auth.users`, so the photo stays in the `avatars` bucket, under a folder nobody can reach any more.
  - The new privacy line in `src/messages/legal.ts` says "We delete it when you remove it or delete your account". That is then false.
  - The audience is young, so this is an orphaned photo of a minor.
- **Evidence:** The comment in `delete-account.ts` says it itself: "the auth user's deletion cascades to every table but not to Storage". Only the self-service path (`deleteAccount`) removes the pictures. J-10 covers only that path.
- **Fix:**
  - Add a step to `deletion-request.md` before step 4: Studio → **Storage** → `avatars` → folder `<user id>` → delete all, then confirm it is empty.
  - Add a note in `restore.md` section 5. The nightly dump excludes the `storage` schema (`scripts/backup.sh:79`), so restored profiles may name objects that no longer exist. That is harmless: they show the initial.
  - Optionally record the user ID in the step, so the same ID drives both deletions.

### MINOR 3. Pictures sent straight to Storage skip the content check and the hourly counter (T-14, privacy)

- **Where:** `src/features/profile/server/avatar.ts:67-71`, `src/domain/avatar.ts:44-81`, and the grant at `supabase/migrations/20261206090000_avatars.sql` (`grant update (avatar_path)`).
- **Attack:** With their own token, a learner can:
  - upload any bytes declared as `image/webp` (the bucket checks only the declared type);
  - point `profiles.avatar_path` at them through the Data API;
  - repeat insert and delete without limit.

  Separately, `readWebpSize` reads only the header. So even through the action, a hand-made VP8X file with EXIF or XMP chunks (for example GPS data) is stored. Metadata stripping is a property of the client only.
- **Impact:** Low. Only the owner is ever served the bytes. `/api/avatar` forces `Content-Type: image/webp` with `nosniff`, so a polyglot cannot run as HTML or SVG. The cap of 3, once MAJOR 1 is fixed, bounds storage.
- **Fix:**
  - Record this as a residual risk in 06 section 6.
  - Optionally have the server accept only the chunk set the browser writes: `VP8 `/`VP8L` alone, or `VP8X` with `ALPH`. Refuse `EXIF`, `XMP `, `ICCP`, and trailing chunks. Then the "metadata stripped" claim holds for anyone who uses the action.

### MINOR 4. `/api/avatar` stays in the browser cache for an hour after sign-out (T-08, shared devices)

- **Where:** `src/features/profile/server/avatar-response.ts:37`.
- **Attack:** On a shared school computer, learner A signs out. For up to 3600 s, anyone who requests `/api/avatar?v=<A's object name>` is answered from the private cache with no request to the server. The name appears in cached and history artefacts. 06 section 5.1 already treats signed-in responses as `private, no-store`.
- **Fix:** Use `Cache-Control: private, no-cache` with `ETag: "<object name>"` and answer `If-None-Match` with 304. That keeps the cache benefit but checks the session on every load. Also add `Cross-Origin-Resource-Policy: same-origin` to the 200 response.

### MINOR 5. The route handler makes its database calls with no timeout (07-operations section 10)

- **Where:** `src/features/profile/server/avatar-route.ts:10`, `createSessionClient("read-write")`.
- **Issue:** Only `"read-only"` wraps `fetch` in `fetchWithin(AUTH_TIMEOUT_MS)`, so a slow auth or Storage service holds every header image request open. The proxy already refreshed the session, so a GET does not need write access to cookies.
- **Fix:** Use `"read-only"`. Update `avatar-response.test.ts` if it relies on the mode.

### MINOR 6. The spec was not updated to match the new feature (process; rule 11)

- 02-architecture section 9.2 and `.claude/rules/server.md:25` still say "Only the four" route handlers. Section 9.1 does not list `updateAvatar`/`removeAvatar`.
- 06 section 2 (assets) and section 7.1 (data inventory, which ends "Nothing else is collected") do not mention profile pictures.
- 06 section 4 has no row for a file a user uploads.
- 06 section 6 still says "No per-user rate limit".
- Plan section 3 says to use the existing `ACTION_COUNTER_KEY` counter. The code adds a new counter keyed on `auth.uid()`. That is sound (the key comes from the verified token and cannot be forged), but it differs from the plan.
- **Fix:** One `spec-change` pull request that brings 02, 06, the server rule, and plan section 3 in line with the code.

## What I ran

- `pnpm verify`: exit 0. 205 test files, 3723 tests passed.
- `pnpm test:db` against the local stack: exit 1.
  - `01_admin_gate`, `05_limits` and `19_avatars` (46 tests) pass.
  - `14_action_counters` fails tests 15 and 20 ("have: 3, want: 0"). The cause is three leftover `private.action_counters` rows (`save-lesson`, `set-course-status`, `merge-progress`, window `2026-12-06 00:33`), left in the shared local database by earlier end-to-end runs. This diff does not touch that test or table.
  - I did not reset the shared database, so a clean `test:db` run is **not verified**. Run `supabase db reset && pnpm test:db` before merging.
- Two concurrent rolled-back transactions against the local database: the race in MAJOR 1. Nothing was committed, and the temporary SQL file in the container was removed.
- Local queries: the `avatars` bucket exists with `public = f`; the migration `20261206090000` is applied; the local `avatars` bucket has no objects.
- Read the storage-api v1.96.0 source in the local container: signed-upload and `completeUpload` paths, and `asCaller`/`asSuperUser`.
- Read the full diff, the migration and its tests side by side, the wrapper, the proxy and header code, the J-10 changes, the picture journey's 404 checks (another learner, a visitor, and the public and sessionless Storage URLs), and the runbooks.

## What I could not check from here

- `pnpm test:e2e`: not run, since it needs the app server and writes to the shared local database.
- Hosted Supabase settings and the Storage version in staging and production. In particular:
  - whether the hosted storage-api also re-runs the insert policy as the caller when a signed upload completes (local v1.96.0 does, through `authorizeUpload(db.asCaller())`);
  - whether hosted Storage applies any per-user rate limit.
- Whether `@supabase/ssr` auth cookies are readable by JavaScript in the deployed configuration (this makes MAJOR 1 and MINOR 3 easier, not possible).
- Supabase's security advisor on the new bucket and policies.
- `pnpm infra:verify` for the headers on a deployed `/api/avatar`.

Relevant files:
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/supabase/migrations/20261206090000_avatars.sql`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/supabase/tests/database/19_avatars.test.sql`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/avatar.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/avatar-response.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/avatar-route.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/src/domain/avatar.ts`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/runbooks/deletion-request.md`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/runbooks/restore.md`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/spec/06-security-privacy.md`
- `/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/spec/02-architecture.md`
