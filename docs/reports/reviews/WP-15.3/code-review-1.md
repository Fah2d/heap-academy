# WP-15.3 code review 1

Reviewer: `code-reviewer`, on `origin/wp/15.2-leaderboard-page..44b2aac4`. Saved as returned, shortened to the findings; my response is at the end.

**CHANGES REQUIRED.** No BLOCKER, one MAJOR. The database layer is sound: `buy_cosmetic` locks the learner's XP total and charges the catalog's price, and the two-session e2e would fail if the `for update` were removed. The brief's rule is tested.

## Findings

**MAJOR** `src/ui/frame.css:45`: under forced colours every avatar without a frame, and every unknown frame ID, gets a ring. The base rule gives every `.avatar-frame::before` `border: var(--frame-ring) solid transparent`, and forced colours do not keep `transparent`. Rendered in Chromium with `emulateMedia({ forcedColors })`: `none bare=rgba(0, 0, 0, 0) unknown=rgba(0, 0, 0, 0) sky=rgb(90, 167, 224)`; `active bare=rgb(0, 0, 0) unknown=rgb(0, 0, 0) sky=rgb(0, 0, 0)`. The tests pass anyway: `/dev/frames` draws no bare box, and the unknown-ID unit test only reads the CSS text. Fix: no border style in the base rule, `solid` in each frame's rule; a bare and an unknown box on `/dev/frames`, checked under forced colours.

**MINOR** `src/ui/primitives/avatar.tsx:35`: `frame` is `string | null`, plan 3.3 says `FrameId`; the database string is parsed only as `z.string().nullable()` in `src/content/leaderboard.ts`, `src/features/admin/server/leaderboard.ts` and `src/infrastructure/db/profile-store.ts`. Fix: `parseFrameId` at those schemas.

**MINOR** `src/messages/*.json`: `profile.frames.listLabel` is never read.

**MINOR** `src/infrastructure/db/frame-store.ts:50`: the shop offers only active rows, yet an owned frame stays wearable after it is retired; a learner wearing a retired frame gets no card and no Take off. Latent.

**MINOR** `docs/spec/06-security-privacy.md:84` (T-30): "Buys and wears are counted" holds only through the server action; a direct `rpc` call is not counted.

**MINOR** `src/ui/frame.css:84-96`: the split rings flip on Arabic pages (logical sides); nobody decided or recorded it.

**MINOR** `20261209100000_frames.sql:132`: `buy_cosmetic` wears what it sells without checking `kind = 'frame'`; a second kind would be worn as a frame.

**MINOR** process: the description is not written yet; screenshots of other packages modified by the running e2e must stay out of the branch.

## Checked and sound

Section 3.1 complete (tables, grants, row level security, no direct writes, four callers, 74 tests); 13 and J-10 name the new tables; 01's function list extended; the action wrapper with a strict schema refusing `price` or `userId`; no user ID reaches a browser; no-break spaces before XP; the legal sentences; ADR-0039 and its index entry; no change under `src/runtime`, `src/grader` or `src/features/workspace`; no attribution in any commit. `pnpm verify` passed but for the coverage step, which another vitest process held locked; `pnpm test:db` failed only `14_action_counters` on live counter rows from the e2e run going on at the time. `pnpm test:e2e` not run (the stack was in use).

## Response

- MAJOR: fixed. The base rule has no border style; each frame's rule sets its own. `/dev/frames` gains a row with a bare box and one with an unknown ID, and `e2e/frames-gallery.spec.ts` checks under forced colours that those two draw no border (`none`) and every frame draws one in a single system colour.
- `FrameId`: the three schemas parse the database's string with `parseFrameId`, so an ID the code does not know reaches no component; the `Avatar` prop stays a string, because `src/ui` may not import `src/domain` (lint), and the CSS draws only the IDs it names.
- `listLabel`: removed from both catalogs.
- Retired frames: the shop also shows a frame the learner owns that is no longer sold, as owned or wearing, at the price they paid (`shopModel`, tested).
- T-30: both functions now count each change themselves (security review 1, MINOR 1), so the wording holds.
- Split rings: kept on logical sides, so they mirror with the page as the layout does; recorded in DESIGN.md 4.5 and as a decision for the owner. A physical-sides exception would need a lint suppression, which `CLAUDE.md` rule 2 forbids.
- `kind`: `buy_cosmetic` wears what it bought only when its kind is `frame`.
- Process: the description is committed on the branch; no other package's capture is committed (one that slipped into `44b2aac4`, `WP-7.5/home-editor-no-editor-768.png`, is restored).
