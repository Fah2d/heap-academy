# WP-10.1 security review 1

- Reviewer: `security-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `origin/docs/redesign-plan..b17a26d^` (reviewed at commit `3d2b240` plus the working tree of that time)
- Verdict: **CHANGES REQUIRED**. No BLOCKER. Three MAJORs, three MINORs.

## Findings and what was done

| # | Severity | Finding | Outcome |
|---|---|---|---|
| 1 | MAJOR | The T-21 canary (`e2e/canary-journey.spec.ts`) did not walk any `/ar` page. Guests can now reach `/ar/learn/...`, `/ar/courses/...`, `/ar/sign-in`. | Fixed in `b17a26d`. `pages()` lists every learner page in both languages. The hidden course and lessons must answer 404 as a document and as a router payload in both languages, and the shown ones 200 with the course title. Each address is fetched after the `NEXT_LOCALE` cookie is cleared, so it answers in its own language. |
| 2 | MAJOR | The `NEXT_LOCALE` cookie (one year, set on any `/ar` visit) is not in the privacy policy or the data inventory (`docs/spec/06-security-privacy.md` section 7.1). | Open for the owner: the privacy text is his statement (section 8). Listed under "Needs the owner" in the description, with a proposed line. |
| 3 | MAJOR | Files in `public/` (the Google sign-in button image) were rewritten into the locale segment and answered 404. | Fixed in `b17a26d`. `isLocalizedPath` skips `/third-party/` and any path whose last segment has a dot; the proxy still runs and sets the page policy. Unit tests in `routing.test.ts` and `proxy.test.ts`, and an e2e check that the image answers 200 as `image/svg+xml`. |
| 4 | MINOR | On a path next-intl cannot decode, its bare `next()` would hand the page the client's own headers. | Fixed in `b17a26d`. The proxy keeps next-intl's response only when it carries `x-middleware-override-headers`; otherwise it passes its own request headers on. Test: `/%E0%A4%A` forwards the proxy's policy and request ID, and no client auth-unavailable or locale header. |
| 5 | MINOR | next-intl's hreflang `Link` header reflects `X-Forwarded-Host` and `X-Forwarded-Proto`. | Fixed in `b17a26d`: `alternateLinks: false`. Page metadata already names the other language from the site's origin (`alternates()` in the catalog feature). Test: no `Link` header with a forged forwarded host. |
| 6 | MINOR | Missing proxy tests: a spoofed locale on a localized path; refreshed session cookies reaching the page through the rewrite. | Fixed in `b17a26d`. `proxy.test.ts` checks that `/courses` with `x-next-intl-locale: ar` forwards `en` and `/ar/courses` with `en` forwards `ar`. `src/proxy-refresh.test.ts` stubs the refresh and checks the refreshed cookie is in the page's `cookie` header, in `set-cookie`, and with `cache-control: private, no-store`, in both locales. A first version drove a real Supabase refresh failure; it left four unhandled rejections from Next.js's async storage in the test runtime, so the refresh is stubbed instead and the refresh itself stays tested in `session-refresh.test.ts`. |

## The reviewer's answers to the questions asked

- Spoofing `x-next-intl-locale` or the auth-unavailable header: not possible on any reachable path. Outside the locale segment the proxy deletes both; inside it next-intl sets the locale over the cleaned headers. The redirect branch forwards no request headers.
- Locale redirects keep every security header: the policy, `reporting-endpoints`, `x-request-id`, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (checked with curl on 307s).
- Return paths: still closed. `/ar/\evil.com` is refused; `/ar//evil.com` stays on the site; `/en/sign-in` and `/ar/sign-in` fall back to `/courses`; next-intl's redirects do not reflect `Host` or `X-Forwarded-Host` in `Location`.
- `skipProxyUrlNormalize: true`: weakens nothing found. The proxy sees the same pathname as before; `/_next/data/...` and `/%61dmin` end in 404.
- Session refresh: no network call without a session cookie; none for a request that only needs a locale redirect; fail-open holds through the rewrite.
- Public catalogs: no admin keys, solutions, secrets, or provider names. The DELETE confirmation is checked on the server with `z.literal`, so a translation cannot change it.
- Dependencies: `next-intl@4.16.2` and its `@eloqnt/*` packages share the npm maintainer and carry SLSA provenance. `allowBuilds: false` stops the install scripts of `@swc/core` and `@parcel/watcher`.

## Not checked by the reviewer

A production build, `pnpm test:e2e` (the canary and `csp.spec.ts`), `pnpm infra:verify`, Vercel's handling of `X-Forwarded-Host` and of caching proxy redirects that vary by cookie and `Accept-Language`, and the two-language sign-in email (out of this package's scope).
