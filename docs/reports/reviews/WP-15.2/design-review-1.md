# Design review 1: WP-15.2, leaderboard page

Reviewer: `design-reviewer`, fresh context, with the captures in `docs/reports/screens/WP-15.2/` as of `c79224db`. The reviewer works read-only, so the implementer saved this report as the reviewer returned it, shortened where it lists the captures it opened.

Verdict: **CHANGES REQUIRED**. No BLOCKER (with the caveat that the description's Delivery Gate, evidence and reviews were placeholders), three MAJOR, ten MINOR.

## What holds up

The rows follow DESIGN.md 4.5 exactly: one `--surface` panel with hairlines and rows of at least 56 px; tabular places, only the first three at 600; a 40 px avatar with empty `alt`; the name in a `bdi` with an ellipsis (40-character Latin, Arabic and mixed names cut correctly at 375); the viewer's row on `--surface-2` with the amber marker, the "You" tag and `aria-current`. No medals, crowns, emoji, shadows or gradients; amber only on the primary button, the current link, the viewer marker and links. The join dialog shows the identity as a row draws it. The Arabic pages mirror correctly. Buttons keep the 44 px target. No em dash in the added strings.

## MAJOR

1. **The owner's table shows initials for learners who have pictures** (`admin-leaderboard-live-1280.png`, `leaderboard-admin.tsx:131`, `avatar.tsx:52-73`). Places 1 to 11 show initials, 42 to 50 pictures; the same learners have pictures on the public page. The owner judges a picture here before removing. Find the cause, fix it, add an e2e check that each listed admin row with a picture draws an `<img>`, capture again.
2. **Arabic is missing for most leaderboard states, and some lack 768.** Never seen in Arabic: empty, could not load, long names, viewer below the 50, joined with no XP, name hidden, standing failed, the leave dialog, left, the four join results. Missing 768: the join results, join-pending (also 375), left, both dialogs. Capture each at 375, 768 and 1280, or list the gap as a deviation from plan section 5.
3. **At phone widths the header wraps instead of being laid out for the phone** (`header-guest-*-375.png`, `-320.png`; `site-shell.tsx:44-46`). The second row is the account group pushed to the inline end with an empty start, which reads as overflow. Recommended: below 640 px, row one the wordmark and the account group, row two Courses and Leaderboard from the inline start. Otherwise the owner accepts decision 5 and this becomes MINOR, with the 8 px gap captured again.

## MINOR

1. The gallery's "left" state still says the learner is listed under "You left the leaderboard." (`leaderboard-gallery.tsx`). Move the gallery's panel on after a successful leave.
2. "Sign in again" is a dead end (`join-not-signed-in-*.png`). Add a sign-in link back to `/leaderboard` in that notice.
3. The two "could not load" states differ, and neither gives a way to try again. Show the standing failure as the same error notice, and add Try again or say "Reload the page to try again."
4. Copy: `standingFailed` assumes the viewer is listed; suggested "We could not check your place on the leaderboard. Reload the page to try again." `nameHidden` does not say what is wrong; suggested "You joined, but your display name has characters the leaderboard cannot show. Change it on your <link>profile</link>, and you will appear here." The other new strings need no change.
5. The quiet Leave button's words start about 16 px in from the sentence above. Pull it back by its padding.
6. The contact address is plain text, and in Arabic at 375 it wraps alone. Make it a `mailto:` link with `dir="ltr"`.
7. The live region announces the learner's name after leaving (the not-joined identity is inside `role="status"`). Keep only sentences in it.
8. The list is very wide on desktop (name and XP about 880 px apart). Optional: cap at a reading width.
9. The error notice is padded less than the panels around it.
10. A pending Join looks like a disabled one: the shared `Button` primitive, outside this package.

## Implementer's response (fixed in `18eddaaa` unless noted)

- MAJOR 1: the cause was that the owner's list is read fresh while the picture address answers from the public list's one-minute cache; right after the seed the cache still held the old list, the pictures answered 404, and `Avatar` kept the initial. The owner's table now draws a picture exactly when the public address serves it (the cached first 50), which is what everyone sees; a unit test covers listed and not yet cached. The journey reads the table again after the removal has expired the cache and checks that the pictures are drawn, then captures it.
- MAJOR 2: the journey now captures, on the real pages, in Arabic: joined with no XP, listed below the 50 ("Your place", with 51 seeded learners), name hidden, the leave dialog, left, a sign-in that ended, and the three 40-character names among the seeded learners; English below the 50 and name hidden too. The outage server captures "could not load" in both languages. Dialogs, join results and join-pending are captured at 375, 768 and 1280. Still English only, from the gallery: empty, standing failed, rate limited and could not save (the gallery cannot draw an Arabic page faithfully: Arabic styles key on the document's language). Listed under "Deviations".
- MAJOR 3: done as recommended: below 640 px the site's pages take their own row from the inline start, under the wordmark and the account control. `03-experience.md` section 4 says so.
- MINOR 1, 2, 3, 5, 6, 7: done (the list failure has Try again, which reads the page again).
- MINOR 4: both suggested sentences adopted; the Arabic follows them, for the owner to correct.
- MINOR 8: not done: the page keeps the width of the site's other pages; the owner can ask for a reading width.
- MINOR 9 and 10: the shared `Notice` and `Button` primitives; not changed here.
