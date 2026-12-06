# WP-12.1 code review 2 (profile names and pictures)

**CHANGES REQUIRED**

Scope: the fix commits `bb6cdb30..938d65c8` on top of review 1's range, read in full. I also read the description `docs/reports/pull-requests/wp/12.1-profile-picture.md`. That file changed while I was reviewing, and the Delivery Gate section was rewritten; I checked the version on disk now. HEAD is `938d65c8` and the working tree has no other changes.

The fix for review 1's race is correct and well tested. Two new MAJOR findings:

- The advisory lock does not close the parallel-upload race on the path Storage really uses, and the e2e test that "proves" it tests a different path.
- The rewritten Delivery Gate cites evidence that does not exist at this commit.

## Review 1 findings

| Finding | Status |
|---|---|
| MAJOR 1: two tabs can delete a named picture | **Fixed.** `updateAvatar` reads the previous path before uploading and, after saving, deletes only that path. Leftovers are deleted only when older than `STALE_PICTURE_MS`. I replayed the interleaving from review 1 against the new code: the profile ends up naming `pB`, which exists, and `pA` is left until it goes stale. `avatar.test.ts:200` would fail on the old `removeOthers` (it deleted `other`). A two-tab residual on removal remains, see MINOR 3. |
| MAJOR 2: deviations not recorded | **Answered in the description.** Decisions 1 to 4 and 8 are listed under "Deviations". "Needs the owner" 2 lists every spec and rules file that now disagrees with the code, `.claude/rules/server.md` "Only the four" included. `restore.md` now says pictures are not in the backup. The disagreement stays until the owner acts on the `spec-change`. |
| MINOR 1: the cap is not atomic, and a full folder blocks uploads | **Atomic part: claimed fixed, but not effective through Storage** (new MAJOR 1). **Blocking part: partly fixed.** Stale leftovers are now removed before the upload. Leftovers younger than 10 minutes still block for up to 10 minutes, which decision 8 accepts. |
| MINOR 2: removal is rate-limited | **Answered:** decision 11, "Needs the owner" 4. |
| MINOR 3: gap during account deletion | **Answered:** "Risks". |
| MINOR 4: two untested branches | **Fixed.** `profile-picture.test.tsx` "refuses a placed picture that comes out over 256 KB" fails if the client size check is deleted. The journey now calls `servedPixel` after the `?no-webp` save. |
| MINOR 5: failure handling not exhaustive | **Fixed.** `saveFailure` and `removeFailure` are exhaustive with `satisfies never`. `ActionFailure` repeats `WrapperError`, which is correct because a client component may not import from `src/infrastructure`. Passing the real actions in `profile-view.tsx` is type-checked, so a new server failure would fail `tsc`. Removal now shows the signed-out notice for `not_signed_in`. |
| MINOR 6: the initial differs between server and browser | **Fixed:** `Intl.Segmenter("und")` and `toUpperCase()`, with a test that fails on `toLocaleUpperCase`. |
| MINOR 7: smaller points | **10 MB:** fixed (`{megabytes}` comes from `MAX_SOURCE_BYTES`). **Direct Storage writes:** "Risks". **Cache after sign-out:** "Needs the owner" 3. **Stray screenshots:** the worktree is clean. The WP-8.2 re-shots committed in `4a88a61a` are intended and stated. |

## Findings

### MAJOR 1: through the Storage API, the advisory lock is released before the real insert, so parallel uploads can still pass the cap

**Where:** `supabase/migrations/20261206090000_avatars.sql:32-36, 37-54, 62, 68` and `e2e/picture-cap-journey.spec.ts:53-56`. Also these description claims:
- line 12, "uploads sent at the same moment wait for each other";
- line 41, "a folder to 3 objects (also under parallel uploads)";
- "Needs the owner" 5, the policies "should hold the same".

**What is wrong.** The lock only works if the insert policy is checked inside the transaction that commits the row. Storage-api v1.96.0, the version the local stack runs, does not do that. I read its source in the local container (read-only):

```
uploader.js:176  const written = await this.db.asSuperUser().withTransaction(async (db) => {
uploader.js:195    await this.authorizeUpload(db.asCaller(), {...})      // policy check
uploader.js:206    const newObject = await db.upsertObject({...})        // the real insert, as superuser
uploader.js:54   await db.testPermission((permissionDb) => ... createObject(object))
pg.js:281-287    testPermission: withTransaction(...) then throw testPermissionRollbackError
pg.js:147-155    nested withTransaction: createSavepoint(tnx, savepoint), rolled back on error
```

So, in order:
1. The caller's insert, and with it `own_avatar_count()` and its `pg_advisory_xact_lock`, runs inside a savepoint.
2. Storage then rolls back to that savepoint.
3. The row that commits is inserted by the superuser connection, which the `to authenticated` policy does not apply to.

The PostgreSQL manual (Explicit Locking) says: "if a lock is acquired after establishing a savepoint, the lock is released immediately if the savepoint is rolled back to". Advisory transaction locks are ordinary lock-manager locks, so the same applies to them.

**How it happens.** The folder holds 2 objects, and N uploads start at once:
1. Each runs its policy check under the lock and counts 2 committed rows.
2. Each releases the lock at the rollback to the savepoint.
3. Each then commits its superuser insert.

The folder ends with 2 + N objects. The window is now from the rollback to the commit (one upsert and a commit, so milliseconds), not the whole request. It is narrower than before but still open.

**Why the test misses it.** The cap test runs `insert into storage.objects` as `authenticated` in a plain transaction. There the policy is checked on the row that commits, which is not the path Storage takes. Its "failed before the fix" run proves the lock works for that path only.

**Not reproduced.** I was told not to touch the database or run e2e. This finding rests on the storage-api source and the PostgreSQL documentation.

**Fix:**
1. Change the cap test to send two parallel uploads through `POST /storage/v1/object/avatars/...` to a folder that already holds 2, and record the result.
2. If it passes 3, there is no place the policy can enforce the cap on the committed row. Options:
   - a trigger on `storage.objects`, if the hosted project allows one (check first);
   - accept a bound per burst and record it as a residual in "Risks" for the owner.
3. Correct the migration comments at `:32-36` and `:62`, and the three description claims.

### MAJOR 2: the rewritten Delivery Gate cites evidence that does not exist at `938d65c8`

**Where:** `docs/reports/pull-requests/wp/12.1-profile-picture.md:203, 204, 212`.

- **R-17** says "a unit test ties the constant to the migration's limit". No test references `AVATAR_CHANGES_PER_HOUR` except the component that uses it. Its only link to the SQL `total <= 10` is a comment in `src/domain/avatar.ts:11-16`.

  ```
  $ grep -rn "AVATAR_CHANGES_PER_HOUR" src supabase e2e scripts | grep -v "^src/domain/avatar.ts\|profile-picture.tsx"
  (no output)
  ```

- **R-32** cites `picture-placing-keyboard-375.png`, but `ls docs/reports/screens/WP-12.1/ | grep -i keyboard` prints nothing.
- **R-03** says the overflow check runs "at every width of the journey's profile, header and Arabic state screens". `noSidewaysScroll` is local to `e2e/journeys.ts:81` and is not exported. `profile-picture-journey.spec.ts` never checks for sideways scroll; its `screens()` and `stateScreens()` only call `saveScreen`. Only the English gallery states are checked.

**Why it matters.** `CLAUDE.md` rule 1. The description may still be in progress, since it changed during this review. Either way, every claim must be true before the pull request opens.

**Fix:**
- Add the test, for example a pgTAP or unit check that reads the limit from one source.
- Commit the keyboard screenshot.
- Export and call the overflow check in the journey.
- Otherwise, reword R-17, R-32 and R-03 to what exists.

### MINOR 1: the cap e2e test can pass for the wrong reason, and can hang

**Where:** `e2e/picture-cap-journey.spec.ts:101, 58-62`.

- **Unscoped lock query.** It counts any advisory lock that is waiting, in any session. Another test's upload waiting on the lock during a parallel run would satisfy the poll before `second` has run, and the test would then pass even with no lock. Scope the query to the second session's `pg_backend_pid()` (have the session `\echo` it), or to the lock's `objid`.
- **Possible hang.** `close()` waits for a `close` event that has already fired if `docker exec` failed at once, for example a different container name. The test then hangs until Playwright's timeout instead of failing with a message. Check `exitCode` first.

### MINOR 2: two branches of the new use cases have no test

**Where:** `src/features/profile/server/avatar.ts:86` and `:55`.

- **List failure in `updateAvatar`.** Coverage reports line 86's branch as uncovered: the case where `list` returns null. An implementation that returned `unavailable` there, or that crashed, would pass every test.
- **`createdAt === null`.** The rule that such objects are never deleted has no use-case test.

Add one test each.

### MINOR 3: after "Your picture is removed", a recent picture can stay in Storage indefinitely

**Where:** `avatar.ts:109-130`. Both cases are missing from the description's "Risks".

`removeAvatar` keeps any object younger than 10 minutes that the profile does not name. Two ways to get there:

- **Two tabs:** another tab's upload that is in flight.
- **One tab, two failures:** `setAvatarPath` fails, then `remove([path])` also fails.

Either way, the learner sees "removed" while a photo they uploaded stays stored. It goes only at a later change or at account deletion. If they never change their picture again, it stays.

This conflicts with the privacy line "We delete it when you remove it", for a young audience. The comment at `:106-107` admits the two-tab case. Record both in "Risks", or delete fresh unnamed objects on removal too: a tab racing an explicit Remove losing its upload is acceptable.

## Checked and found sound

- **`updateAvatar` order.**
  1. Count the change.
  2. Check the bytes.
  3. Read the previous path.
  4. Remove stale leftovers, but only when the profile was read.
  5. Upload.
  6. Set the path; if that fails, delete the new object.
  7. Delete the previous path.

  The previous path is never named again after step 6, because names are random. If the profile cannot be read, nothing is deleted. The tests would catch these wrong versions:
  - stale cleanup with `keep = null` ("keeps the old picture when the upload fails");
  - `>` instead of `>=` at the boundary (`LONG_AGO` is exactly `STALE_PICTURE_MS`);
  - deleting the previous path before setting the new one.
- **`removeAvatar`.** It deletes the named object and stale ones, and keeps a fresh unnamed object. If the profile or the list cannot be read, it deletes nothing. `removeAllPictures` still deletes everything for account deletion.
- **`readWebpSize`.**
  - Chunks are walked with even-length padding (tested with an odd `ICCP`). Trailing bytes and chunks that run past the end are refused.
  - The image must be the last chunk.
  - `VP8X` must come first. Only `ICCP` then `ALPH` may stand between it and the image, each at most once.
  - The EXIF, XMP and animation flags are refused, and each flag has its own test.
  - The canvas size must match the frame size.

  One gap, which the description covers under direct writes: `ICCP` and the VP8 payload remain arbitrary bytes. That affects only the uploader.
- **`own_avatar_count()` as SQL.** `security definer`, `search_path = ''`, the uid read through a subquery, and execute granted to `authenticated` only. It works for a plain transaction under READ COMMITTED. The problem is only Storage's savepoint path (MAJOR 1). Editing this migration is fine: it is new in this branch and has not been applied anywhere.
- **The cap test otherwise.** It waits on conditions, not time. It cleans up before and after with `allow_delete_query`. Its user ID is unique in `e2e/`.
- **`avatar-store.list`.** It returns a valid `createdAt`, null for a missing or bad date, and skips folders. All three cases are tested.
- **`profile-picture.tsx`.** Focus moves to the circle on `isPlacing`, and the unit test and both e2e files assert it with `toBeFocused`, with no manual `.focus()`. The focus owed after a save or removal still waits for `removing` and one frame.
- **`profile-gallery.tsx`.** Its exhaustive switch is sound. `useState` keeps the "saved once" memory across `router.refresh`. Every test loads it with `page.goto`, so a stale outcome prop cannot occur.
- **The rest.**
  - Copy: Arabic `few`/`other` plurals with `latn` digits.
  - `/api/avatar`: now on the read-only client with `fetchWithin(AUTH_TIMEOUT_MS)`, plus `Cross-Origin-Resource-Policy: same-origin`.
  - The deletion runbook step.
- **Description claims checked true:**
  - decisions 1 to 12 match the code;
  - "Risks" bullets 1 to 4 are accurate;
  - test totals and the `check-messages` count match my run;
  - the "failed before its fix" note on review 1's MAJOR 1 admits that no failing run was recorded.
- **Attribution.** All 21 commits have the owner as author and committer. No Claude, Anthropic, co-author or "Generated with" text. No TODO, suppression, `.skip`, `.only`, sleep or retry was added.

## Commands run

```
$ pnpm verify > /tmp/wp121-cr2-verify.log 2>&1; echo "exit=$?"
exit=0
All matched files use Prettier code style!
check-messages: 338 keys match.
 Test Files  205 passed (205)
      Tests  3745 passed (3745)
All files          |   89.22 |    85.68 |      86 |   90.29 |
```

The "check-messages: 1 problem(s)" line in the log comes from that script's own unit test running on a temporary fixture, not from the repository.

```
$ pnpm vitest run --coverage.enabled=false src/features/profile src/domain/avatar.test.ts src/infrastructure/db/avatar-store.test.ts src/ui/primitives/avatar.test.tsx
 Test Files  11 passed (11)
      Tests  209 passed (209)
```

Coverage of the server `avatar.ts` (from the verify run): 98.21 statements, 97.14 branches, 100 lines, branch uncovered at line 86.

I also ran:
- `git log --format` checks for attribution;
- greps of the added lines;
- read-only `docker exec supabase_storage_heap-academy grep/sed` over `/app/dist/storage/uploader.js` and `database/pg.js` (storage-api v1.96.0);
- greps checking the description's claims.

## Not checked

- I did not reproduce MAJOR 1 against the running stack (no database or e2e, as instructed).
- I did not run `pnpm test:e2e` or `pnpm test:db`; I relied on the stated runs.
- I did not check the hosted Storage version or how it behaves.
- I did not check that the WebP allow-list accepts Firefox's canvas output; only Chromium's output and the in-repo encoder were exercised.
- I did not review screenshots, copy or design (the design reviewer's job), or re-verify the security review's other findings.
