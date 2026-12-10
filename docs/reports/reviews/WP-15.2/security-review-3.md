# Security review 3: WP-15.2, leaderboard page

Reviewer: `security-reviewer`, fresh context. Scope: `e8d4299b..580894a2`. The reviewer works read-only, so the implementer saved this report as the reviewer returned it.

Verdict: **APPROVE**, with two MINORs, both about how many cache keys an attacker can make (T-29).

## Round-two findings

- **MINOR 1 (percent-encoded keys): closed for what it named.** With `skipProxyUrlNormalize: true` (`next.config.ts:55`) the proxy gets Next.js's `initURL`. Probed with `NextRequest`: `%30…`, `?r=1`, `?&`, `#x`, `%00`, `;x`, a trailing slash or backslash, upper-case hex and `%5Bname%5D` are answered 404 by the proxy; `/API/…`, `/en/…` and `%2F` in the prefix never reach the picture branch and are not served; a double slash or a backslash gets a 308 before the proxy. The empty query is documented. Open for dot segments (MINOR 1 below).
- **MINOR 2 (T-29's text): closed**, though the new text claims a bit too much (MINOR 2 below).

## New findings

### MINOR 1: dot segments are a second family of spellings that are served

`src/proxy.ts:63-72`, `:167-170`; `src/app/api/leaderboard/picture/[name]/route.ts:9` (T-29, T-25). `/api/leaderboard/picture/<anything>/../<key>` (or `%2e%2e`, `.%2E`, `./`), sent by a client that does not tidy paths, is tidied by URL parsing before the proxy, so the proxy and the route both see the canonical address. If the host's cache keys the raw path, each new `<anything>` reaches Storage. The app never sees the raw request line, so it cannot fix this. Fix: say so in the comments and T-29; under "Needs the owner", a host rule refusing `/.` and `%2e` under the prefix, or proof that the host tidies them (a `curl --path-as-is` probe against the preview); add the probe to `pnpm infra:verify` when it covers T-29.

### MINOR 2: T-29 says "Only the canonical address is served"

`docs/spec/06-security-privacy.md:83`, and the description. Name both tidied forms (`…?` and dot segments) and point to the host check, not verified.

## Checked, no finding

The proxy's 404 (status, `no-store`, `nosniff`, policy, reporting endpoints, request ID; no `x-middleware-next`, no cookie, no auth call); the canonical address passed on with no session work and no cookie, before next-intl; the regex anchored and built from a constant with no metacharacters; the matcher; HEAD and OPTIONS; logs (`:param`); `learners-page.tsx` (paths kept in a server-side set, the page still guarded, a failed public read shows no pictures); `membership-panel.tsx` (`signInHref` built on the server); `contact-link.tsx` (a constant `mailto:`); `reload-button.tsx`; T-26 and T-28 unchanged.

## What the reviewer ran

`git log`, `git diff e8d4299b..HEAD`, reads of Next.js 16.5.0's `next-server.js`, `resolve-routes.js`, `filesystem.js`, `parse-url.js` and `parse-relative-url.js`, Node probes of 20 spellings, and `pnpm vitest run` on 7 files (95 tests passed). Not run: verify, test:db, e2e, infra:verify; nothing on the host.

## Implementer's response

Both MINORs addressed in the comments of `src/proxy.ts`, T-29 (both tidied spellings named, the host rule proposed, not verified) and the description (Needs the owner 6, with the probe).
