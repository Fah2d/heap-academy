# WP-11.4 design review 3

Reviewer: design-reviewer, fixes 054cbafb..5c24f6f2, screens of d6621063.

antislop active: during (global preference).

**CHANGES REQUIRED**

All 7 round 2 findings are fixed or properly handed to the owner. There are no blockers. One new major: a sentence that was already on the course list is now false on the screen this round adds.

**Round 2 findings, one by one**

| # | Round 2 | Now |
|---|---|---|
| 1 | Logo motion against spec 5.1 | Handed to the owner correctly. It is in Decisions 1 and 2, Needs the owner 5, Deviations, and Owner actions. `DESIGN.md:13` now says the shadow ellipse is not drawn. Until the owner decides, DESIGN.md and the code still disagree with the spec. The owner should decide before or with the merge, so the merge is not the decision by default. |
| 2 | "No courses" above soon cards | Fixed. `course-cards.tsx:55-57` uses `courseList.onlySoon`. `catalog-list-soon-only-{375,768,1280}.png` show "No course is open yet. These courses are coming." above the two soon cards, with no contradiction between them. There is no Arabic screen, see MINOR 2. |
| 3 | Snap back mid-turn | Fixed. `useLogoTurn` (`track-icon.tsx:44-105`) sets `data-turning` and clears it only on `animationend`, `animationcancel`, or a reduced-motion change. `card.css:79` keys on that attribute, and the reduced-motion `!important` rule is kept at `card.css:90-94`. 10 unit tests cover it. |
| 4 | Spoken separator | Fixed. There is a screen-reader-only `soonSeparator` (", " / "، ") at `course-cards.tsx:173`. It is absolutely positioned, so the gap between the badge and the title does not change in any screen. The unit, e2e and J-15 tests require it. The comment at line 154 now gives the order correctly. |
| 5 | ML icon sign-off | Fixed. It is listed in Needs the owner 6 and in `DESIGN.md:13`. |
| 6 | "show as soon" noun | The text is fixed (`admin.ts:640`). The disabled state still has no screenshot, see MINOR 3. |
| 7 | "Sample course" | Fixed by stating it in the description, decision 10. |

**MAJOR**

1. **The course list says "You can start any of them" above courses that cannot be started.**
   - Screens: `catalog-list-soon-only-1280.png`, `-768`, `-375`, and also `courses-*.png` and `courses-ar-*.png`.
   - Messages: `src/messages/en.json:83` and `src/messages/ar.json:83` (`catalog.courseList.lede`).
   - In the only-soon state the page reads "You can start any of them without an account." and then, right below, "No course is open yet." In the normal state, two of the three cards cannot be started.
   - The string comes from WP-5.1 and is not spec text. It became false when this package added soon cards. This is the same kind of contradiction as round 2 MAJOR 2.
   - Fix: change it to something that stays true in every state. For example "Each course is a series of short lessons. No account is needed to start." In Arabic: "كل دورة مجموعة من الدروس القصيرة. لا تحتاج حسابًا لتبدأ.", which matches the wording the home page already uses ("ولا تحتاج حسابًا لتبدأ").

**MINOR**

2. **Two only-soon views have never been seen on screen: the Arabic course list and the home page.**
   - Round 2 asked for screens in both languages. The description gives a sound reason why there are none: every gallery is English only (I confirmed there is no Arabic gallery).
   - The home page in this state is tested only by a unit test (`catalog.test.tsx:195`). On that page the hero loses its primary action and the sentence sits under "Courses".
   - Fix, either:
     - capture `/ar/courses` and `/` from a journey after unpublishing the seed course on a fresh database, or
     - record in the description that both are covered only by unit tests.

3. **The disabled switch still has no screenshot.** Admin course Settings for a published or archived course shows the new `announceDraftOnly` text, but only J-15's assertions cover it. This is a state from the screen's states, so it needs a screen (1280 is enough).

4. **The Delivery Gate's Human line has a gap.** It says "The lowest are `--text-dim` on a Java published card (5.76) and `--text-dim` on a soon card." The second item has no figure. `tokens-contrast.test.ts` asserts at least 4.5 and does not check 5.76, as code review 4 also said. Fix: give the soon-card figure, or say "computed with the test's formula, not asserted".

5. **The Delivery Gate's Mobile line does not match the screens.** It says "the badge and title wrap". In `courses-375.png`, `home-375.png` and `catalog-list-soon-only-375.png` the badge sits above the title (flex column), and no title wraps. Fix: "the badge sits above the title".

6. **The e2e evidence cites a commit that is not on the branch.** "Run 3, on `3225ab5b`" names an earlier version of `a535365d`: `git merge-base --is-ancestor 3225ab5b HEAD` returns 1. Its `track-icon.tsx` differs from `566b30bd` by 74 lines. The claim "every test this package added or changed passed in runs 3 and 4" therefore rests partly on code that was rewritten. Say so next to run 3. The run on `5c24f6f2` alone covers the final logo code.

7. **The admin help sentence is long.** `src/messages/admin.ts:637-638`: "Anyone can also read its outcomes, in English and Arabic, and when it was created and last changed, through the site's public data." It is accurate, but the commas pile up. Suggested: "Anyone can also read, through the site's public data, its outcomes in English and Arabic and when it was created and last changed."

8. **Comment tidiness.**
   - `src/ui/card.css:51` is one overlong comment line (the reduced-motion sentence was appended without re-wrapping).
   - `course-cards.tsx:166-167` and `171-172` say the same thing about "Soon, Machine Learning" twice.

**Checked and fine**
- The 3 unit test files pass: `track-icon.test.tsx`, `catalog.test.tsx` and `tokens-contrast.test.ts`, 193 tests, which I ran just now.
- New copy: no em dashes and no buzzwords. "Soon" and "These courses are coming" are plain. The Arabic "لا توجد دورة متاحة بعد. هذه الدورات قادمة." reads naturally.
- One accent only. The soon cards hold no amber, link, hover or focus. The Python logo is drawn correctly at rest and after hovering (`python-card-hover-1280.png`).
- Arabic layouts at 375, 768 and 1280 mirror correctly. The phone cards are laid out properly, not squeezed.
- The admin screen shows the updated help (created and changed times) and the status sentence.
- Every other Delivery Gate line matches the screenshots and the code.
- No new brand assets this round.

**What I did not check**
- e2e and axe, as instructed. "Axe ran on each screen, with no violation" is not verified by me.
- `pnpm verify` and `pnpm test:db`.
- The turn animation itself, and whether it runs to its end in a real browser. I relied on the code and the unit tests.
- Reduced motion, the keyboard focus ring, and touch behaviour (`pointerenter` also fires on a tap) in a browser.
- I did not recompute the contrast figures.
- The real `/courses` page in the only-soon state. The screens come from the dev gallery, whose header has no language switch.
- The REVIEWS, DOD, FLAKY and TIME_DONE placeholders in the draft are still unfilled, so those parts are unchecked.

**Screenshots looked at**, all in `/Users/fahad/heap-fix/.claude/worktrees/wp114/docs/reports/screens/WP-11.4/`:
- catalog-list-soon-only-1280.png, catalog-list-soon-only-768.png, catalog-list-soon-only-375.png
- home-1280.png, home-768.png, home-375.png
- home-ar-1280.png, home-ar-768.png, home-ar-375.png
- courses-1280.png, courses-768.png, courses-375.png
- courses-ar-1280.png, courses-ar-768.png, courses-ar-375.png
- python-card-hover-1280.png
- admin-course-show-as-soon-1280.png

## What was done (commit 9ae7a50e and the description)

- MAJOR 1, the lede: now "Each course is a series of short lessons. No account is needed to start." / "كل دورة مجموعة من الدروس القصيرة. لا تحتاج حسابًا لتبدأ." The course list screens and the soon-only screens are retaken.
- MINOR 2, the Arabic course list and the home page in the soon-only state: recorded in the description as covered by unit tests only.
- MINOR 3, the disabled switch: J-15 now saves `admin-course-show-as-soon-disabled-1280.png` after publishing.
- MINOR 4, the soon-card figure: the Delivery Gate says the figures are computed with the test's formula, and the test asserts at least 4.5.
- MINOR 5, the mobile line: it now says the badge sits above the title.
- MINOR 6, run 3's commit: the description says that `3225ab5b` was rewritten into `566b30bd` and `a535365d`, and that the solo run on the final code covers the final logo code.
- MINOR 7, the admin help: reworded as suggested.
- MINOR 8, comments: `card.css` is re-wrapped, and the doubled comment in `course-cards.tsx` is removed.
- Round 2 item 1 (the spec change) stays with the owner, as the reviewer agreed.
