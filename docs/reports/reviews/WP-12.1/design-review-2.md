# Design review 2: WP-12.1 profile picture and name

**CHANGES REQUIRED**

Branch `wp/12.1-profile-picture`, fixes `bb6cdb30..938d65c8`, screens of `4a88a61a`, description `docs/reports/pull-requests/wp/12.1-profile-picture.md` (untracked). I checked them against `DESIGN.md` revision 3, plan 12 section 4, `03-experience.md` sections 5.5, 8, 9 and 10.9, plan 11 section 2, and the antislop Delivery Gate.

The screens are now right. Focus moves to the circle when a picture is picked. The new states are designed and show what they claim. The picture controls sit on their own row. The copy changes are accurate. One thing stops approval: the Delivery Gate is not in the form the skill and review 1 asked for. Three of its evidence lines claim more than the tests do.

## Review 1 findings

| # | Status | Evidence |
|---|---|---|
| MAJOR 1, focus lost on placing | **Fixed** | `profile-picture.tsx:166-169` focuses the region when `placing` becomes non-null. The unit test (`profile-picture.test.tsx:152-155`) and both e2e helpers (`profile-picture-journey.spec.ts:141`, `profile-gallery.spec.ts:193`) check focus with `toBeFocused` / `activeElement`. No manual `.focus()` is left in any test. The optional `aria-keyshortcuts` was not added. |
| MAJOR 2, no "failed, old picture kept" screen | **Fixed** | `picture-failed-kept-{375,768,1280}.png`: the saved QUARTERS picture stays at 96 px, the BANDS picture is still being placed, and the notice reads `pictureFailedKept`. The `fails_after_save` gallery outcome produces it, and the test checks the old picture's `src`. |
| MAJOR 3, no Delivery Gate | **Partly fixed** | A gate now exists with evidence, but not as the four-block PASS/FAIL report. See MAJOR 1 below. |
| MINOR 1, editors run together; two primaries | **Answered (decision 10), layout fixed** | `WP-8.2/profile-name-error-*.png`: Change picture now starts its own row 24 px below Save name and Cancel, under the avatar. It no longer reads as part of the name form. The two-primary case stays, as decision 10 records. See MINOR 6. |
| MINOR 2, three rows at 375 | **Fixed** | `profile-picture-en-375.png`, `picture-saved-375.png`: Change picture and Remove picture sit side by side on a full-width row. |
| MINOR 3, "in an hour" | **Fixed** | "You can change your picture 10 times an hour. Try again when the next hour starts." The count is passed in, not typed into the string. See MINOR 4 and MINOR 5. |
| MINOR 4, remove dialog tense | **Fixed** | `picture-remove-dialog-*.png` reads "We will delete your picture, and the first letter of your name will show in its place." It now matches the Arabic "سنحذف". |
| MINOR 5, "كصورة" | **Fixed** | "هذا الملف ليس صورة نستطيع استخدامها. اختر صورة PNG أو JPEG أو WebP." |
| MINOR 6, no Arabic picture states | **Partly fixed** | Placing, saved, dialog and removed in Arabic at 375 and 1280. Still missing: an Arabic error notice. See MINOR 3. |
| MINOR 7, unshown states | **Fixed** (what was asked) | `picture-removing-*`, `picture-remove-failed-*` at three widths. The description says `pictureTooDetailed` and `pictureSignedOut` are not on screen. |

## Findings

### MAJOR 1: The Delivery Gate is not the four-block PASS/FAIL report
- **Where:** the description, "antislop Delivery Gate"; `.claude/skills/antislop/SKILL.md` lines 619-700.
- **What is wrong:**
  - The skill says to report the gate "as a PASS/FAIL report: one line per item, and every PASS backed by concrete evidence", in four blocks. It also says the gate "cannot be delegated or replaced" by a summary. Review 1 MAJOR 3 asked for exactly that and named R-32, R-39 and C-4. The description gives a prose summary under Design read, Visual, Copy, Human and Mobile instead.
  - Missing outright:
    - The Block 3 dials (DESIGN.md: ENERGY 1 / RHYTHM 1 / MOTION 2), the focal point and the accent lines.
    - The R-35 click-through record.
    - The R-27 states line.
    - The R-39 line: accessible names, `cursor`, labels, and reduced motion (no motion added).
    - The R-40 line. `avatar.tsx:60-61` does set `width` and `height`, so this would PASS.
    - All of Block 2 (each item can be a one-line N/A).
    - All of Block 4 (C-1 to C-5 and the quality locks).
  - WP-11.4's design review 3 accepted the same prose form. Review 1 asked for the blocks, though, and the description records no reason for not using them.
- **Fix:** rewrite the gate as Blocks 1 to 4, one PASS/FAIL line per item with its evidence. Most of the evidence is already in the description: the e2e files that drive every control for R-35, the state list under Screens for R-27, the focus assertions for R-32. Correct the lines in MINOR 1, 2 and 4 when you do.

### MINOR 1: "Nothing scrolls sideways (the journeys' overflow check)" claims a check that does not run
- **Where:** gate, Mobile line; `e2e/profile-picture-journey.spec.ts` (no overflow check); `e2e/profile-gallery.spec.ts:212`, `:242`.
- **What is wrong:** the picture journey has no overflow check. In the gallery, `noSidewaysScroll` runs only in the placing and saved tests. It does not run for failed-kept, removing, remove-failed, rate-limited, not-an-image, too-large, the Arabic states, or the real profile and header at 375. The screenshots are element captures, so they cannot show page overflow either.
- **Fix:** call `noSidewaysScroll` in those gallery tests and in the journey's `screens` and `stateScreens` loops at 375. Or reword the line to say exactly what is checked.

### MINOR 2: "axe ran on every state above" is true at 1280 only for the journey's screens
- **Where:** gate, Human line, and Screens ("with axe on each"); `profile-picture-journey.spec.ts:145-151`, `:173-183`, `:309-335`.
- **What is wrong:** the journey runs `noAxeViolations` once at 1280, then `screens` and `stateScreens` resize to 375 and capture. So axe never checked `profile-*-375`, `header-*-375` or `picture-*-ar-375` at that width. The gallery does run axe at each width.
- **Fix:** run `noAxeViolations` inside the width loops of both helpers, or say "axe at 1280" for the journey's screens.

### MINOR 3: The Arabic error notices are neither on screen nor tested (rest of review 1 MINOR 6)
- **Where:** description, Screens ("unit tests cover their text"); `ar.json` `pictureRateLimited`, `pictureTooLarge`; `profile-picture.test.tsx:350-356`.
- **What is wrong:**
  - The unit tests render `pictureRateLimited` and `pictureTooLarge` with their arguments in English only. The Arabic test checks three button and group names.
  - The new Arabic ICU plural (`few {… مرات} other {… مرة}`) and "10 MB." at the end of an Arabic sentence are never rendered by any test or screenshot. So "unit tests cover their text" is not true for the Arabic notice.
- **Fix:** either capture one Arabic notice (rate-limited) at 375 and 1280, or add unit assertions with the `ar` translator:
  - `t("profile.pictureRateLimited", { count: 10 })` equals "يمكنك تغيير صورتك 10 مرات في الساعة. حاول مع بداية الساعة القادمة."
  - `t("profile.pictureTooLarge", { megabytes: 10 })` equals "حجم هذا الملف أكبر من 10 MB. اختر صورة أصغر."

  Then correct the Screens sentence.

### MINOR 4: "10 times an hour from `AVATAR_CHANGES_PER_HOUR`": the database enforces its own literal
- **Where:** gate, Copy line; `src/domain/avatar.ts:12-16`; `supabase/migrations/20261206090000_avatars.sql:136` (`return total <= 10;`).
- **What is wrong:** the words come from the TypeScript constant, but the limit comes from a separate `10` in SQL. Only a comment links them. If one changes alone, the message shows a number that is not real (section 9), and no test fails.
- **Fix:** add a test that ties them. For example, a unit test that reads the migration and expects `total <= ${AVATAR_CHANGES_PER_HOUR}`, or a pgTAP case named for the constant. Or reword the gate line: "matches the database's limit of 10 (pgTAP `19_avatars`)".

### MINOR 5: "When the next hour starts" assumes a whole-hour time zone
- **Where:** `en.json` and `ar.json` `pictureRateLimited`; migration line 114 (`date_trunc('hour', now())`, in the database session's zone).
- **What is wrong:** the window resets at the top of the hour in UTC. In a half-hour zone (India, Iran, Afghanistan) that is :30 on the learner's clock, so the sentence is wrong for them. I suggested this wording in review 1. Most learners are in Saudi Arabia and the Gulf, on whole-hour zones, so this is a small issue.
- **Fix:** "Try again in less than an hour." / "حاول مرة أخرى بعد أقل من ساعة." Or keep the wording and say in the description that you accept it.

### MINOR 6: Decision 10 departs from `DESIGN.md` but is not listed as a deviation
- **Where:** description, "Deviations from the plan or the spec"; `DESIGN.md` 4.5, Primary button, "One per screen".
- **What is wrong:** with both editors open, Save name and Save picture are both amber. Decision 10 explains why, but the Deviations list does not mention it. The owner reviews that list when signing `DESIGN.md`.
- **Fix:** add decision 10 to the Deviations list.

### MINOR 7: No screen shows keyboard focus on the new focus targets
- **Where:** every `picture-*` screen; `profile-picture.tsx:168`, `:180`.
- **What is wrong:** every capture follows a mouse click, so no screen shows the focus ring on the placing circle (a round, `overflow-hidden` element) or on Change picture after a removal. The R-32 line rests on the global `:focus-visible` alone. Moving focus by script after keyboard use should show the ring, but nothing shows that it does here.
- **Fix:** one 375 px capture driven by the keyboard: Tab to Change picture, Enter, set the file. It should show the 2 px amber ring round the 192 px circle.

## Checked with no finding
- **Focus code:**
  - Placing focuses the region.
  - Save and Cancel set `owesFocus`, and Change picture gets focus one frame after the group renders.
  - After a removal, focus waits for `removing` to end and the dialog to go (unit test `:321`, gallery `:258`, journey `:157`, `:330`).
  - A failed save keeps focus on the enabled Save picture.
  - A failed removal returns focus to the Remove trigger, which still exists.
  - Not verified: whether NVDA or JAWS in browse mode pass arrow keys to a focusable `role="group"`. A screen reader user can still save the centred crop.
- **New screens:**
  - **failed-kept:** the old picture stays at 96 px while the new one is still being placed. The notice is `--danger` "Error:" plus text, and Save picture is enabled again.
  - **removing:** Change picture and "Removing" are both disabled with the `--border` outline, the picture stays, and there is no amber.
  - **remove-failed:** the picture stays with both controls back and "We could not remove your picture. Try again."
  - **Arabic:** the avatar sits at the inline start, the controls row mirrors, "ن" is whole, the help text wraps cleanly at 375, and the dialog buttons stack at 375.
- **Re-shot profile and header:**
  - The picture row starts under the avatar at every width. Targets are 44 px tall.
  - The 375 header link is about 44 px wide with the name hidden. At 1280 the name is cut with an ellipsis at 160 px.
  - Amber appears only on Save picture or Save name, the current-page bar, progress, links and the approved square mark.
- **Copy:**
  - No em dashes, exclamation marks or buzzwords in any picture string.
  - The plan 11 section 2.3 grep shown is empty.
  - The Arabic plural gives "10 مرات" for the fixed count of 10. Counts of one and two would fall back to "other" ("2 مرة"), but the count is a constant.
  - "حجم هذا الملف أكبر من 10 MB" and the remove dialog read naturally.
- **Gate lines supported by screens and code:**
  - Design read.
  - Tokens (`tokens.css:300-302`, `:320`).
  - The initial as the owner's default, no generated image.
  - Amber placement.
  - Controls side by side at 375.
  - Dialog wording.
  - The 10 MB figure from `MAX_SOURCE_BYTES`.
  - The Arabic rewrite.
  - Focus behaviour and the tests' lack of manual `.focus()`.
  - The header link name.
  - The contrast figures.
  - Each failure says what happened and what to do.
  - Save picture enabled again after a failure.
  - The placing circle and its buttons fitting at 375.
- **Section 10.9 and DESIGN.md section 10:** no item present. The test images are geometric, not people.
- **Outside this package:** `DESIGN.md` revision 3 is still unsigned ("Needs the owner" 1). The Arabic "0 أيام" on the profile dates from WP-11.2.

## Screenshots looked at
`docs/reports/screens/WP-12.1/`:
- picture-failed-kept-375, -768, -1280
- picture-removing-375, -768, -1280
- picture-remove-failed-375, -768, -1280
- picture-placing-ar-375, -1280; picture-saved-ar-375, -1280; picture-remove-dialog-ar-375, -1280; picture-removed-ar-375, -1280
- picture-placing-375, -768, -1280
- picture-saving-375; picture-saved-375, -1280; picture-failed-375
- picture-remove-dialog-375, -1280; picture-removed-375
- picture-rate-limited-375, -1280; picture-too-large-375; picture-not-an-image-375
- profile-picture-en-375, -1280; profile-initial-en-375, -1280
- profile-picture-ar-375, -1280; profile-initial-ar-375, -1280
- header-picture-en-375, -1280; header-initial-en-1280; header-picture-ar-375; header-initial-ar-1280

`docs/reports/screens/WP-8.2/`:
- profile-name-error-375, -1280; profile-filled-375; profile-empty-768

Not opened: picture-saving-768/-1280, picture-saved-768, picture-failed-768/-1280, picture-remove-dialog-768, picture-removed-768/-1280, picture-rate-limited-768, picture-too-large-768/-1280, picture-not-an-image-768/-1280, header-initial-en-375, header-initial-ar-375, header-picture-ar-1280, and the other WP-8.2 screens. These are the same layouts as the widths I opened.
