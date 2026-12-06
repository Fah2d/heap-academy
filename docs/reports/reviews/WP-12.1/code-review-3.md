# WP-12.1 code review 3 (profile names and pictures)

**APPROVE**

Scope: the fix commits `938d65c8..a1bf6490`, read in full, and the untracked description `docs/reports/pull-requests/wp/12.1-profile-picture.md`. I checked the trigger against the local database with read-only queries, and against the storage-api v1.96.0 source in the local container.

All five findings from review 2 are fixed. The trigger closes the parallel-upload race on the path Storage really uses. I found no BLOCKER and no MAJOR. Four MINORs follow. Three come from one fact: a `BEFORE` row trigger runs before row level security checks the row.

## Review 2 findings

| Finding | Status |
|---|---|
| MAJOR 1: the lock was released before Storage's real insert | **Fixed.** `avatars_folder_guard` fires on the row that commits, including the insert made with Storage's own role. Why it holds is under "Checked and found sound". The pgTAP cases would catch two wrong versions: counting the whole bucket instead of the folder (the bucket already holds 3 objects before the "second object" case), and skipping the profile check. The e2e test now covers the real HTTP path (six uploads) and a replay of the savepoint path. One leftover wording problem is MINOR 1. |
| MAJOR 2: the Delivery Gate cited evidence that did not exist | **Fixed.** R-17: `scripts/avatar-limits.test.ts` ties `AVATAR_CHANGES_PER_HOUR` to `return total <= 10;` and `MAX_AVATAR_BYTES` to the bucket's 262144. Changing either side alone fails it. R-32: `picture-placing-keyboard-375.png` is committed, and its test checks `:focus-visible`. R-03: `noSidewaysScroll` is exported. It runs before every `saveScreen` in the journey's `screens()` and `stateScreens()` and in every gallery picture test (grep below). |
| MINOR 1: unscoped lock query, possible hang | **Fixed.** The query is scoped to `pid = ${secondBackend}`, and `close()` returns early when `exitCode !== null`. A process killed by a signal would still hang (`exitCode` stays null), but that is very unlikely with `docker exec`. |
| MINOR 2: two untested branches | **Fixed.** "still saves when the folder cannot be listed" fails if a null list returns `unavailable`. "never deletes a picture whose age Storage did not give" fails if a null `createdAt` counts as stale, and also if the null check is removed (it then throws). |
| MINOR 3: a fresh picture survives "removed" | **Fixed** by decision 13. `removeAvatar` calls `removeAllPictures`, and the test now expects an empty folder. |
| Security review 2: VP8X size, sweep after deletion | **Fixed.** `first.size !== 10`, tested with a 12-byte VP8X. `delete-account.ts` sweeps the folder again after `deleteUser`, and a failure logs `error:deletion-pictures-after` with the account still deleted (tested). One residual race is MINOR 2. |
| Design review 2: rate-limit words, Arabic notices | **Fixed.** New copy in both catalogs. The Arabic size and hourly-limit notices are asserted word for word, plural and Latin digits included. |

## Findings

### MINOR 1: the insert policy does not refuse a fourth object "early"; the trigger runs first, so the policy's count never decides while the trigger exists

**Where:**
- `supabase/migrations/20261206090000_avatars.sql:46-50` ("This policy refuses a fourth early").
- The description, line 12: "which refuses a fourth object early".
- `e2e/picture-cap-journey.spec.ts:167-168`: "The second passes the policy … and must then wait for the first before its row goes in".

**What is wrong.** PostgreSQL fires `BEFORE` row triggers first and checks the row level security `WITH CHECK` expressions after them. So on every insert, Storage's policy-check insert included, the trigger has already locked, counted and refused before `own_avatar_count() < 3` runs.

**Effects:**
- With the trigger present, deleting the `< 3` clause from the policy changes nothing, and no test would notice. The pgTAP case "a fourth object in one folder is refused" (`19_avatars:107-110`, message `null`) is now satisfied by the trigger.
- The clause only matters in the fallback of decision 14, where the trigger is missing.
- In the two-session replay, the second session does not pass the policy and then wait. It waits inside the trigger during the policy-check insert, inside the savepoint. The test still proves what it claims, but its comment describes the wrong step.

**Fix.** Describe the clause as a backstop for a project without the trigger, in the migration comment and description line 12, and correct the e2e comment. Or drop the clause and `own_avatar_count()` if the owner chooses to fail the migration when the trigger is refused ("Needs the owner" 5).

### MINOR 2: an upload in flight can still pass the profile check while the account is being deleted, and land after the second sweep

**Where:** `avatars_folder_guard` line 83, `delete-account.ts:68-74`, and the description's "Risks" bullet 3: "After the deletion the trigger refuses any upload into the folder".

**How it happens:**
1. Upload transaction T1: its trigger sees the profile and returns. T1 has not committed yet.
2. `deleteUser` deletes `auth.users`, which cascades to `profiles`, and commits. Nothing makes it wait for T1, because `storage.objects` has no foreign key to `profiles` and the trigger takes no row lock.
3. The second sweep lists the folder. It cannot see T1's uncommitted row.
4. T1 commits. The object is left in a folder nobody can reach.

The window is milliseconds, and only the learner's own photo is affected. The description says no such gap remains apart from a failed sweep or a missing trigger, so the claim is wrong.

**Fix.** Lock the profile row in the trigger:

```sql
perform 1 from public.profiles where user_id = folder::uuid for key share;
if not found then raise exception ...
```

Guard the cast with a UUID regex first. A `DELETE` then waits for T1 to commit, so the second sweep sees T1's object. An upload that starts after the delete is refused, because under READ COMMITTED the lock rechecks the row once the delete commits. `FOR KEY SHARE` does not block display-name updates.

The same rewrite fixes a smaller point: `user_id::text = folder` cannot use `profiles_pkey`. I checked the plan:

```
$ explain select 1 from public.profiles where user_id::text = '…2001';
 Seq Scan on profiles  (cost=0.00..1.30 rows=1 width=4)
   Filter: ((user_id)::text = '…'::text)
```

That is one sequential scan of `profiles` per upload, while the folder lock is held. If the owner keeps the code as it is, record the race under "Risks" instead.

### MINOR 3: the trigger's error messages reach the client and reveal whether a user ID belongs to a learner, and whether their folder is full

**Where:** `avatars_folder_guard:83-89`, together with storage-api `database/errors.js:35-37`:

```js
case "42501":
  return ERRORS.AccessDenied(
    pgError.message.includes("row-level security") ? "new row violates row-level security policy" : pgError.message, …
```

**How it happens.** Any signed-in learner posts to `/storage/v1/object/avatars/<other-uuid>/<hex>.webp`. The trigger runs before the policy (MINOR 1), so the 403 body says one of three things:
- "avatars: no learner owns this folder" (no such learner);
- "avatars: this folder is full" (a learner with 3 objects);
- the row level security message (a learner with fewer).

User IDs are random UUIDs and are not shown to other learners, so the attacker must already know the ID. That keeps the impact low. It is still an internal message passed to a client (`.claude/rules/server.md`: "Never pass a database error message to the client"). A side effect: any learner can briefly take another folder's advisory lock.

**Fix.** Use one message for both refusals, for example `'avatars: upload refused'`, and update the three pgTAP and e2e assertions. Or start the trigger with `return new` when the folder is not the caller's, if the claims Storage sets in its own-role insert can be relied on.

### MINOR 4: the fallback in decision 14 is probably never used, and if it were, it would fail silently

**Where:** `avatars_folder_guard`, the `do` block at lines 100-111, and decision 14.

**Evidence from the local stack.** `postgres` is not a superuser here, and it holds `TRIGGER` on `storage.objects` with grant option, granted by `supabase_storage_admin`:

```
postgres | rolsuper f | rolbypassrls t
relacl: {…,postgres=a*r*w*d*D*x*t*m*/supabase_storage_admin,…}
```

So `CREATE TRIGGER` succeeds through an explicit grant, not superuser rights. That suggests the same image on a hosted project grants it too (not verified).

If a project did refuse it:
- The only signal is a `WARNING` in the deploy log.
- The cap would stand on a policy clause that, as MINOR 1 shows, no test exercises.
- T-17's "no profile" guard would be gone.

The block is recorded and put to the owner ("Needs the owner" 5), so this is not a rule violation.

**Fix (owner's choice).** Recommend removing the `exception` clause, so a project that refuses the trigger fails loudly. At least add a post-deploy check, `select 1 from pg_trigger where tgname = 'avatars_folder_guard'`, to the deploy workflow or `infra:verify`, so the warning cannot be missed.

### Description accuracy (folded into the findings above)

- Line 12 and the migration comment: MINOR 1.
- Risks bullet 3: MINOR 2.
- R-32 still says "both e2e files assert focus with no manual `.focus()`". The new gallery keyboard test calls `change.focus()` on the button before pressing Enter. The focus it asserts, on the circle, is moved by the component, so the substance holds. Change the wording to "no manual `.focus()` on the element whose focus is asserted".

## Checked and found sound

**Lock and snapshot semantics under READ COMMITTED.**
- The isolation is READ COMMITTED: `default_transaction_isolation` is `read committed`, and Storage's `withTransaction` passes no isolation option.
- The trigger function is `plpgsql volatile`, so each statement after the `PERFORM pg_advisory_xact_lock(...)` takes a new snapshot. The `exists` and `count` checks therefore see every insert into the folder that committed while this one waited.
- The `BEFORE` trigger counts committed rows plus this transaction's own, not the row being inserted, so refusing at 3 or more is the right bound.

**The insert inside Storage's own transaction** (v1.96.0, `uploader.js` `completeUpload`, `pg.js` `writeCurrentVersion`). The order in one upload:
1. `waitObjectLock` (an advisory lock per object name).
2. `findBucketById … forShare`.
3. `findObject … forUpdate`.
4. `authorizeUpload` inside a savepoint, which fires the trigger as the caller.
5. Rollback to the savepoint, which releases that lock.
6. `INSERT … ON CONFLICT … DO UPDATE` with Storage's own role. A `BEFORE INSERT` trigger fires on that statement too, so the trigger locks again and holds the lock until the commit.

Both lock acquisitions in the savepoint and at the top level were confirmed by the replay test. Every upload takes its locks in the same order (object lock, then folder lock), and deletes take no folder lock, so I found no lock-order inversion. The bytes are written to the backend before this transaction starts, so the folder lock is held only for a few statements.

**`security definer` safety.**
- `search_path = ''`, and every name is qualified (`storage.foldername`, `public.profiles`, `storage.objects`, `pg_catalog.*`).
- EXECUTE is revoked from every API role (`proacl {postgres=X/postgres}`), and a trigger function cannot be called directly. The trigger still fires for `authenticated` and `supabase_storage_admin`, which is proven by the pgTAP case with `set local role authenticated` and by the HTTP test.
- `new.name` reaches the queries only as a value: no dynamic SQL.
- `01_admin_gate`'s inventory lists the new function.

**Legitimate uploads and the dashboard.**
- The server action uploads a new random name into the caller's own folder. Only an existing profile at 2 or fewer objects can upload, the same as the policy before, so the limit is unchanged.
- The trigger's `WHEN (new.bucket_id = 'avatars')` leaves other buckets alone. The dashboard can no longer write into `avatars` outside a learner's folder, as decision 3 states.
- Storage's `x-upsert` overwrite of a name in a full folder would now be refused. The app never upserts.
- The bucket has `versioning_status = DISABLED`, so a delete is a plain `DELETE` (`pg.js` `deleteObjects:1399`). If the owner ever enables versioning, deletes would insert delete markers through this trigger: removals in a full folder and the sweep after deletion would be refused, and archived rows would count toward the cap. Worth one line in the runbook. It is not a defect today.

**The guarded `do` block.** It catches only `insufficient_privilege` (42501, which also covers "must be owner"), and the trigger exists locally (checked in `pg_trigger`). Its policy concerns are MINOR 4.

**The new cap tests.**
- Six uploads: two assertions together, exactly 3 accepted and exactly 3 stored. The result does not depend on the order of the requests. The folder is emptied before and after.
- The two-session replay waits for conditions, never for time: the `backend:` echo, markers, and `pg_locks` scoped to the pid. Sessions close in a safe order: first ends its transaction, then second is released. `afterAll` deletes the user. I ran neither (constraint), but my reading matches the description's "against the old migration" result. Under the old migration the first session held no lock after its savepoints were rolled back, so the second could not wait.

**`removeAvatar` and `removeAllPictures`.** A failed list deletes nothing and does not clear the path (tested). `actions.ts` no longer passes `now`, and the narrowed `Pick` type keeps it out.

**Attribution and checks.** All 5 commits have the owner as author and committer. No Claude, Anthropic, co-author or "Generated with" text. No `.skip`, `.only`, `fixme`, suppression, sleep, timeout, retry or TODO was added.

## Commands run

```
$ pnpm vitest run --coverage.enabled=false scripts/avatar-limits.test.ts src/domain/avatar.test.ts src/features/profile/server src/features/profile/components/profile-picture.test.tsx
 Test Files  8 passed (8)
      Tests  156 passed (156)
```

Read-only database queries (`docker exec supabase_db_heap-academy psql -U postgres -X -c …`):

```
pg_trigger on storage.objects:
 avatars_folder_guard | O | CREATE TRIGGER avatars_folder_guard BEFORE INSERT ON storage.objects FOR EACH ROW WHEN ((new.bucket_id = 'avatars'::text)) EXECUTE FUNCTION private.avatars_folder_guard()
roles: postgres rolsuper f, rolbypassrls t; supabase_storage_admin f, f
storage.objects owner: supabase_storage_admin; has_table_privilege('postgres', …, 'TRIGGER') = t
avatars_folder_guard: owner postgres, prosecdef t, proconfig {search_path=""}, proacl {postgres=X/postgres}
has_function_privilege(storage_admin | authenticated, guard, EXECUTE) = f | f
profiles_user_id_fkey: FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
explain profiles lookup: Seq Scan on profiles, Filter: ((user_id)::text = …)
avatars bucket: versioning_status DISABLED
default_transaction_isolation: read committed
Storage image: public.ecr.aws/supabase/storage-api:v1.96.0
```

Other checks:
- Read-only `grep` and `sed` in `supabase_storage_heap-academy` over `/app/dist/storage/uploader.js`, `database/pg.js` (`completeUpload`, `withTransaction`, `testPermission`, `writeCurrentVersion`, `deleteObjects`) and `database/errors.js` (the 42501 mapping).
- `git log --format='%h|%an <%ae>|%cn <%ce>' 938d65c8..a1bf6490`: owner only. The grep of the commit messages for attribution exited 1 (no match). The grep of added lines for skip, suppression and sleep patterns exited 1.
- Greps that every `saveScreen` in the journey and the gallery comes after `noSidewaysScroll` and `noAxeViolations`.

## Not checked

- I did not run `pnpm verify`, `pnpm test:db`, `supabase db reset` or any e2e test (constraint). I relied on your stated runs: verify 206 files and 3752 tests, test:db 21 files and 654 tests. I could not reproduce the "against the old migration" e2e output.
- I did not test empirically that the trigger runs before row level security (MINOR 1 and 3). That rests on how PostgreSQL orders the checks on insert. A write test was not allowed.
- MINOR 2's race was not reproduced.
- Whether a hosted Supabase project allows `CREATE TRIGGER` on `storage.objects`, and how hosted Storage behaves (its version, and whether it accepts a deleted user's token for the second sweep).
- No test deletes a real object with a token whose user is gone: J-10's second sweep finds an empty folder.
- I did not review the screenshots or the copy for design (the design reviewer's job).

Relevant files:
- /Users/fahad/heap-fix/.claude/worktrees/wp121/supabase/migrations/20261206090000_avatars.sql
- /Users/fahad/heap-fix/.claude/worktrees/wp121/e2e/picture-cap-journey.spec.ts
- /Users/fahad/heap-fix/.claude/worktrees/wp121/supabase/tests/database/19_avatars.test.sql
- /Users/fahad/heap-fix/.claude/worktrees/wp121/src/features/profile/server/delete-account.ts
- /Users/fahad/heap-fix/.claude/worktrees/wp121/docs/reports/pull-requests/wp/12.1-profile-picture.md
