CHANGES REQUIRED

# Security review 3: WP-15.1, leaderboard data

Scope: `535d7140..249502d0` (a0e4ae69, e8cfe8a6, 249502d0), in `/Users/fahad/heap-fix/.claude/worktrees/wp151`.

All three findings from review 2 are partly or fully closed. One gap is left in the name rule: it still lets through some characters that draw nothing. That gap is a MAJOR finding, so this review cannot approve yet.

## Earlier findings

- **MAJOR 1 (name rule): partly closed.** The seven code points named, and lone marks in the listed ranges, are now refused. The rule no longer depends on the database's locale. The function body on the live stack matches HEAD (md5 `951948ea…`), and both pgTAP probe arrays give the expected results. The broader set of characters that draw nothing is not closed (new MAJOR below).
- **MINOR 2 (exposure marked as accepted): closed.** ADR-0036, ADR-0038 and 06 section 6 now say the owner accepted only the user ID; the picture path and the direct download wait for the owner's acceptance. ADR-0038 states that a cached copy on Supabase's own CDN is not verified.
- **MINOR 3 (no test for an unsafe-name learner's picture): closed.** `20_leaderboard.test.sql:432-435` tests it; `:417-422` lists the exact rows anonymous can read. The policy allows only `storage.object.get_authenticated`, so the extra operation-name tests are deny tests against an allowlist.
- **Code reviewer's points:** `leaderboard_standing()` returns `name_shown` for the caller's own row only, granted to `authenticated` only. The store parses it with zod and the unit tests cover a missing field. `isListed` requires `nameShown`. The "proposed in WP-15.1, awaiting the owner" markers are in ADR-0036, 00-charter, 02-architecture and 06-security-privacy.

## New findings

**MAJOR**: migration `:105`, T-26 / T-07. `private.is_public_name` returns `t` for U+1BCA0, U+1BCA3, U+FFF0, U+FFF8, U+E0080, U+E01F0, U+E0FFF and `E'\U0001BCA0\U0001BCA0'`. All are Unicode Default_Ignorable_Code_Point, drawn with no glyph and no width. The app's `parseDisplayName` refuses all of them. Fix: take the stripped set from `Default_Ignorable_Code_Point`: widen the tag ranges to `\U000e0000-\U000e0fff`, add `￰-￸` and `\U0001bca0-\U0001bca3`, and add probes.

**MINOR**: migration `:102,105`, T-07. Commit a0e4ae69 replaced the `\u` escapes with the literal characters, including U+202A-U+202E, U+2066-U+2069, U+200E/U+200F, U+2028/U+2029 and U+FEFF: the Trojan Source pattern. Fix: `\uXXXX` escapes for every character outside printable ASCII.

**MINOR**: migration `:91`, T-26. The comment says "The app refuses the same names". The database accepts private-use and unassigned characters (U+E000, U+0378), lone marks outside the listed ranges (U+094D, U+0E49, U+3099, U+08F0) and U+1D159, which the app refuses (except U+1D159). Most draw a box or a dotted circle, so they are visible. Fix: say the database refuses a subset of what the app refuses.

**MINOR (for WP-15.2)**: T-26. Both rules accept `'e' || repeat(U+0489, 39)` ("Zalgo" text), which spills over neighbouring rows. WP-15.2 should clip a name to its row (overflow hidden, a line height limit), or the database could cap marks per base character.

## What I ran

`git diff 535d7140..HEAD`; Python decoding of lines 102 and 105; read-only `psql` (PG 17.12): locale, the function body's md5 against HEAD, both probe arrays, about 45 extra code-point probes, and a check that no profile currently on the leaderboard has a name the rule refuses (none); a Node comparison of the app rule; `pnpm exec vitest run --coverage.enabled=false` on 3 files, 80 tests passed.

## What I could not check

`supabase test db`, `pnpm verify` and e2e (the stack was in use); how each browser and font renders the gap code points (the claim rests on the Unicode property, not a screenshot); whether Supabase's CDN caches a direct authenticated download after a removal; the deployed storage-api's operation names (no effect, since the policy allows one operation).
