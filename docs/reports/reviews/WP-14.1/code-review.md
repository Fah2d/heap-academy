# WP-14.1 code review

Reviewer: `code-reviewer`. First pass on `06db90e0..7191496b`: CHANGES REQUIRED, no BLOCKER. Second pass on `7191496b..66f8d0d0`: no BLOCKER or MAJOR left in the code. Outcomes after each finding.

## MAJOR

1. **Sitemap Arabic alternates for the legal pages** (`sitemap.ts`, `privacy/page.tsx`, `terms/page.tsx`): the sitemap named `/ar/privacy` and `/ar/terms` as alternates while those pages keep an English canonical (ADR-0035). Contradictory signal; ADR-0035 ranks above the plan.
   - Outcome: fixed in `c45ca5cd`; the legal entries name no alternates, FR-SEO-01 says why, unit and e2e tests check it (decision 8).
2. **The owner's plan 1.1 was edited** (`7191496b`) while the description called the plan "added unchanged" and did not list the edit.
   - Outcome: the description lists the plan edit as a proposal and says "unchanged" only of `b7a66b68`.
3. **Done-when evidence missing** from the draft description (file addresses, header diff, build with `check-static`, e2e).
   - Outcome: pasted in the description's Evidence section.

## MINOR

- New px tokens are usable by any component. Outcome: `src/ui/share-tokens.test.ts` (`66f8d0d0`, widened to stylesheets after the second pass) holds them to `share-image-gallery.tsx`.
- The announced course in `sitemap.test.ts` had no lesson. Outcome: fixed in `c45ca5cd`.
- Page alternates have `x-default`, sitemap alternates do not. Outcome: kept; the plan names `en` and `ar`. The reviewer accepted it.
- `src/proxy.test.ts:21` comment said all five files are in `src/app`. Outcome: fixed in `66f8d0d0`.
- `PUBLIC` constant before the imports in the capture script. Outcome: fixed in `66f8d0d0`.
- A `public/` file has no content hash in its address. Outcome: the re-run steps say to re-scrape cards.

## Decisions judged

- Images in `public/`: sound, given the measured `/sign-in` head.
- `proxy.ts` comment-only: correct; tests cover all five addresses with and without the cookie and under `/ar`.
- Headings passed over in descriptions: justified; over all 38 English and Arabic instruction texts in `content/`, every lesson got its own description, none the fallback; the longest is 154 characters.
- The reads-only allowlist: narrow, two files and the shell only.

## Also seen

- `src/features/admin/components/lesson-editor.test.tsx` failed twice in one full `pnpm test`, passed alone (75/75) and in a second full run (3958/3958). Not touched by this branch; reported to the owner.
- `next dev` writes an untracked `AGENTS.md`; it stays out of commits.

Ran: `pnpm verify`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm attribution`, vitest on the changed files. Not run: build, e2e, servers.
