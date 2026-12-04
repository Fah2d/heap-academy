# WP-10.2 design review 3

The reviewer works read-only, so the implementer saved this report as returned.

CHANGES REQUIRED

antislop active: during (global preference).

Reviewer: `design-reviewer`. Range: the round 2 fixes, `534193ad..44c1eaf2`. Screenshots: `docs/reports/screens/wp-10.2/` and the gallery files committed in `44c1eaf2`. Date: 2026-12-04. I worked read-only and ran nothing that writes into `docs/reports/screens/`.

Round 2 is fixed in the code and in the screenshots:
- **Python failed at 768 px:** the state now stays inside the page.
- **Gallery captures:** the named files are new captures in the current design.
- **Breadcrumb at 768 px:** the separator now starts the second line.
- **Failed check:** it is captured before any pass.
- **Arabic Retry:** stays on one line.
- **Sign-in captures:** every one shows the bot check.
- **Hover:** no capture shows a hovered link.
- **Arabic:** zero days now reads "0 أيام".

I checked how the 117 files were made. All 117 were written between 14:43 and 14:45, after `6bf07022` was committed at 14:41. 54 of them changed; git recorded no change for the other 63 because the new captures were byte-identical. The screenshot folders have no uncommitted changes.

Two things still block the merge:
- `DESIGN.md` is not signed.
- Delivery Gate line R-27 says states are captured that have no current screenshot. I should have caught this in round 2; round 1 had already named these states.

## BLOCKER

1. **The owner's sign-off, carried over.** `DESIGN.md:233` still says "Signed: awaiting the owner" (`CLAUDE.md` rule 5). This is owner item 1.

2. **R-27 and "Screens" claim sign-in states that have no current screenshot.**
   - **What the description says:** "sign-in down" is "captured by the galleries in English" (description line 204, Deviations line 343, and the comment at `e2e/learner-screens-journey.spec.ts:14`).
   - **What exists:** no file anywhere in `docs/reports/screens/` shows `signIn.unavailable`. `sign-in-gallery.spec.ts` captures only these states:
     - sending
     - too many codes
     - code step
     - verifying
     - code rejected
     - too many tries
   - **Section 8 lists two more sign-in states:** "In-app browser", and the Google failure (`signIn.googleFailed`). Their only screenshots are `WP-2.2/sign-in-in-app-browser-*` and `WP-2.2/sign-in-google-failed-*`.
     - They were last committed in `f2ccc212` at 08:55, before this package began.
     - I opened `sign-in-in-app-browser-375`. It shows the old screen: no amber mark, no card, and "Show Google sign-in anyway" as a full-width button.
   - Round 1 MAJOR 7 named "provider down" and "in-app browser". In round 2 I treated them as covered by item 3, and they were not.
   - **Fix:**
     - **In-app browser and Google failure:** both are reachable on the real `/sign-in` page, one by user agent and the other by `?failed=google` (`e2e/sign-in.spec.ts:121-124` already does this). Capture both in `learner-screens-journey` in both languages at three widths.
     - **Sign-in down:** add `unavailable` to `sign-in-gallery.spec.ts`, or state under "Deviations" that it is not captured.
     - Then correct R-27 and the "Screens" paragraph.

## MAJOR

3. **Parts of the description no longer match the commits or the screenshots.**
   - **The regenerated gallery files are not named.** "What was done", BLOCKER 3 says they are named under "Screens". Line 204 points only at whole folders, and `WP-5.4/` (cited there) was not regenerated.
   - **"Risks", line 360, contradicts `44c1eaf2`.** It says "Older packages' screenshots… are not committed here; only `wp-10.2` is". `44c1eaf2` commits 30 files under `WP-5.1/` and `WP-8.2/`.
   - **"A profile that cannot load" is listed as captured, but its files are older than this package.** The files are `WP-8.2/profile-could-not-load-*`, from `5587e1fc`, and the test that would replace them fails. Say instead that this state is the shared error page, shown in `wp-10.2/error-*`.
   - **The `lesson-checked` row ("then the completion scrolled into view") is false at 768 px.** See item 4. Say what 768 px shows.
   - **"Tests added" is out of date in two places:**
     - Line 149 still says the home journey asserts no `/_runtime/` request where Python cannot run. That assertion was removed in `d7463e19`, by agreement with the code review.
     - The `workspace-output.test.tsx` list leaves out three new tests: the order of the two scrolls, focus reaching the summary from a redrawn row, and typing keeping focus.
   - **Line 44 describes an older focus rule.** It says focus moves "unless the learner has moved it since". The code also skips the move after any key or pointer press, and then scrolls the panel. Say so.
   - `REVIEWS_SECTION` is still a placeholder. That is expected while the reviews are being filled in.

## MINOR

4. **At 768 px the completion line is cut off at the panel's foot** (`lesson-checked-en-768`, `lesson-checked-ar-768`).
   - **The behaviour is right:**
     - `tests-panel.tsx` scrolls to the line, then back as far as the focused summary needs.
     - The unit test checks both scrolls in order.
     - At 1280 px the summary and the line are both in view, in both languages.
     - Keeping the focused summary in view ranks above showing the line (NFR-A11Y-03), so the code should stay as it is.
   - **What the 768 px captures show:**
     - In English, only the tops of the letters show above the lesson navigation.
     - In Arabic, the line is cut through its letters.
     - The learner sees "2 of 2 tests passed" and the amber Next button, but not "Lesson complete. You earned 10 XP." (section 6.6).
   - **The cause is height.** The panel's content area is about 195 px, and the summary, bar, two rows and the line need about 210 px. About 56 px is lost to the empty Python status row between the buttons and the tabs. That row is held open from 768 to 1023 px (`python-status.tsx:60`) so that nothing moves when Python becomes ready.
   - **Fix:** find about 20 px, without changing the scroll logic. For example:
     - From 768 to 1023 px, give the output row an equal share with the editor (`--workspace-rows`).
     - Or set the completion line at `--text-xl` below 1024 px.
   - Then add the 1280 px check that the line ends above the navigation at 768 px too.

5. **Decision 16 is still visible.** The email address breaks at its hyphen in `sign-in-code-ar-375` and `sign-in-code-rejected-en-768`. It is accepted as a follow-up; I list it so the owner sees it.

## NIT

- **The shortcut hint stays bright on a disabled button.** In `lesson-python-failed-en-1280` and `lesson-python-failed-ar-1280`, Run's label is dimmed as disabled but its "⌘ Enter" hint is not. Dim the hint with its button.
- **Sign out carries the most weight in the signed-in header.** It is the only bordered control there, heavier than Courses and Profile (`courses-progress-*`, `profile-*`). Decision 15 keeps it in the header; a text style like Profile's would keep it there with less weight.
- **The phone action bar could cover the line.** On phones `scrollIntoView` also scrolls the page, and nothing sets `scroll-padding-block-end` to `--action-bar-size`. With more test cases, the completion line could stop under the action bar. The captures have two test cases, so this is not seen.

## Behaviour asked about

- **Scrolling after a pass:** right in principle and verified in code. At 1280 px both the summary and the line are in view. At 768 px the focused summary is fully in view and the line starts at the panel's foot, as "What was done" says. The fix belongs in the layout (item 4), not in the scrolling.
- **Signed-in header on two rows at 375 px** (`profile-*-375`, `profile-empty-*-375`, `courses-progress-*-375`, `course-progress-en-375`): it looks designed rather than squeezed.
  - Row 1 is the mark, the wordmark and Courses.
  - Row 2 holds the language, Profile and Sign out, at the inline end in both directions.
  - The current-page underline is right on each row, and Sign out keeps a 44 px target.
  - It is an honest cost of decision 15.
- **Python failed at 768 px** (`lesson-python-failed-en-768`, `lesson-python-failed-ar-768`):
  - The work pane ends at x=736, the same as `lesson-en-768`.
  - The sentence wraps and Retry stays on one line.
  - At 375 px in Arabic, Retry is on one line beside the wrapped sentence.
- **Breadcrumb at 768 px** (`lesson-en-768`, `lesson-failed-en-768`): "Sample course" is on line 1, and "/ Input and output · Lesson 1 of 1 in this chapter" is on line 2. No line ends on "/", and the separator stays hidden from screen readers.
- **Failed state before a pass** (`lesson-failed-*`):
  - The progress reads 0/4.
  - Check is the amber primary and Next is a text link.
  - The first failure is open with the near-miss words, in both languages and at every width.

## Round 2, checked against "What was done"

- **BLOCKER 1:** open. It is the owner's.
- **BLOCKER 2:** fixed.
  - `tokens.css:116` is `minmax(0, 3fr)`.
  - `python-status.tsx` applies nowrap only while starting, and Retry sits in a wrapper that does not shrink.
  - The journey asserts no sideways scroll and Retry 8 px inside each edge.
  - The R-03 and C-4 lines now match the captures.
- **BLOCKER 3:** fixed for the named files.
  - They were written between 14:43 and 14:46 by the run and show the current design (Google under the email).
  - They are not named in "Screens" (item 3), and the sign-in states round 1 named are still missing (item 2).
- **MAJOR 4:** fixed. One run from `6bf07022` produced all 117 files.
- **MAJOR 5:** fixed, apart from `REVIEWS_SECTION`.
  - `pnpm verify` at `44c1eaf2`, the e2e result at `6bf07022` and the Lighthouse re-measure on the final build are pasted.
  - The axe evidence is the `noAxeViolations` assertion inside the 376 passing tests, which I accept.
- **MINOR 6:** the code is right; 768 px is still open as item 4.
- **MINOR 7, 8 and 10:** fixed, as described above.
- **MINOR 9:** recorded as decision 16 (item 5).
- **MINOR 11:** fixed in English. `WP-5.1/course-768` shows "You will be able to" with two outcomes. The Arabic gap is stated.
- **NITs:**
  - The pointer is moved away, and no capture shows a hovered link.
  - The bot check shows in every sign-in capture.
  - The empty profile is unchanged.
- **Arabic:** "0 أيام" is in `profile-empty-ar-375` and in the strings table. The Google label is still the owner's call.

## Delivery Gate, checked

- **R-27:** contradicted (BLOCKER 2).
- **R-03 and C-4:** match the 768 px captures.
- **R-02:** no em dash in the description.
- **R-25:** the axe assertion ran on every capture inside the passing run.
- **R-26:** Run, Check and Stop are disabled while Python is down, and Retry is the action.
- **Blocks 2 and 3:** match what I saw.

## Not verified

- The motion itself. Every capture runs under reduced motion.
- The focus ring on the summary after a keyboard Check. After a mouse Check, Chrome draws no ring on the summary.
- Page scrolling on phones with longer test lists.
- Forced colours and the phone keyboard over the action bar.

## Screenshots looked at

`wp-10.2/`:
- lesson-checked-en-375, -en-768, -en-1280, -ar-375, -ar-768, -ar-1280
- lesson-failed-en-375, -en-768, -en-1280, -ar-375, -ar-768
- lesson-python-failed-en-375, -en-768, -en-1280, -ar-375, -ar-768, -ar-1280
- lesson-en-768, lesson-ar-375
- lesson-untranslated-ar-375, -ar-768
- profile-en-375, profile-ar-375
- profile-empty-en-375, profile-empty-ar-375
- profile-delete-question-ar-375
- courses-progress-en-375, -en-768, -ar-375, -ar-768
- course-progress-en-375
- course-ar-768
- courses-ar-1280
- home-en-375, home-ar-1280
- sign-in-en-375, sign-in-ar-1280
- sign-in-code-ar-375
- sign-in-code-rejected-en-768
- error-en-375

Gallery and older files:
- `WP-8.2/`: sign-in-too-many-tries-768, sign-in-too-many-codes-375, sign-in-sending-1280, sign-in-verifying-375, profile-name-error-375, profile-delete-failed-1280, profile-deleted-375, profile-deleting-375
- `WP-5.1/`: course-768, catalog-list-empty-375, catalog-list-empty-1280, catalog-home-empty-1280
- `WP-2.2/`: sign-in-in-app-browser-375
- Crops of the button rows from `lesson-python-failed-en-1280` (at `44c1eaf2` and `b413e231`) and `lesson-checked-en-1280`, written to `/tmp/dr3/`, outside the repository.

The other `wp-10.2` files were not opened this round. 63 of the 117 are byte-identical to round 2's, which I looked at then. The rest changed since round 2 but were not opened, mostly sign-in, profile, the delete question, and further lesson captures at widths I had already checked.

## What was done

- **BLOCKER 1:** owner item 1.
- **BLOCKER 2:** fixed in `98fe1d22`.
  - `learner-screens-journey` captures `sign-in-google-failed` (`/sign-in?failed=google`) and `sign-in-in-app-browser` (Instagram's user agent) in both languages at 375, 768 and 1280 px. Each asserts the notice, waits for the bot check's token and runs axe. The in-app capture also asserts "Show Google sign-in anyway".
  - Sign-in not working: the development sign-in page gained a `send=down` answer, which returns `unavailable`. `sign-in-gallery.spec.ts` captures it as `WP-8.2/sign-in-unavailable-*` at three widths, in English, with axe.
  - R-27, "Screens", "Deviations" and the journey's header comment are corrected.
- **MAJOR 3:** the description is corrected.
  - The regenerated gallery files are named one by one under "Screens", and `WP-5.4/` is no longer cited.
  - The "Risks" line about older screenshots is rewritten.
  - A profile that cannot load is described as the shared error page, `wp-10.2/error-*`.
  - The `lesson-checked` row and "Tests added" match the code. The no-`/_runtime/`-request claim is gone, and the three tests-panel tests are listed.
  - The focus rule names the key and pointer guard and the scroll.
- **MINOR 4:** fixed in `b30c008a`. From 768 to 1023 px the editor and the output share the height equally (`--workspace-rows-even`). From 1024 px the 3 to 2 split is unchanged. The scroll logic is unchanged. The journey now asserts at 768 and 1280 px, in both languages, that the completion line is fully in view and ends above the lesson navigation. Owner item 7 is withdrawn.
  - The first full run after this change found the line 99.1 % in view at 1280 px: scrolling its fractional bottom to the panel's edge left a fraction of a pixel under it. Fixed in `f2999f30` with a scroll margin below the line; the assertion is unchanged.
- **MINOR 5:** decision 16 stands, for the owner.
- **NITs:**
  - The shortcut hint on Run now takes its colour from the button, as Check's does, so it dims when Run is unavailable (`b30c008a`).
  - The Sign out weight is not changed. It is the same control at every width, and decision 15 is the owner's to revisit.
  - Phone `scroll-padding` is not changed. The captures show no case of it, and the change would reach every page. It is listed under "Risks".
