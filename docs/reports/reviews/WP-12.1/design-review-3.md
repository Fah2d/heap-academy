# Design review 3: WP-12.1 profile picture and name

**CHANGES REQUIRED**

Branch `wp/12.1-profile-picture`, fixes `938d65c8..a1bf6490`, description `docs/reports/pull-requests/wp/12.1-profile-picture.md` (untracked). I checked them against `DESIGN.md` revision 3, `03-experience.md` section 9, plan 11 section 2, and the antislop Delivery Gate (`.claude/skills/antislop/SKILL.md` lines 619-700). I ran `scripts/avatar-limits.test.ts` and `profile-picture.test.tsx`: 2 files, 34 tests passed, and no file changed.

All seven review 2 MINORs are fixed, and so is the MAJOR on the gate's form. The new screens are right. The gate now lists every item in all four blocks. One thing stops approval: the R-26 and R-35 lines say the end-to-end tests drag the picture and press both Cancel buttons. No end-to-end test does any of those three things.

## Review 2 findings

| # | Status | Evidence |
|---|---|---|
| MAJOR 1, the gate's form | **Fixed (form)** | Blocks 1 to 4 have one line per item. Block 1 has all 19 items (R-02 to R-40), Block 2 all 12, Block 3 all 7, and Block 4 C-1 to C-5 plus the 9 locks. Three lines' evidence does not hold: MAJOR 1, MINOR 1 and MINOR 2 below. |
| MINOR 1, overflow check not run | **Fixed** | `profile-gallery.spec.ts` runs `noSidewaysScroll` before every picture `saveScreen` (lines 212, 225, 243, 252, 265, 288, 303, 321, 353, 379, 403). In `profile-picture-journey.spec.ts`, `stateScreens` (151) and `screens` (181) run it at each width in `WIDTHS = [1280, 375]`. |
| MINOR 2, axe only at 1280 | **Fixed** | `noAxeViolations` now runs inside both width loops (152, 182). The gallery already ran it at each width. |
| MINOR 3, Arabic notices untested | **Fixed** | `profile-picture.test.tsx` checks two Arabic notices word for word: "حجم هذا الملف أكبر من 10 MB. اختر صورة أصغر." and "يمكنك تغيير صورتك 10 مرات في الساعة. حاول مرة أخرى بعد أقل من ساعة.". Both pass. The Screens section (line 220) now says exactly this. |
| MINOR 4, 10 in SQL not tied to the constant | **Fixed** | `scripts/avatar-limits.test.ts` expects the migration to contain `return total <= ${AVATAR_CHANGES_PER_HOUR};` and the bucket size `MAX_AVATAR_BYTES`. It passes. The migration has `return total <= 10;` at line 171 and `262144` at line 16. |
| MINOR 5, "when the next hour starts" | **Fixed** | Decision 15. The window is `date_trunc('hour', now())` (migration line 149), so the wait is always under an hour. The new words are in `en.json` and `ar.json` and on `picture-rate-limited-*`. |
| MINOR 6, decision 10 not a deviation | **Fixed** | Deviations, line 398, names `DESIGN.md` 4.5 "one per screen". |
| MINOR 7, no keyboard focus screen | **Fixed, one note** | `picture-placing-keyboard-375.png` shows the 2 px amber ring, offset 2 px, round the whole 192 px circle. It is not clipped. The test asserts `toBeFocused` and `:focus-visible`. The test does call `.focus()` on Change picture, though, which breaks one R-32 claim. See MINOR 1. |

## Findings

### MAJOR 1: R-26 and R-35 claim end-to-end coverage of drag and of both Cancel buttons; none exists
- **Where:** the gate's R-26 line (description line 239) and R-35 line (line 245). Files: `e2e/profile-picture-journey.spec.ts`, `e2e/profile-gallery.spec.ts`.
- **What is wrong:**
  - R-35 says the journey "clicks Change picture, drags and presses the arrows, … Cancel and Remove in the dialog". R-26 says Cancel on the placing step and the dialog's cancel are "each driven in `profile-picture-journey.spec.ts` and the profile gallery".
  - Neither file ever clicks `words.profile.cancel`. The gallery's only use of it, at line 224, checks that Cancel is disabled while saving.
  - No e2e file contains `page.mouse`, `dragTo` or a pointer event. The journey moves the picture only with ArrowLeft (line 239).
  - Drag (`profile-picture.test.tsx:169`) and both Cancels (`:295`, `:332`) are tested only in jsdom unit tests.
  - R-35 asks for "ran the build and clicked every control". So in the built app, three of the package's interactions have no recorded run, while the line says they do. A Hard Gate line resting on wrong evidence is a FAIL under the skill.
- **Fix:** add these to the gallery or the journey, then keep the lines as they are:
  - **Drag:** `page.mouse` down, move and up on the circle. Check the canvas pixel moves, as the arrow-key step does.
  - **Cancel on the placing step:** the circle goes, no save request is sent, and focus is on Change picture.
  - **Cancel in the dialog:** the picture stays, and focus is back on Remove picture.

  Rewording the lines to "unit-tested only" would leave R-35 unmet, so that is not a way through.

### MINOR 1: R-32 says no e2e file calls `.focus()`; the keyboard test does
- **Where:** gate R-32 (line 242). Code: `e2e/profile-gallery.spec.ts:395-396`, `await page.keyboard.press("Tab"); await change.focus();`.
- **What is wrong:** the line says "The unit test and both e2e files assert focus with no manual `.focus()`." The new test now focuses Change picture by script. The claim that matters still holds: the circle's focus is asserted, never forced. But the line is false as written. My review 2 fix asked for "Tab to Change picture".
- **Fix:** do either of these:
  - Reach Change picture by pressing Tab until it has focus. Check with `await expect(change).toBeFocused()` after a fixed number of presses.
  - Reword the line: "no test forces focus onto a target it then asserts; the keyboard test starts from Change picture".

### MINOR 2: C-4 claims every state at three widths in both directions and by keyboard
- **Where:** gate C-4 (line 282). Screens: `docs/reports/screens/WP-12.1/`.
- **What is wrong:** "every state at 375, 768 and 1280 px, in both directions, by keyboard (R-32) and pointer" says more than the evidence shows:
  - Arabic has four states, at 375 and 1280 only. No Arabic screen is at 768, and the Arabic page is never checked for overflow or axe at 768.
  - No Arabic error, saving or removing state is on screen.
  - Only the placing step is captured after keyboard use.

  The Screens section says all this correctly (lines 213-220). The gate line does not.
- **Fix:** "English: every state at 375, 768 and 1280 px. Arabic: placing, saved, dialog and removed at 375 and 1280 px, and the error notices in unit tests. Keyboard: the whole flow in the journey, and the focus ring on the placing step at 375 px."

## Checked with no finding
- **The new screens:**
  - **picture-placing-keyboard-375:** the amber ring is 2 px, offset 2 px (`tokens.css:84-86`, `base.css:115-118`). The circle's own `overflow: hidden` does not clip it. Save picture is the only amber fill. Nothing scrolls sideways. This matches `DESIGN.md` line 164.
  - **picture-rate-limited-375, -768, -1280:** the Notice uses `--surface` and `--border-strong`, the word "Error:" is in `--danger`, and there is no icon (`DESIGN.md` line 160). The text wraps to two lines at 375 and fits on one line at 768 and 1280. The placed picture stays, and Save picture is enabled.
- **The new copy:**
  - "You can change your picture 10 times an hour. Try again in less than an hour." is plain, second person, present tense and blames no one. It has no exclamation mark and no em dash. The 10 is real and tied to the database.
  - "an hour" appears twice in a row. It reads plainly, and I would not change it.
  - "حاول مرة أخرى بعد أقل من ساعة." uses a short imperative and keeps the English meaning. It has no cut word, no diacritics and Latin digits. The plan 11 section 2.3 grep shown is empty.
  - No em dash in `en.json` or `ar.json` (counted: 0 and 0).
- **The limits:** the shown numbers come from `AVATAR_CHANGES_PER_HOUR` and from `MAX_SOURCE_BYTES / (1024 * 1024)` (`profile-picture.tsx:86`, `:101`, `:199`). They are not typed into the strings.
- **Gate lines whose evidence holds:**
  - Block 1: R-02, R-03, R-17, R-18, R-23, R-24, R-25, R-27, R-28, R-33, R-34, R-36 (now truer, since a removal deletes every object), R-37, R-38, R-39 (`cursor` in `base.css:145`, `:150`; axe at every width), R-40.
  - Blocks 2 and 3 in full. The "one accent" line leaves out focus, but `DESIGN.md` line 57 allows amber for focus.
  - Block 4, every line except C-4. C-2 rests on R-26: the Cancel buttons do work in the unit tests, so this line stands, but it depends on MAJOR 1 for its e2e evidence.
- **Section 10.9 and DESIGN.md section 10:** no item present. The test images are geometric.
- **Not part of this review:** the database trigger and the change to removal are not visible on screen. `__RUN3__` is still to be filled. `DESIGN.md` revision 3 is still unsigned ("Needs the owner" 1).

## Screenshots looked at
`docs/reports/screens/WP-12.1/`:
- picture-placing-keyboard-375
- picture-rate-limited-375, -768, -1280

The screens review 2 looked at are unchanged since `4a88a61a`, so I did not open them again.
