# WP-15.3 design review 2

Reviewer: `design-reviewer`, on the branch up to `7daff7b9`. Saved as returned, shortened; my response is at the end.

**APPROVE.** All three MAJOR findings and all five MINOR findings of round 1 are resolved; nothing new at BLOCKER or MAJOR. One condition: the Delivery Gate in the description is to be checked against these captures by whoever reviews it.

- Leaderboard order: `leaderboard-framed-en-*` now shows 40, 30, 10 XP with one Hana Saleh at place 2, framed, with "You", matching the Arabic set and the panel's sentence.
- Pending: the pressed button reads "Saving" (`profile.frames.saving`, "جاري الحفظ", matching "جاري الحذف"); the others wait faint.
- Captures: `join-dialog-framed-*` (the dialog's frame matches the panel); `admin-leaderboard-framed-1280` (two framed rows, one bare, aligned); `buy-dialog-ar-*` (right order, buttons stack on a phone); `profile-four-numbers-ar-*` ("نقاط XP المتاحة للشراء" fits on one line at 375 px); `profile-numbers-unreadable-*` (three numbers, no gap).
- Buttons described by their frame's name; `listLabel` gone; the new strings listed for the owner; the WP-7.5 capture restored; the mirrored split rings recorded in DESIGN.md 4.5 as the owner's decision.
- Forced colours: the "No frame" and unknown rows draw no ring and keep the ring's room; the eight frames draw in `CanvasText`, each in its shape.

## MINOR

1. Other packages' captures re-taken by the running e2e stay out of every commit.
2. `join-dialog-framed-*` shows "Sign in" in the header while the panel shows a signed-in learner: the development gallery's, not the product's. Mention it.

## Response

1. Only `docs/reports/screens/WP-15.3/` and the restored WP-7.5 file are committed; checked with `git status` before each commit.
2. Noted under Screens in the description.
