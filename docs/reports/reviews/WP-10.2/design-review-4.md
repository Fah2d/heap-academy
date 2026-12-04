# WP-10.2 design review 4

The reviewer works read-only, so the implementer saved this report as returned.

CHANGES REQUIRED

antislop active: during (global preference).

Reviewer: `design-reviewer`. Range: the round 3 fixes, `98fe1d22`, `b30c008a`, `f2999f30`, plus the screenshots committed in `501b0a6a`. Screenshots: `docs/reports/screens/wp-10.2/` and the gallery files changed in `501b0a6a`. Date: 2026-12-04. I worked read-only. I ran no Playwright and wrote nothing under `docs/reports/screens/`. Crops went to `/tmp/dr4/`.

Round 3's findings are fixed in the code:
- **Sign-in captures:** all 15 new files are in the current design.
- **Completion line at 768 px:** now fully in view in both languages.
- **Shortcut hint:** dims with its disabled button.

The new run brought in one defect that blocks the merge. The English "profile with one completion" captures show the empty profile.

## BLOCKER

1. **The owner's sign-off, carried over.** `DESIGN.md:233` still says "Signed: awaiting the owner" (`CLAUDE.md` rule 5). This is owner item 1, not an implementer fix.

2. **`profile-en-375`, `profile-en-768` and `profile-en-1280` show the empty profile, not one completion.**
   - **The files are identical to the empty ones.** Each has the same MD5 as `profile-empty-en-*` at the same width (for example both 1280 files are `0ab6913a…`).
   - **What they show:** "0 XP", "0 days", and "No lessons completed yet" with "See the courses".
   - **The same account in Arabic has the completion.** `profile-ar-1280` (screens-3f9c8a3e877a41eb) shows 10 XP, one day, and the sample course at 1 of 4.
   - **Round 3's run was right.** `profile-en-1280` at `44c1eaf2` showed 10 XP, "1 day" and "Your courses". So this is a race, not a design change.
   - **The cause is in the test.** `e2e/learner-screens-journey.spec.ts:221-237`:
     - It waits for `[data-completion]`. That line appears once the completion is saved on the device (`workspace.tsx:276-283`), not once it reaches the database.
     - It then opens `/en/profile` straight away, and checks only the heading before saving the "profile" shots. Nothing checks for the completion.
     - By the time `/ar/profile` loaded, the sync had landed.
   - **What this contradicts:**
     - The "Screens" row `profile`: "One completion".
     - R-27: "Every state in spec 03 section 8 has a capture from this package's final run".
     - "Tests added", line 147: "Every screen and state listed under 'Screens'".
   - **Testing rule broken:** a capture that passes while showing the wrong state is a flaky test (`.claude/rules/testing.md`).
   - **Fix:**
     - Before navigating, wait for a condition that proves the completion is stored on the server. For example, wait for the sync request's response, or poll the profile's server-rendered content.
     - In each language, assert the completed state before the shot: the progress bar or "1 of 4 lessons completed", and the XP value from `profile.xpValue`.
     - Rerun, then recommit the `profile-*` files and say in the description that they come from the new run.
   - **For the owner:** the capture suggests that a learner who opens Profile right after a pass can see 0 XP until the sync lands. I did not verify this beyond the capture.

## MAJOR

3. **Decision 17 is a spec deviation, but it is not listed as one.**
   - **The spec:** `docs/spec/03-experience.md` section 6.1 gives the editor 60 percent of the work pane.
   - **What was built:** from 768 to 1023 px the editor and the output now split the height evenly.
   - **The description:** decision 17 records the split. "Deviations" (line 361) still names only decisions 1, 6 and 8, and owner item 2 has no spec change for section 6.1.
   - **What it costs, seen in the screens:**
     - In `lesson-en-768` and `lesson-failed-en-768` the editor is about 232 px tall, about 10 lines. That is usable for these lessons.
     - In `lesson-python-failed-en-768` and `-ar-768` the "Your code from your last visit is back." line shares the editor's row. The editor box drops to about 197 px, about 8 lines, while the empty console below it is about 230 px.
     - In that state the page's focal point (`DESIGN.md` section 2) is smaller than an empty console. Nothing overlaps or clips, so it is not broken, but it is the trade the owner is being asked to accept.
   - **What else could free the room:** the roughly 56 px empty Python status row held between the actions and the tabs once Python is ready (`python-status.tsx:60`), visible in `lesson-checked-*-768` and `lesson-failed-*-768`. Releasing it would move the layout once, when Python becomes ready. That is the owner's call, not a required change.
   - **Fix:**
     - Add decision 17 to "Deviations".
     - Add a spec change for section 6.1 to owner item 2.
     - In decision 17, give the measured editor heights at 768 px: about 232 px, or about 197 px with the restore note.

## MINOR

4. **R-25 still says "all 117 screens"** (description line 253). The run and the "Screens" section both say 129. Change it to 129.

5. **Decision 16 is still visible**, carried for the owner. The email address breaks at its hyphen in `sign-in-code-ar-375` and `sign-in-code-rejected-en-768`.

## NIT

- **The Arabic in-app button wraps at 375 px and leaves one word on its second line** (`sign-in-in-app-browser-ar-375`). The label "إظهار تسجيل الدخول باستخدام Google رغم ذلك" (`ar.json:162`, `signIn.showGoogle`) leaves "ذلك" alone on line 2 of a full-width button. It is one line at 768 and 1280 px. Either shorten the Arabic, for example "اعرض تسجيل الدخول عبر Google", and add it to the strings table for the owner, or balance the wrap on button labels.
- **The sign-in invitation is cut at the panel's foot in `lesson-checked-ar-768`.** Its top edge and a sliver of its first line show below the completion line. This is a scroll box's normal edge, so no code change is needed. The `lesson-checked` row says the invitation is "one scroll down at 768 px", which is true in English. In Arabic its top shows.
- **The example in "Known in the screens" (line 239) is out of date.** It names "Journeys 1796381665159". The current captures show "Journeys 1796386491930" (`courses-progress-en-375`) and "Add a lesson", "A course made by the J-8 journey." (`courses-en-1280`). Name the second one, or drop the number.
- **Carried over, accepted as decisions:**
  - Sign out's weight in the header (decision 15).
  - The phone action bar's `scroll-padding`, listed under "Risks".

## Round 3, checked against "What was done"

- **BLOCKER 1:** open. It is the owner's.
- **BLOCKER 2:** fixed.
  - **Journey captures** (`98fe1d22`): `sign-in-google-failed` and `sign-in-in-app-browser` are captured in both languages at 375, 768 and 1280 px. Each waits for the bot check's token and runs axe. The in-app capture also asserts "Show Google sign-in anyway".
  - **In-app browser screens:** the current design. One card, a "Note:" notice, the email path first with amber Send code, and "Show Google sign-in anyway" as the secondary button.
  - **Google-failed screens:** an "Error:" notice in `--danger`, with Google's button kept under the email.
  - **Arabic text direction is right.** "Google" starts the second line, with its full stop to its left (crop of `sign-in-google-failed-ar-375`).
  - **`WP-8.2/sign-in-unavailable-375`, `-768`, `-1280`:** "Error: Sign-in is not working right now. Try again in a few minutes." It matches the other gallery states.
  - **The description:** R-27, "Screens", "Deviations" and the journey's header comment are corrected for sign-in. R-27 is now contradicted by item 2 instead.
- **MAJOR 3:** fixed.
  - The gallery files are named one by one (lines 221-223), and `WP-5.4` is no longer cited.
  - The "Risks" line about older screenshots is rewritten (line 379).
  - A profile that cannot load is described as `wp-10.2/error-*` (line 225).
  - The claim that no `/_runtime/` request is made where Python cannot run is gone from the journey, and is attributed to `home-editor.test.tsx` (line 159).
  - The three tests-panel tests are listed (lines 170-172).
  - The focus rule names the key and pointer guard, and the scroll (lines 44-45).
- **MINOR 4:** fixed.
  - **English, 768 px** (`lesson-checked-en-768`): the summary, the bar, both rows and the whole two-line "Lesson complete. You earned 10 XP." sit above the lesson navigation.
  - **Arabic, 768 px** (`lesson-checked-ar-768`): the line is whole on one line.
  - **1280 px:** unchanged, and whole in both languages.
  - **The assertion:** the journey now checks at 768 and 1280 px that the line is fully in view and above the navigation (`98fe1d22`).
  - **The scroll margin** (`f2999f30`) is `scroll-mbe-2` on the line. It is a sound fix for the 99.1 % result and leaves the assertion unchanged.
  - **What it costs:** see item 3.
- **MINOR 5:** stands, for the owner (item 5).
- **NITs:**
  - **The shortcut hint is fixed.** The `kbd` takes `opacity-80` of its button's colour (`workspace.tsx:556`, as Check's at `:573`). In crops of `lesson-python-failed-en-1280`, "⌘ Enter" now dims with the disabled Run. At `44c1eaf2` it was bright.
  - **Contrast:** when Run is enabled, the hint measures 6.66 to 1 on `--surface` (`contrast-check.py 989DA6 13161B`).
  - **Stop:** the same in both states.
  - **Sign out weight and phone `scroll-padding`:** not changed, and recorded.

## Delivery Gate, checked

- **R-27:** contradicted by the English profile captures (BLOCKER 2). It is correct for every sign-in state.
- **R-25:** the count is stale (MINOR 4). The assertion itself ran on every capture.
- **R-03:**
  - No capture I opened scrolls sideways.
  - `lesson-python-failed-*-768` stays inside the page.
  - The 375 px sign-in captures fit their width.
- **C-4:** matches what I saw. Decision 16 is named.
- **R-02:** no em dash in the description or in the new strings (grep).
- **R-26:**
  - Run, Check and Stop are disabled while Python is down, and Retry is the action.
  - The in-app capture asserts "Show Google sign-in anyway".
- **Blocks 2 to 4:** match what I saw.

## Not verified

- **The cause of item 2.** It is my reading of the test and of `workspace.tsx:276-283`. I did not run anything.
- **Whether a real learner sees 0 XP on Profile right after a pass.**
- **Motion.** Every capture runs under reduced motion.
- **The focus ring on the summary after a keyboard Check.**
- **The editor at 768 px on a viewport shorter than 900 px.**
- **Page scrolling on phones with longer test lists, forced colours, and the phone keyboard over the action bar.**

## Screenshots looked at

`wp-10.2/`:
- lesson-checked-en-768, -ar-768, -en-1280, -ar-1280
- lesson-en-768, lesson-ar-768
- lesson-failed-en-768, -ar-768
- lesson-python-failed-en-768, -ar-768, -en-1280, -ar-1280
- sign-in-google-failed-en-375, -en-768, -en-1280, -ar-375, -ar-768, -ar-1280
- sign-in-in-app-browser-en-375, -en-768, -en-1280, -ar-375, -ar-768, -ar-1280
- profile-en-375, profile-en-1280, profile-ar-1280 (and MD5 of every `profile-*` and `profile-empty-*` file)
- courses-en-1280, courses-progress-en-375

Gallery:
- `WP-8.2/`: sign-in-unavailable-375, -768, -1280, sign-in-too-many-codes-375, sign-in-verifying-768, profile-delete-failed-375

Older captures for comparison, extracted from git to `/tmp/dr4/`:
- `profile-en-1280` at `44c1eaf2`
- `lesson-python-failed-en-1280` at `44c1eaf2`

Crops in `/tmp/dr4/`:
- the button rows of `lesson-python-failed-en-1280` and `lesson-checked-en-1280`
- both Stop buttons
- the notice in `sign-in-google-failed-ar-375`
- the button in `sign-in-in-app-browser-ar-375`

Not opened this round:
- **Changed by a few bytes:** `WP-5.1/catalog-home-empty-768` and `WP-8.2/sign-in-verifying-1280`.
- **Changed in `501b0a6a`, not opened:** the other `profile-delete-question`, `profile-empty`, `sign-in-code`, `sign-in-code-rejected` and `lesson-untranslated` files. Their sizes moved by under 0.6 %, in line with run-to-run noise. The other changed `lesson`, `courses-progress` and `home-ar-1280` files were not opened either.
- **Unchanged since round 3:** the remaining `wp-10.2` files are byte-identical to the ones I reviewed then.

## What was done

- **BLOCKER 1:** owner item 1.
- **BLOCKER 2:** fixed in `4e3fc31a`. The reading of the cause is right: the completion line shows once the device has the pass, and the profile reads the database.
  - After the pass, the journey now polls the database until the account has its completion (the same wait as `j10-delete-account-journey.spec.ts`), then opens the profile.
  - In each language, before the shots, it asserts the "Your courses" heading, the 10 XP value, and no empty-profile title.
  - The `profile-*` files come from the full run at `b2561e66`.
  - The question for the owner, whether a learner who opens Profile at once can see 0 XP until the sync lands, is listed under "Risks". Not verified.
- **MAJOR 3:** decision 17 is under "Deviations", owner item 2 has the spec 03 section 6.1 change with the other way to free the room, and decision 17 gives the measured editor heights.
- **MINOR 4:** R-25 says 129.
- **MINOR 5:** decision 16 stands, for the owner.
- **NITs:**
  - The Arabic label is now "اعرض تسجيل الدخول عبر Google" (`b2561e66`), in the strings table for the owner.
  - The `lesson-checked` row says the invitation starts at the panel's foot at 768 px.
  - "Known in the screens" names the J-8 journey's course, with no number.
