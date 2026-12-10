# WP-15.3 code review 2

Reviewer: `code-reviewer`, on `44b2aac4..7daff7b9`. Saved as returned, shortened; my response is at the end.

**CHANGES REQUIRED.** All eight round 1 findings closed: the forced-colours probe now shows border style `none` for a bare box and an unknown ID and `solid` for `ring-sky`, and the gallery spec checks it; `parseFrameId` at the three schemas; `listLabel` removed; retired owned frames kept; T-30's wording true (both functions call `private.count_frame_change()`; the public counter is gone everywhere); the mirrored halves recorded; `kind` checked; only `WP-15.3` captures differ from the base. The database changes asked about are correct (counts kept for refusals and undone with failures; P0002 after the insert undoes the purchase; the Read Committed guard sound; `double-silver` still draws).

## New findings

**MAJOR** `e2e/frames-journey.spec.ts:98-116`, `:279`, `:308`: `freshNeighbours` reloads the leaderboard every 5 seconds for up to 90 seconds until the cached list has been read again: waiting out the cache, which plan section 6 forbids. The file's header still says nothing waits for the cache's minute; `ahead.includes("40")` is loose. No assertion after it needs fresh neighbours. Fix: take the framed list's captures from `/dev/leaderboard?list=framed`; in the journey assert and capture the learner's own row; drop the poll.

**MINOR** `20261209100000_frames.sql:110` with the two-session e2e: `buy_cosmetic` counts before it takes the `xp_totals` lock, and the counter's upsert already makes a second buy in the same hour wait, so the two-session and four-at-once tests would pass with `for update` removed. Fix: count after the lock, or document that the counter serializes within an hour.

**MINOR, process**: the description is not on the branch yet, though round 1's response said it was.

## Response

- MAJOR: fixed. `freshNeighbours` is gone; the journey captures the learner's own row (`leaderboard-own-row-framed-{en,ar}`), and the framed list is captured from the gallery (`leaderboard-framed-rows`); the header's sentence holds again. The earlier `leaderboard-framed-{en,ar}` captures are removed.
- Lock order: fixed. `buy_cosmetic` takes the `xp_totals` row `for update` before counting, and the two-session test now also checks that the waiting session holds a tuple lock on `private.xp_totals` and on nothing else, so it would fail if the purchase waited on the counter instead.
- Process: my round 1 response was wrong to say the description was committed; it is committed with this round's fixes.
