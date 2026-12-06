CHANGES REQUIRED

# WP-12.1 code review 1 (profile picture and name)

Scope: `git diff origin/docs/plan-12...HEAD` on `wp/12.1-profile-picture`, 14 commits from `1bd20dc7` to `bff88991`. I checked it against `docs/spec/12-profile-picture-plan.md` sections 1 to 6, FR-PRF-02, FR-PRF-03, `CLAUDE.md` and `.claude/rules/`.

No blockers. Two major findings: a race between tabs that loses the picture, and spec drift that nobody has recorded. Both are cheap to fix.

## Findings

### MAJOR 1: two tabs saving at once can delete a picture the profile still points at

**Where:** `src/features/profile/server/avatar.ts:81-87` and `:47-55`.

**What is wrong.** After it saves, `updateAvatar` deletes every object in the folder except two: its own new picture, and whatever the profile names at that moment. The plan says to delete only the previous object. Deleting everything else also catches a picture another tab has uploaded but not yet linked to the profile.

**How it happens.** This interleaving is allowed by the code as written:

1. Tab B uploads `pB`.
2. Tab A uploads `pA` and sets `avatar_path = pA`.
3. A reads the profile and gets `pA`. A lists `{p0, pA, pB}` and deletes `p0` and `pB`.
4. B sets `avatar_path = pB`. The update succeeds, because the check constraint only tests the path's shape.
5. B reads `pB`, lists `{pA}`, and deletes `pA`.

**Result.** Both tabs say "Your picture is saved." The profile names a missing object, the folder is empty, and `/api/avatar` answers 404. The learner sees their initial. The plan's promise that "any failure leaves the old picture in place" no longer holds, because `p0` is gone too.

**Why the tests miss it.** The unit test "keeps a picture another tab set meanwhile" (`avatar.test.ts:152`) covers only the case where the other tab has already set the path. `removeAvatar` running while an upload is in flight leaves the same dangling path.

**Fix.** Read the previous path before `setAvatarPath` and delete that one path, as the plan says. Clean up orphans separately, and only objects older than a short grace period (`list` returns `created_at`). Add a unit test for this interleaving: the fake store holds an uploaded-but-unlinked object when `list` runs.

### MAJOR 2: deviations from the spec and spec tables are not recorded

**What is wrong.** The code departs from plan section 3 in four ways:

- **Base64 instead of `FormData`.** The plan's line 24 says `FormData`.
- **A database counter keyed by `auth.uid()`.** The plan's line 26 says the `ACTION_COUNTER_KEY` counter.
- **An insert policy capping a folder at 3 objects.**
- **Deletion stops if picture removal fails.**

I judge all four sound:

- The wrapper does refuse `FormData` (`define-action.ts:108`).
- A user-keyed counter that runs with the owner's rights can only spend the caller's own allowance.
- The cap bounds storage for a client that skips the actions.
- Stopping deletion protects FR-PRF-03.

But nothing records them. No commit body, ADR, or spec-change exists, and the PR description `docs/reports/pull-requests/wp/12.1-profile-picture.md` is not written yet.

The spec tables also now disagree with the code:

- `docs/spec/02-architecture.md:377-384` (section 9.2) lists four route handlers, and `.claude/rules/server.md:25` says "Only the four in section 9.2". `GET /api/avatar` is a fifth, so a future review will flag it.
- `02-architecture.md:300` (the `profiles` row) and `:358` (the actions table) do not mention `avatar_path`, `updateAvatar` or `removeAvatar`.
- `docs/spec/06-security-privacy.md` section 7.1 (data inventory, around line 176) and line 23 (assets) do not list profile pictures. For photos of a young audience, this register matters.
- The nightly backup (`scripts/backup.sh:78-79`) dumps only `public`, `private` and `auth`. Pictures and `storage.objects` rows are not backed up, so after a restore `avatar_path` can point at nothing. That degrades safely to the initial, but `docs/runbooks/restore.md` should say it.

**Why it matters.** `CLAUDE.md` rule 11 and "where truth lives": when sources disagree, raise it and correct the lower one through a `spec-change` pull request. Do not leave code and spec disagreeing.

**Fix.** List the four deviations in the PR description for the owner to approve. Open a `spec-change` pull request for `02` sections 8, 9.1 and 9.2, `06` section 7.1, `.claude/rules/server.md` and the restore runbook.

### MINOR 1: the 3-object cap can be passed by concurrent inserts, and can block uploads

**Where:** `supabase/migrations/20261206090000_avatars.sql:46-55`.

- **The cap is not atomic.** `own_avatar_count() < 3` reads a snapshot, so two concurrent inserts into a folder holding 2 objects can both pass.
- **The folder can fill and stop uploads.** Orphans are removed only after a successful upload (`avatar.ts:87`). If a folder reaches 3 objects (current picture plus two failed deletes), every upload fails with the generic "could not save" message until the learner presses Remove.

**Fix.** Either clean orphans (other than the current path) before uploading, or accept and document both.

### MINOR 2: a learner can be blocked from removing their own picture

**Where:** `avatar.ts:101`.

- **Remove is rate-limited.** After 10 counted calls in an hour, the learner cannot remove their picture until the hour turns over. A removal cannot fill storage.
- **Failed attempts count.** The count runs before validation and before upload, so 10 attempts that fail during a storage outage lock the learner out for the hour. The plan says "10 changes", not 10 attempts.
- **The window is fixed** (`date_trunc('hour')`), so about 20 changes fit around an hour boundary.

**Fix.** Ask the owner whether removal should be exempt.

### MINOR 3: the account deletion window leaves a small privacy gap

**Where:** `delete-account.ts:58-62`.

- **A second tab can leave a file behind.** An upload from another tab between `removePictures` and `deleteUser` leaves an object in Storage that outlives the account, and no session can delete it afterwards.
- **A failed delete leaves a dangling path.** If `deleteUser` fails after the pictures are removed, the profile names a missing file. This degrades to the initial.

**Fix.** Accept this, or say it in the PR as a known residual for T-17.

### MINOR 4: two branches have no test that would notice a mistake

- **The client's size check is untested.** `profile-picture.tsx:233` refuses an encoded picture over 256 KB and shows `pictureTooDetailed`. Delete those lines and every test still passes. A server answer of `too_large` is tested, but in practice the schema's `max(MAX_BASE64)` turns larger requests into `invalid_input`, which shows the generic "Try again", and retrying cannot help.
- **The lossless encoder's pixels are never checked in the repository.** The unit tests check only headers and sizes. The e2e test checks that the `VP8L` file loads at 256 px, but compares pixels only for the canvas's own WebP (`profile-picture-journey.spec.ts:232`), not for the `?no-webp` upload. I checked it myself (see "Commands run"); it is correct.

**Fix.** Add a component test that returns an oversized blob. Call `servedPixel` after the `?no-webp` save as well.

### MINOR 5: error handling on the client is not exhaustive

**Where:** `profile-picture.tsx:29, 72-85, 262-266`.

- `Answer.error` is typed as `string`, and `failureWords` ends in `default` rather than an exhaustive switch with a `never` check (`.claude/rules/typescript.md`).
- `remove()` shows `removeFailed` for `not_signed_in`, where the update path would show the signed-out message.

**Fix.** Type the errors as the actions' failure unions and switch exhaustively.

### MINOR 6: the initial can render differently on server and browser

**Where:** `src/ui/primitives/avatar.tsx:28-30`.

`Intl.Segmenter(undefined)` and `toLocaleUpperCase()` with no locale use the server's locale while rendering and the browser's locale when the page loads. A name starting with "i" gives "I" on the server and "İ" in a Turkish browser, so the page logs a hydration mismatch.

**Fix.** Pass the page locale, or use `toUpperCase()`.

### MINOR 7: smaller points

- **Duplicated limit.** "10 MB" is hard-coded in `en.json:168` and in the matching Arabic string, while the code uses `MAX_SOURCE_BYTES`. If one changes, the other will be wrong.
- **Direct Storage access skips the server's checks.** A client holding the publishable key and a session can upload any file of 256 KB or less labelled `image/webp`, and set `avatar_path` through the Data API. That skips the server's WebP check and the hourly counter. Only the owner ever receives the file, with `nosniff`, so the impact is low. The PR should state it.
- **Cached picture after sign-out.** `Cache-Control: private, max-age=3600` follows the plan, but on a shared device the browser cache keeps serving the old `?v=` address for up to an hour after sign-out.
- **Uncommitted screenshots.** The worktree has uncommitted re-shot screenshots of other packages (WP-1.4, WP-10.1 and others). Discard them; do not commit them.

## Checked and found sound

- **Attribution.** All 14 commits name the same author and committer, the owner. No Claude, Anthropic, co-author or "Generated with" text. No new TODO, suppression, `.skip` or `.only`.
- **Boundaries.**
  - `src/domain/avatar.ts` is pure.
  - The route file only composes.
  - The feature `index.ts` exports the handler the same way `features/system` does.
  - All picture reads and writes use the session client, and the privileged client is untouched.
  - Identity comes from `verifiedIdentity` and the wrapper.
- **Migration and policies.** Own-folder select, insert and delete with no update policy; a name regex on insert; the `avatar_path` check constraint; and the counter table denied by default. `19_avatars.test.sql` covers anonymous, learner, another learner's folder, admin at `aal1` and admin at `aal2`, and passes. The inventory tests (`01`, `05`) were updated.
- **Lossless encoder.** I decoded its output with `sharp` (libwebp). It is bit-exact on 6 patterns.
- **Bidirectional names.** Plan section 5 was already met by `display-name.ts`; the new tests cover U+202A to U+202E and U+2066 to U+2069.
- **J-10.** The test would fail if `removePictures` were a no-op, because storage rows have no foreign key to `auth.users`.

## Commands run

- **`pnpm verify`**: format, lint, typecheck and attribution passed. Its unit-test step failed at once because another Vitest process (pid 79323) held the coverage directory. When that process had gone I ran `pnpm test` on its own: exit 0, 205 files and 3723 tests passed, all-files line coverage 90.35%.
- **`vitest run --coverage.enabled=false`** on the changed areas: 31 files, 413 tests passed.
- **`pnpm test:db`**: 21 files, 648 tests. `19_avatars` passed. `14_action_counters` failed tests 15 and 20 ("changed no row", have 3, want 0). The local database held three `private.action_counters` rows (`save-lesson`, `set-course-status`, `merge-progress`) written at 00:33 UTC by an e2e run elsewhere, and that test assumes an empty table. This is the local environment, not this branch, but `pnpm test:db` is not green on this machine until those rows are cleared.
- **Encoder check:** I encoded test patterns with `encodeLosslessWebp` (copied to `/tmp/wp121-review`) and decoded them with `sharp`. All six patterns matched exactly. Worst case, random noise with random alpha encodes to 262,324 bytes, just over the limit; the client refuses it.
- **Read-only checks:** read-only `psql` queries of the local database, `git log --format=fuller` for attribution, and greps for suppressions and TODOs.

## Not checked

- I did not run `pnpm test:e2e`. I relied on the stated evidence that the picture journey, the profile gallery and J-10 pass.
- I did not look at the screenshots or review the design and copy; that is the design reviewer's job.
- I did not run Firefox, WebKit or real Safari. The WebKit path is simulated in Chromium with `?no-webp`.
- I did not confirm that the deployed Supabase Storage version enforces the insert policy the same way as the local stack.
- The PR description and Delivery Gate report do not exist yet.
