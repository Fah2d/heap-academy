# WP-15.3 design review 1

Reviewer: `design-reviewer`, on the branch up to `44b2aac4` and the captures in `docs/reports/screens/WP-15.3/`. Saved as returned, shortened to the findings; my response is at the end.

**CHANGES REQUIRED.** The frames are well built: their colours stay inside `src/ui/frame.css`; every avatar keeps the ring's room, so rows line up; forced colours draw rings as `CanvasText`; nothing glows, moves or casts a shadow; every card state names itself in words; every control is 44 px or larger.

## MAJOR

1. **The English framed-leaderboard captures show an order the spec forbids** (`leaderboard-framed-en-*`): place 1 Omar Farouk with 20 XP above the viewer with 30, and a second "Hana Saleh" at place 3. The Arabic set is right. Retake with a fresh cache. (Within the cache's minute any viewer's fresh row can sit among stale rows: WP-15.2's design, not made worse here; worth telling the owner.)
2. **The pending state is not designed** (`shop-pending-1280.png`, `frame-shop.tsx` `control()`): the pending button looks like the seven locked ones; nothing shows which frame is being changed. Give it pending words, as "Removing" and "Signing out" do.
3. **Captures missing:** the join dialog and the owner's table with a frame; the Arabic buy dialog and four numbers; the numbers panel when purchases cannot be read.

## MINOR

4. Up to eight buttons named "Buy" or "Wear" with nothing saying which frame: point each at the frame's name with `aria-describedby`.
5. `profile.frames.listLabel` is never read.
6. Strings not in plan section 7 (`loadFailed`, `rateLimited`, `signedOut`, `cancel`, `errorLabel`, `successLabel`) belong in the description's table; consider Try again for `loadFailed`.
7. `44b2aac4` replaced `WP-7.5/home-editor-no-editor-768.png`, another package's evidence: restore it; keep other packages' retaken captures out of commits.
8. The split rings mirror on Arabic pages: the owner's call; keep and record it, or draw the same both ways.

Checklist: direction, structure, phones and words pass; states fail on 2 and 3; accessibility contrast passes; axe not checkable without the pull request.

## Response

1. Fixed: the journey waits, on the learner's own page, until the list holds each seeded learner and the learner once (the cached list read again after the earlier runs' learners were deleted, as J-10 waits for its learner), then captures. Retaken and looked at. The cache's minute of stale neighbours is listed for the owner.
2. Fixed: the button being pressed says "Saving" (`profile.frames.saving`) while the others wait; `shop-pending-1280` retaken.
3. Fixed: `join-dialog-framed` and `admin-leaderboard-framed` from the galleries; `buy-dialog-ar` and `profile-four-numbers-ar` from the real page; `profile-numbers-unreadable` from the gallery.
4. Fixed: each button is described by its card's frame name.
5. Removed.
6. Listed in the description's Messages table, under Needs the owner (O-3). `loadFailed` keeps "Reload the page": the profile has no Try again control of its own, and the leaderboard's is that feature's.
7. Restored; no other package's capture is committed.
8. Kept on logical sides and recorded in DESIGN.md 4.5; a decision for the owner.
