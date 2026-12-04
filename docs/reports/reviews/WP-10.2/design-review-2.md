# WP-10.2 design review 2

Reviewer: `design-reviewer`, range `e0520a7..HEAD`; fixes `a7cadd0a..b413e231`. Screenshots from `b413e231` in `docs/reports/screens/wp-10.2/`. Date 2026-12-04. The reviewer works read-only, so the implementer saved this report as returned. The reviewer's text is shortened only where it repeats round 1.

CHANGES REQUIRED

antislop active: during (global preference).

Most of round 1 is fixed, checked in code and screenshots:
- The English title in the Arabic lesson bar starts at the breadcrumb's edge.
- The glyph's `pathLength` is fixed.
- The test rows are back in view.
- The empty row on home at 768 is gone.
- Lesson titles on the course page are no longer amber.
- The home lede is shorter.
- The new state captures look designed.

Four things still stand in the way:
- A layout break at 768 px that the Delivery Gate says does not exist.
- The development-only states are evidenced by screenshots from before this package's redesign.
- The branch moved after the screenshots were committed.
- `DESIGN.md` is still unsigned.

## BLOCKER

1. **Owner merge gate, carried over.** `DESIGN.md:233` still says "Signed: awaiting the owner" (`CLAUDE.md` rule 5). It is owner item 1.
2. **At 768 px, Python's failed state pushes the work pane past the page edge, and Delivery Gate line C-4 says otherwise.**
   - In `lesson-python-failed-en-768.png`, "Reset code", the editor, Retry and "Next lesson" end at about x=760. In `lesson-en-768.png` they end at 736.
   - Cause: `src/ui/tokens.css:116` `--workspace-columns: minmax(20rem, 2fr) 3fr`. The bare `3fr` has an `auto` minimum.
   - Second cause: `python-status.tsx` keeps `md:whitespace-nowrap` on the failed sentence.
   - Both lines are older than this package, but this package added the capture and the gate line.
   - Fix:
     - Use `minmax(0, 3fr)`.
     - Apply nowrap only while loading.
     - Add a sideways check to the capture.
     - Correct R-03 and C-4.
3. **R-27's evidence for the development-only states is from before this package.**
   - The gallery files in `WP-5.1`, `WP-5.4` and `WP-8.2` were last committed in `b481468e` (WP-10.1).
   - Examples: `sign-in-too-many-tries-768` has Google above the email, and `profile-could-not-load-1280` has no amber mark.
   - Fix: run the three galleries against HEAD, and commit only those state files.

## MAJOR

4. **The committed screenshots no longer match HEAD.**
   - `534193ad` put Sign out back in the phone header, and 10 signed-in 375 px captures show the old one-row header.
   - The uncommitted `tests-panel.tsx` edit also changes focus and rise.
   - I withdraw round 1 MINOR 10: the security point is right, and two rows is the honest cost.
   - Fix: finish the code, then capture the full set once from that commit.
5. **The description still has placeholders** (`VERIFY_SHA`, `VERIFY_OUTPUT`, `E2E_SECTION`, `REVIEWS_SECTION`), and no axe output is pasted.

## MINOR

6. **The completion line is clipped (1280) or out of view (768)** in `lesson-checked-*`.
   - Fix: when the reveal ends, scroll the completion into view inside the output pane (`block: "nearest"`, instant). Or set it at `--text-lg`.
7. **`lesson-failed` is a re-check after a pass.** Next is the amber primary, so the capture reads as if a failure unlocked Next. Fix: capture the failed state before any pass.
8. **The Arabic Retry button wraps to two lines at 375 px.** Fix: `shrink-0 whitespace-nowrap` on Retry.
9. **The address in the code step wraps at its hyphen.**
   - Worst in Arabic, where the full stop lands after the rest of the address.
   - Fix: render the address through `t.rich` in `<bdi dir="ltr">`, with no wrap, and `break-all` only if it is wider than the card.
10. **At 768 px the English breadcrumb wraps after "Sample course /".** Fix: keep each separator with the item after it.
11. **A course with outcomes is not captured.** The seeded course has none.

## NIT

- The footer's "Terms" looks hovered in some 375 px workspace captures, from the resting mouse.
- The Turnstile test widget shows in `sign-in-ar-1280` but not in the other sign-in captures.
- The empty profile drops the "Your courses" heading.

## Round 1, checked

- **Fixed:** MAJOR 3, 4 and 5; MINOR 8, 9, 11, 12, 13, 14 and 16.
- **Accepted as decisions:** MAJOR 6.
- **Withdrawn:** MINOR 10.
- **Still open:** MAJOR 7 (items 3 and 11 above) and MINOR 15 (item 4).

## Arabic

- "الطرفية" and "استعادة الشيفرة الأصلية" read well now.
- "الدرس 1 من 1 في هذا الفصل" is clear.
- The Google label is still English (decision 10). Google provides "تسجيل الدخول باستخدام Google". I still recommend it; it is the owner's call.
- "0 يوم" on the empty profile is common in interfaces, but "0 أيام" is more correct.
- The bidi order of the XP strings is right.

## Delivery Gate, checked

- C-4 is contradicted by `lesson-python-failed-en-768` (BLOCKER 2).
- R-27 rests on pre-redesign captures (BLOCKER 3).
- R-25: no axe output is pasted.
- R-02 and Blocks 2 and 3 match what was seen.

## Not verified

- The motion itself: every capture runs under reduced motion.
- The uncommitted `tests-panel.tsx` change.
- Focus rings, forced colours, the phone keyboard.
- The axe results and the Lighthouse numbers, beyond the description's figures.

## Screenshots looked at

All 117 in `docs/reports/screens/wp-10.2/`. Also `WP-8.2/sign-in-too-many-tries-768.png`, `WP-8.2/profile-could-not-load-1280.png` and `WP-5.1/catalog-list-empty-768.png`.

## What was done

- **BLOCKER 1:** owner item 1.
- **BLOCKER 2:** fixed in `03f3e1cb`.
  - The work column is `minmax(0, 3fr)`.
  - Nowrap applies only while Python is loading.
  - The failed sentence can shrink and wrap.
  - The journey asserts no sideways scroll, and that Retry sits at least 8 px inside each edge, at every width in both languages (`d7463e19`).
  - The R-03 and C-4 lines are corrected in the description.
- **BLOCKER 3:** the gallery state files were regenerated by the final full run and committed with this package's screens. After design review 3 they are named one by one under "Screens".
- **MAJOR 4:** all code changes were committed first (`d7463e19`). Then one full run captured the complete `wp-10.2` set, which is committed together.
- **MAJOR 5:** the description carries the real `pnpm verify`, e2e and axe output, and the reviews section.
- **MINOR 6:** fixed in `3c8c32ab`, `7b040f9c` and `6bf07022`.
  - When focus moves to the summary, the tests panel (already a scrolling area) scrolls to the completion line with `block: "nearest"`, instantly. It then scrolls back as far as the focused summary needs.
  - Result at 1280 px: both are in view.
  - Result at 768 px: the panel is about 180 px tall and both do not fit. The focused summary stays in view, and the line starts at the panel's foot.
  - Later, after design review 3 (MINOR 4): from 768 to 1023 px the editor and the output share the height (`b30c008a`), and at 768 px both are in view too.
  - Focus kept in view ranks above the line (NFR-A11Y-03).
  - The first version scrolled at the moment focus moved, but the line arrives a render later, once the pass is kept. It now scrolls when the line appears.
  - A unit test feeds the line after the summary and checks both scrolls in order; it fails on the earlier code.
  - The journey asserts, at 768 and 1280 px in both languages, that the summary is focused and fully in view. At 1280 it also asserts that the line ends above the lesson navigation.
  - A first attempt that made the whole output section scroll (`7a0f18fe`) was reverted in `7b040f9c`: it did not help, and it nested two scrolling areas.
- **MINOR 7:** fixed in `d7463e19`. The failing check is captured first, before any pass, and then the pass.
- **MINOR 8:** fixed in `03f3e1cb`. Retry sits in a `shrink-0 whitespace-nowrap` wrapper.
- **MINOR 9:** not changed; recorded as decision 16.
  - Rendering the address in its own element needs a tag in the message in both catalogs.
  - It also needs changes to the four specs that match the sentence as one string.
  - Proposed as a follow-up. The address is shown in full; only its line break is poor.
- **MINOR 10:** fixed in `db3f6734`. The separator is now the first item of the chapter's list entry, so it wraps with the chapter.
- **MINOR 11:** a course with outcomes is captured in English in `docs/reports/screens/WP-5.1/course-*.png`. That is `catalog-journey`'s course, which has two outcomes; those files were regenerated by the final run and committed. There is no Arabic capture, because the seed's course has no outcomes. This is listed under "Deviations".
- **NITs:**
  - The pointer moves to the corner before each capture.
  - The sign-in capture waits for the bot check's token.
  - The empty profile is unchanged.
- **Arabic:** zero days now reads "0 أيام" (`5d84a2aa`). The Google label stays as decision 10, for the owner.
