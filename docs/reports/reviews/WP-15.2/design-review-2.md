# Design review 2: WP-15.2, leaderboard page

Reviewer: `design-reviewer`, fresh context, read-only, with the captures taken on `580894a2`. The implementer saved this report as the reviewer returned it, shortened where it lists the captures it opened.

Verdict: **CHANGES REQUIRED**. Two BLOCKERs, both Delivery Gate lines the captures contradict (the first is also a layout fault); no MAJOR; four MINOR.

## Round-1 findings

| Round 1 | Status |
|---|---|
| MAJOR 1: initials in the owner's table | Closed: all 50 rows draw the picture (`admin-leaderboard-live-1280.png`). |
| MAJOR 2: Arabic states and 768 | Closed, with the four English-only states stated under Deviations, which the reviewer accepts. |
| MAJOR 3: the phone header | Partly closed: guest and English signed-in at 375 have the two rows; Arabic signed-in at 375 and both signed-in at 320 still wrap the account group onto a row of its own. Now BLOCKER 1. |
| MINOR 1: gallery left state | Partly closed: the panel moves on, the list still shows the viewer. MINOR 3. |
| MINOR 2: sign-in dead end | Closed. |
| MINOR 3: two failures differ | Partly closed: the standing failure is a notice inside the panel, a box in a box. MINOR 1. |
| MINOR 4: copy | Closed. |
| MINOR 5: Leave offset | Closed. |
| MINOR 6: plain-text address | Closed. |
| MINOR 7: name in the live region | Closed. |
| MINOR 8: list width | Open by decision. |
| MINOR 9, 10: shared primitives | Open, outside this package. |

## BLOCKER

1. **The phone header is three rows for a signed-in Arabic learner at 375 px and for every signed-in learner at 320 px**, against R-03 and `03-experience.md` section 4 (`header-learner-ar-375.png`, `header-learner-ar-320.png`, `header-learner-en-320.png`, and every signed-in Arabic page at 375). Measured: the account group about 226 px and the wordmark about 118 px need about 352 of 343 px. The fault predates this package (`WP-12.1/header-picture-ar-375.png`), but this package claims two rows, and nothing checks the row count. Fix: below 640 px move the language switch to the end of row two; add an e2e assertion at 320 and 375, both languages, guest and learner, that the wordmark and the account control share a top edge and the navigation sits below; capture again. If the owner accepts three rows at 320 only, say so in section 4 and R-03; 375 Arabic signed-in must be two rows.
2. **Delivery Gate "One accent" is incomplete**: the leave dialog's confirm is an amber primary button (`leave-dialog-768.png`, `leave-dialog-ar-375.png`). A correct use; add "the confirm button in each dialog" to the line.

## MINOR

1. The standing failure is a box inside a box (`standing-failed-*.png`). Return the notice without the panel.
2. After "Your sign-in has ended", Join is still the amber primary button, competing with Sign in. Do not draw Join then.
3. The gallery's left state still lists the viewer with "You". Drop the viewer's row on a successful leave.
4. Optional, the owner's call: `leaderboard.loadFailed` ends "Try again." above a Try again button.

## Delivery Gate

All other lines match the captures (R-02, R-17, R-23, R-24, R-26, R-27, R-38, R-39, Block 2, C-4). Not verifiable from screenshots: R-32, R-35, R-40, axe.

## Implementer's response

- BLOCKER 1: below 640 px the language switch goes to the end of row two (`site-shell.tsx`: the account group's wrapper becomes `contents` when the site's bar is present, with a row break from `SiteBar`), and the picture and Sign out sit 8 px apart below 640 px (`account-control.tsx`). Two rows now at 320 px in English and at 375 px in both languages, signed in and out (`header-*-{320,375}.png`). Arabic signed-in at 320 px keeps three rows: its Sign out does not fit beside the wordmark in 288 px; stated in section 4, R-03 and decision 5 for the owner. The journey asserts the rows at 320 and 375 px in both languages, signed in and out, with that one exception asserted as three rows.
- BLOCKER 2: the line now names the dialogs' confirm buttons.
- MINOR 1, 2, 3: done.
- MINOR 4: left to the owner (O-3); the plan's words are kept.
