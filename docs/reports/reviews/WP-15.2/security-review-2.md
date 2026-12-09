# Security review 2: WP-15.2, leaderboard page

Reviewer: `security-reviewer`, fresh context. Scope: `c90a916a` (the round-one fixes), `e1e4e0d0` (round-one reports), `c79224db` (header gap, gallery locator; no security effect). The reviewer works read-only, so the implementer saved this report as the reviewer returned it.

Verdict: **APPROVE**, with two MINORs.

## Round-one findings

- **BLOCKER (a learner planting a picture at another learner's address): closed.** `listedPicture` finds a row by `pictureKey(row.picturePath) === key`, the first 128 bits of SHA-256 of the whole path. The constraint `profiles_avatar_path_own_folder` ties `avatar_path` to the row's own folder, so no two learners share a path; taking another's key would need a second preimage of a truncated SHA-256. The page model and the owner's table both build the address with `pictureKey`. Tests: the two-learners-one-name unit test and the e2e object-name 404.
- **MINOR (host cache after a removal): closed as documentation** in T-26 and "Needs the owner".
- **MINOR (query strings past the host's cache): mostly closed; open through percent-encoding** (MINOR 1 below).
- **MINOR (U+1D159): closed in the app; open in the database** until WP-15.3's migration, as acknowledged.

## New findings

### MINOR 1: a percent-encoded key gets past the proxy's exact match and the host's cache

`src/app/api/leaderboard/picture/[name]/route.ts:8`, `picture-response.ts:34` (T-29, T-25). `/api/leaderboard/picture/%30123…` keeps `%30` in the proxy's pathname (no match, so the session refresh runs), while Next.js decodes route params, so the route serves the picture. Each of about 2^32 spellings is a different cache key for the host, each downloading up to 256 KB from Storage. Also, `new URL(".../abc?").search` is `""`, so the `"?"` unit case never reaches the real route. Fix: accept only when the raw path and query are exactly `pictureAddress(key)`; add a route-level test with a real `Request` for `%30…`, `…?` and `…?r=1`.

### MINOR 2: T-29's row does not name the query-string control or its test

`docs/spec/06-security-privacy.md:83`. Add the control ("any spelling of the address other than the canonical one answers 404 `no-store`") and name the tests.

## Answers to the implementer's questions

- A picture key cannot be computed to useful effect: it needs the object name, which no non-admin browser receives, and it changes with each picture.
- A learner key appears only in the admin's browser; only `setLeaderboardBlock` accepts it, behind `access: "admin"`, resolved on the server with the admin's own session and refused again below `aal2`; strict 64-hex schema, 128-byte cap.
- Resolving against `admin_leaderboard()` limits the owner to the first 50 and the removed learners; a learner below 50 is shown publicly nowhere; a learner who drops out between render and press gets a safe `not_found`.
- The proxy regex is anchored at both ends, lower-case hex only; every near miss falls back to the session refresh (the safe direction), except the percent-encoding cost of MINOR 1.

## Checked, no finding

No user ID reaches any browser, the owner's included (the new `learners-page.test.tsx` test); `pictureKey` and `learnerKey` are `server-only` and not in the proxy or a client component; Storage still re-checks "listed"; the WebP, `nosniff`, `CORP` and 404 `no-store` rules are unchanged; the database functions are unchanged.

## What the reviewer ran

`git log`, `git show` of the commits, a full read of the named files and migrations, Node probes of WHATWG URL and Next.js 16.5.0 param decoding, and `pnpm vitest run` on 12 files (188 tests passed). Not run: verify, test:db, e2e, infra:verify; the host's cache normalization and the firewall rule.

## Implementer's response (fixed in `e8d4299b`)

- MINOR 1: the route passes the raw path and query (everything after the origin) and `pictureResponse` serves only when it equals `pictureAddress(key)`. Unit cases: a query, an empty query, a fragment, a percent escape, an escaped slash, a trailing slash. A route test with real `Request`s: `%30…`, `…?`, `…?r=1` answer 404 and read nothing. The journey checks a percent-escaped key on the production build.
- MINOR 2: T-29 names the control and the tests.
