# Security review 1: WP-15.2, leaderboard page

Reviewer: `security-reviewer`, fresh context. Scope: `c4bb28b1..d8b9b1aa` (8 commits, 77 files). The reviewer works read-only, so the implementer saved this report as the reviewer returned it.

Verdict: **CHANGES REQUIRED**

## Findings

### BLOCKER: a listed learner can put their own picture in another learner's row

- **Where:** `src/content/leaderboard.ts:131` (`listedPicture`), together with `src/features/leaderboard/server/page-model.ts:45` and `src/features/admin/components/learners-page.tsx:47`, which build the picture address from the object name alone.
- **Threats:** T-26 and T-28.
- **The flaw:** the route finds the picture by the 32-hex object name only, and takes the first row that matches, in place order. Object names are only unique inside one learner's folder, and a learner chooses their own: `20261206090000_avatars.sql:51-57` lets a signed-in user upload any `<own id>/<32 hex>.webp`, and `:121-126` grants `update (avatar_path)` with only a format check.
- **The attack:** attacker M joins and ranks above victim V (forged completions are accepted, T-27). M reads V's object name N from the page HTML, uploads an offensive 256×256 WebP to `avatars/M/N.webp`, and sets `profiles.avatar_path = 'M/N.webp'` through the Data API. Within the minute's cache, `find` hits M's row first, and Storage's policy allows the download because `M/N.webp` is M's current picture and M is listed.
- **The effect:** everyone sees M's picture in V's row; the same picture shows in both rows, on the public page and in the owner's table, so the owner's one control can hit the victim; after M is removed the host's cache keeps the swapped picture under V's address for up to an hour. Without uploading anything, M can point `avatar_path` at a missing `M/N.webp` and blank V's picture.
- **Fix:** address each picture by something unique to the whole path, for example the first 32 hex of SHA-256(`picture_path`), matched in `listedPicture` against the same digest of each cached row. Add a test: two rows with the same object name in different folders each serve their own bytes.

### MINOR: removal does not take the picture out of the host's cache

`src/features/leaderboard/server/picture-response.ts:34`, `docs/spec/06-security-privacy.md:80` (T-26). A 200 already held by the host's cache keeps answering for up to an hour after a removal. Fix: word T-26 and section 6 to say this and list it under "Needs the owner", or shorten `s-maxage`.

### MINOR: a query string gets past the host's cache to Storage

`src/app/api/leaderboard/picture/[name]/route.ts:5` (T-29, T-25). The host's cache keys on the query string, so `?r=1`, `?r=2` each miss it and download up to 256 KB from Storage. Fix: answer 404 with `no-store` when the query is not empty, with a route test.

### MINOR (carried from WP-15.1 review 4): U+1D159 passes both name rules

`src/domain/display-name.ts:10`, `supabase/migrations/20261209090000_leaderboard.sql:108`. Fix: add it to the app's `BLANK` list now, with a test; the SQL side needs the next migration.

## Checked, no finding

- Path tricks on the session-less prefix: `%2e%2e` and `..` are normalized before the check; `..%2f` stays inside the segment and fails the pattern; the branch still sets the policy, nonce, reporting endpoints and request ID, and strips the client's markers.
- Picture response: fixed `image/webp`, `nosniff`, `CORP same-origin`, no `Set-Cookie`, 404 `no-store`, only a still 256×256 WebP of at most 256 KB; Storage re-checks "listed".
- No user ID reaches a guest's or learner's browser: `ShownRow` and `PanelState` carry none; the canary adds a listed learner's ID as a needle for a guest and a learner.
- Admin section: behind the guard, `private, no-store`, admin wrapper, strict schema, database re-check at `aal2`; a removed learner shows the initial only; un-exporting the input schema weakens nothing.
- Names drawn as text in a `bdi`, clipped to the row.
- e2e secret: read from the environment, never logged or committed.

## What the reviewer ran

`git log`, `git diff --stat`, a full read of the route, `listedPicture`, the proxy, the page model, components, admin files, profile changes, canary and journey specs, the avatars and leaderboard migrations, T-25 to T-29, section 6, ADR-0038 and the 15.1 reviews; `pnpm vitest run` on 12 files (241 tests passed); URL-normalization probes; a grep for secrets. Not run: verify, test:db, e2e, the BLOCKER repro on the live stack, the host's cache and firewall.

## Implementer's response (fixed in `c90a916a`)

- BLOCKER: fixed as proposed. `src/content/picture-key.ts` keys a picture by the first 128 bits of SHA-256 of its whole path; `listedPicture`, the page model and the owner's table use it. Test `[T-28] [T-26] two learners with the same object name each get their own picture at their own key`; the journey checks that an object name no longer opens a picture.
- Host cache after removal: T-26 now says so; listed under "Needs the owner".
- Query string: the route answers 404 `no-store` to any query string; route test and a journey check.
- U+1D159: added to the app's rule with tests; the database's rule waits for WP-15.3's migration (Needs the owner).
