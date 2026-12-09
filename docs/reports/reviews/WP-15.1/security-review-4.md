**APPROVE**

# Security review 4: WP-15.1, leaderboard data

Scope: commit `28017f5a` (`git diff 249502d0..HEAD`), checked against review 3 and the code reviewer's round 3, in `/Users/fahad/heap-fix/.claude/worktrees/wp151`.

All four findings from review 3 and the code reviewer's round-3 request are closed. No BLOCKER and no MAJOR remain. One new MINOR is left, and it can go to WP-15.2 with the stacked-marks point.

## Earlier findings

- **MAJOR, default-ignorable code points let through (T-26, T-07): closed.** Probing the live function, every endpoint of the new ranges returns `f`: U+1BCA0, U+1BCA3, U+FFF0, U+FFF8, U+FFFB, U+E0080, U+E01EF and U+E0FFF. So do U+180F, U+2064, U+206F, U+1D173 and U+1D17A, and a mixed string of all the earlier ignorables. A Node scan of every code point (Unicode 18.0): every Default_Ignorable, Cf and Zs code point is either removed by the second pattern or refused by the first. Result: "DI/Cf/Zs not covered: none".
- **MINOR, literal invisible and bidi characters in the source: closed.** A non-ASCII grep of the migration exits 1. The live `prosrc` matches the file's function body exactly. Every `\x` in the pattern is followed by a backslash or `-`, so none swallows the next character; U+001F, U+007F, U+0085 and U+009F are all refused.
- **MINOR, the comment claimed the app refuses "the same names": closed.** Lines 85-99 now say the database refuses a subset. Checked in Node: no code point the SQL removes counts as visible to `parseDisplayName` unless it is in the app's own `BLANK` list ("stripped but app-visible: none"). The refused set is the same as the app's `UNSAFE`, so any name the database refuses, the app refuses too.
- **MINOR (WP-15.2), stacked combining marks: deferred to WP-15.2 as agreed.**
- **Code reviewer round 3 (U+0600-0605, U+06DD, U+070F, U+0890-0891, U+08E2, U+110BD, U+110CD, U+13430-1343F, U+16FE4): closed.** Each returns `f` live, including the ends of each range.
- **Earlier note on `[[:space:]]` depending on the locale: closed.** No character classes remain. The local database encoding is UTF8, which the `\U` escapes need.

## New finding

**MINOR**: `supabase/migrations/20261209090000_leaderboard.sql:108` and `src/domain/display-name.ts:10`, T-26. U+1D159 (MUSICAL SYMBOL NULL NOTEHEAD) is a symbol meant to draw nothing; some fonts show it blank. `private.is_public_name(E'\U0001D159')` returns `t`, and the app accepts it too (`VISIBLE` includes `\p{S}`). The gap is in both rules. Fix: add U+1D159 to the app's `BLANK` list and the SQL removal set, with a test case each; WP-15.2 is fine.

Not a finding: the database still accepts some lone characters the app refuses (marks outside the listed ranges, private-use and unassigned characters). These show as a dotted circle or tofu, so something is drawn.

## Other checks

- `20_leaderboard.test.sql` declares `plan(100)` and has 100 assertions; both probe arrays have 16 entries.
- `private.is_public_name` keeps `set search_path = ''`, is immutable and not `security definer`; neither anon nor authenticated can execute it.
- Commit 28017f5a: author and committer are Fahad, no attribution.

## What I ran

`git diff 249502d0..HEAD`; a read of `display-name.ts` and the pgTAP block; a non-ASCII and control-byte grep of the migration; read-only `psql`: the live `prosrc`, config and grants, encoding, 47 probes (Postgres 17.12); a Node scan of the code-point space; a grep for any remaining "same rule" claim (none).

## What I could not check

`supabase test db`, `pnpm verify`, e2e (asked not to); the hosted database's encoding and version; which fonts render U+1D159 blank; the earlier Storage and policy findings (closed in review 3, untouched here).
