APPROVE

# Code review 4: WP-15.1, leaderboard data

Scope: commit `28017f5a` (`git diff 249502d0..HEAD`), in `/Users/fahad/heap-fix/.claude/worktrees/wp151`. All three findings from review 3 are closed. One small MINOR remains and does not block approval.

## Earlier findings

- **MAJOR, the `\uXXXX` escapes had become raw invisible and bidi characters: closed.** `LC_ALL=C grep -cP '[^\x00-\x7F]'` on the migration prints `0`. Both regexes in `private.is_public_name` are written only as `\x`, `\u` and `\U` escapes. No raw bytes of U+200B-U+200F, U+202A-U+202E, U+2060-U+206F, U+00AD, U+FEFF or U+061C in the migrations, `src/domain/*.ts` or `20_leaderboard.test.sql`. The live database holds the escaped version.
- **MINOR, missing format ranges and the comment saying "the same names": closed.** All the listed ranges are present, plus U+FFF0-U+FFFB and U+E0000-U+E0FFF. Read-only probes of names made only of U+0605, U+06DD, U+070F, U+0890+U+0891, U+08E2, U+110BD, U+110CD, U+1343F, U+16FE4, U+1BCA3, U+FFF8, U+FFFB, U+E0001, U+E01EF, U+E0FFF, U+1D17A, U+2065, U+206F, U+20FF, U+3164, U+2800 and U+1680 all return `f`; U+0080, U+009F, U+007F, a tab, U+2028, U+2029, U+061C and U+2066 inside a name also return `f`. `Ann`, `e`+U+0301, `سَ`, U+1F600, `李`, `7`, `!`, U+0606, U+13440, U+E1000, `x`+U+2000 and U+2764+U+FE0F return `t`. The new comment's subset claim is true: no name the app accepts is refused by the database. The pgTAP case at `20_leaderboard.test.sql:301-309`, run by hand against the live function, returns sixteen `f`; `plan(100)` matches.
- **MINOR, plan section 2.4 has no panel row or message for a learner whose name cannot be shown: open, as agreed** (PR body, for the owner and WP-15.2).

## Remaining findings

- **MINOR** `docs/spec/06-security-privacy.md:80` (T-26): the row says a name with "nothing that draws" is checked by the database as well as the app, but the database checks only a subset: a lone U+0E31, U+093C U+093C, U+E000 and U+0378 return `t`, which the app refuses. Small risk (these usually draw a dotted circle or a box). Fix: reword T-26 to say the database removes default-ignorable characters and the common combining marks, a subset of the app's rule.
- Note: the working tree has modified screenshots from the running e2e job; the branch commits no PNG and no `AGENTS.md`.

Attribution: Fahad is author and committer; no Claude, Anthropic, Co-authored or "Generated with" in the diff.

## What I ran

`git log --format=fuller 249502d0..HEAD`, `git diff 249502d0..HEAD`, `git merge-base`; byte searches with `grep -P`; about 50 read-only `psql` probes of `private.is_public_name` and its live definition; a read of `src/domain/display-name.ts` and a search for the rule's wording; `pnpm exec vitest run --coverage.enabled=false src/domain/display-name.test.ts src/domain/leaderboard.test.ts` (65 tests passed); `pnpm typecheck` (no errors); `pnpm lint` (no errors, "check-messages: 351 keys match.").

## What I did not check

`supabase test db`, `pnpm verify`, `pnpm test:e2e`, `pnpm build`, `supabase db reset` (asked not to; the changed pgTAP expression was run by hand); the hosted database's version and regex behaviour.
