# WP-14.1 security review

Reviewer: `security-reviewer`, on `06db90e0..53f2e8ef`. Verdict: APPROVE. No BLOCKER, no MAJOR. Outcomes after each finding.

## MINOR

1. **Refreshed session cookies can land on cacheable image responses** (`src/proxy.ts` refresh path, T-15). A signed-in browser fetches the five file addresses with its cookies; when the token needs a refresh the proxy sets new cookies and `private, no-store` on that response, while the built routes' meta files give `public, max-age=0, must-revalidate`. How the two `cache-control` values merge was not verified without a server. The same pattern already existed for `/third-party/*.svg`, `robots.txt` and `sitemap.xml`. Fix in a later package: skip `refreshSession` for paths whose last segment has a dot.
   - Outcome: listed for the owner (description, Needs the owner 9). A proxy behaviour change is outside this package's narrowest change.
2. **The SVG test checks element names only, not attributes** (`src/app/share-images.test.ts:35`). A later `onload` or `href` would pass. The page policy would block an inline handler anyway.
   - Outcome: fixed in `84034ef0`; the test holds the exact attribute list.
3. **Draft lessons are kept out of the sitemap by row level security alone** (`sitemap.ts` reading `published.ts:209`). Policy tests cover it (`02_content_policies.test.sql:81`, `18_announced_courses.test.sql:81`). Optional fix: filter embedded lessons by status in `readPublishedCourses`.
   - Outcome: listed for the owner (Needs the owner 10).
4. **The committed loop script turns off permissions and the sandbox** (`docs/runbooks/agent-loops-14.sh:50`), the owner's file, for awareness only.
   - Outcome: no change; the owner's own file, committed unchanged as the plan asks.

Note: `metadata.ts:55` used `replace("%s", title)`, which reads `$&` in an owner's title as a pattern. Outcome: fixed in `84034ef0` with a replacer function.

## Checks that held

- `src/proxy.ts` changes only a comment; `security-headers.ts`, `next.config.ts`, `package.json`, `pnpm-lock.yaml` and `.github` unchanged.
- The five addresses skip locale work (dot in the last segment), keep the page policy, `nosniff` and HSTS; nothing new under `/ar` (no catch-all in `src/app/[locale]`).
- The SVG holds no script, link, `foreignObject` or handler. Each PNG holds only IHDR, IDAT and IEND. The ICO wraps one PNG.
- `/dev/share` is `.dev.tsx`, absent from the production build's route manifest and bundles.
- The capture script is called by nothing in the build or CI and writes only to `public/` and `src/app/`.
- The sitemap reads only `publishedCourses` from `src/content`; announced courses give no lessons. Descriptions are text nodes only, escaped by React. Logs gain only the `share` route segment.

Ran: vitest on 10 files (289 tests passed), `pnpm typecheck`, `pnpm lint`. Not run: servers, Playwright, `pnpm test:db`.
