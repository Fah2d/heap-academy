# ADR-0036: A public leaderboard that learners join

- Status: Accepted (owner, 2026-12-09, `docs/spec/15-leaderboard-and-frames-plan.md` sections 0 and the owner decisions above it). Recorded in WP-15.1. Three points below are the implementer's and are marked "proposed in WP-15.1, awaiting the owner": leaving without an hourly limit, unsafe names kept off the list, and the picture paths in the accepted exposure.
- Decision due: WP-15.1
- Date proposed: 2026-12-09
- Decider: the owner
- Relates to: FR-PRG-04, T-08, T-10, T-14, T-25, T-26, T-27; answers ADR-0007's "Revisit when"; replaces the leaderboard row of `00-charter.md` section 4; ADR-0037, ADR-0038

## Context

The charter left leaderboards out of the first release, and ADR-0007 named leaderboards as the moment to revisit the trust model, because completions are reported by the learner's browser and can be forged. The owner's brief of 2026-12-09 asks for a leaderboard of the XP each learner has earned. The audience is young, so a name and a picture shown to everyone need the learner's own consent and a way for the owner to take them down. The site runs on free tiers (ADR-0029), so an open read must be cheap and bounded.

## Decision

- A learner appears on the leaderboard only after joining it, in one step on their own row (`profiles.on_leaderboard`), having been shown the name and picture everyone will see. Leaving is the same step back.
- **Listed** means: joined, not removed by the owner (`profiles.leaderboard_blocked`), and XP above 0; and a name that is safe to show (below) (proposed in WP-15.1, awaiting the owner). It is written once, in `private.listed_learners`; the ranking (`private.leaderboard_ranking`), the public list, the caller's standing, the owner's list and the picture policy all read it.
- The order: XP earned, most first; on the same XP, whoever reached it first by the database's clock (never the client's `completed_at`); then the user ID. Places are 1, 2, 3 with none shared.
- `public.leaderboard()` gives the first 50 listed learners to anyone, signed in or not. The server caches it for 60 seconds under the `leaderboard` tag. A signed-in learner's own row comes from their fresh standing (`public.leaderboard_standing()`), so they see their own changes at once; everyone else within a minute.
- The owner removes a learner and allows them again with `public.set_leaderboard_block()`, admin only at `aal2`, checked inside the function. A change expires the cached list at once. A removed learner's name and picture are public nowhere.
- Forged completions stay accepted (ADR-0007). The most a forger reaches is the XP of every published lesson, which an honest learner who finishes also reaches. There is no server-side grading.
- Joins are counted, ten an hour per learner, in the database (`public.count_leaderboard_change()`). Leaving is never limited per hour, as signing out is not: taking one's own name and picture off the list must always work (proposed in WP-15.1, awaiting the owner); plan section 1.3 counts both. Both are counted per address and minute, like every action.
- A name that is not safe to show (a control character, a character that reorders text, or nothing that draws) keeps the learner off the list. The app refuses such a name on every change; the list checks again, because a write through the Data API skips the app. It is not a check on the column, so a name from the sign-in provider never blocks a sign-up. The caller's standing says whether their name can be shown, so the page can tell them why they are not listed (proposed in WP-15.1, awaiting the owner).
- No page sends a user ID to a browser. A direct call to `public.leaderboard()` with the public key returns the user IDs and picture paths of the first 50 listed learners. The owner accepted the user IDs (plan section 4); the picture paths wait for the owner's acceptance (`06-security-privacy.md` section 6).

## Consequences

- Gain: the leaderboard the owner asked for, with consent and one control to take a learner down.
- Gain: one definition of "listed", so the list, the standing and the picture policy cannot disagree.
- Cost: completions can be forged to climb; now other people see the result. The owner's removal is the answer, by hand.
- Cost: names and pictures of a young audience are public for those who join. The legal text changes (WP-15.2) and needs the owner's approval.
- Cost: the list can be a minute stale for everyone but the viewer.

## Alternatives considered

- **Everyone listed by default, with a way out.** Lost: it publishes a child's name without a step they took.
- **Rank on the fly with no stored total.** Lost: every view would sum every learner's completions; see ADR-0037.
- **Verify completions on the server before ranking.** Lost: it needs server-side execution, which ADR-0003 excludes.

## Evidence

The database tests in `supabase/tests/database/20_leaderboard.test.sql` and the local Storage check in the WP-15.1 description.

## Revisit when

A forged climb is seen on the leaderboard more than once a month, the leaderboard grows past what one owner can watch by hand, or a prize or certificate is attached to a place.
