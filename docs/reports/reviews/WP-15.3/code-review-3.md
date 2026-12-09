# WP-15.3 code review 3

Reviewer: `code-reviewer`, on `7daff7b9..c40ff849`. Saved as returned, shortened; my response is at the end.

**CHANGES REQUIRED.** Both round 2 code fixes are right: `freshNeighbours` and its poll are gone and the journey captures the learner's own row; `buy_cosmetic` takes the `xp_totals` lock before the counter, and the new assertion (the waiting session's only tuple lock is on `private.xp_totals`) fails if that lock is removed. No deadlock: a buy locks XP earned, then the counter, then the profile; a wear the counter, then the profile; a completion only XP earned.

## New findings

**MAJOR** `e2e/frames-journey.spec.ts:258`: `expect(await ownRow(page).innerText()).toBe(rowBefore)` depends on the cache. `viewerList` puts the viewer into the cached list and numbers the rows 1 to n, so the row's number is not the learner's real place: if the cache predates the seeded learner ahead, or holds earlier runs' learners, or refreshes between the two reads, the number differs though the purchase moved nothing. First run: `- Place 1 / + Place 2 … > 258 | expect(await ownRow(page).innerText()).toBe(rowBefore);` (1 failed, 3 passed). Fix: compare only what is fresh (name, frame, XP text); keep the place check on the database; on screen use the panel's `leaderboard.joined` line if it takes its place from the fresh standing. No wait.

**MINOR, not this package** `supabase/tests/database/14_action_counters.test.sql` (15, 20) asserts `private.action_counters` holds no row at all, so any app traffic in the same minute fails it; it failed in my run with rows from the e2e minutes earlier. Say so; tell the owner.

**Note for the owner (WP-15.1's design):** within the cache's minute a learner can see the wrong number on their own row, for example "Place 1" when they are 2nd, from `viewerList`'s renumbering.

## Response

- MAJOR: fixed. The journey checks the panel's sentence, `leaderboard.joined`, whose place comes from the learner's own fresh standing (`panelFor` reads `standing.place`), against the database's place, before and after the purchase, and the row's XP text; the row's number is no longer compared. Two runs in a row afterwards: `4 passed (20.1s)`, `4 passed (19.1s)`.
- `14_action_counters`: stated under Needs the owner in the description.
- The wrong number on the viewer's own row within the cache's minute: added to Needs the owner, beside design review 1's stale neighbours.

No fourth round was run: the fix replaces one comparison with two the reviewer named, and it passed twice.
