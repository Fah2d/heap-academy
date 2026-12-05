# WP-11.4 design review 2

Reviewer: design-reviewer, fixes 3d60f269..2535622f and the screens of 054cbafb.

antislop active: during (global preference).

**CHANGES REQUIRED**

No blockers. All 8 round 1 findings are fixed in the screens. Two majors remain: the logo's new motion was decided without a spec change, and a state this package adds has words that contradict the screen and no screenshot.

**Round 1 findings, one by one**

| # | Round 1 | Now |
|---|---|---|
| 1 | Logo upside down while hovered | Fixed in code. `card.css:77-86` turns 180 degrees and back, and `python-card-hover-1280.png` shows it as drawn. The spec change is still open (MAJOR 1). |
| 2 | Test leftovers in the screens | Fixed. Every catalog screen shows the seed course plus Machine Learning and Java, nothing else. |
| 3 | Stale admin screen | Fixed. Status reads "It is marked Soon on the catalog: anyone can read its title, summary and outcomes." |
| 4 | DESIGN.md section 10 forbade soon cards | Fixed (`DESIGN.md:230,234`), and it agrees with section 1. |
| 5 | Soon badge moving around | Fixed. "Soon" and "Beginner" sit on the same line at 1280, 768 and 375, in both languages. |
| 6 | Machine Learning icon read as an "X" | Fixed visually. It is now a diamond, the lines meet the r=4 circles, and nothing crosses. Owner sign-off is still open (MINOR 5). |
| 7 | Admin wording | Mostly fixed. The status sentence is fixed. The label is kept as the spec writes it, which I accept. `announceDraftOnly` is still open (MINOR 6). |
| 8 | Arabic "لتعلّم", missing section 4.5 rows | Fixed. "وعلّم" shows in the Arabic screens, and the Badge and Switch rows are in `DESIGN.md:157-158`. |

**MAJOR**

1. **The logo's motion breaks the spec, and the owner has not decided it.**
   - Files: `docs/spec/11-arabic-and-catalog-plan.md:101` against `DESIGN.md:207` and `src/ui/card.css:77-86`.
   - The spec still says "turns 180 degrees over 600 ms … has rotational symmetry, so it settles looking the same". The code and DESIGN.md now run 1200 ms there and back.
   - Round 1 left this to the owner through a `spec-change`. You picked option B yourself and recorded it in a pull request description that is not in the repository (`docs/reports/pull-requests/wp/11.4-*.md` does not exist).
   - DESIGN.md ranks below the spec, so it now contradicts it, and the spec keeps a statement we know is false.
   - Fix: a `spec-change` to section 5.1 with the owner's choice.
   - While there: `DESIGN.md:13` says "unaltered", but the shadow ellipse is dropped (`brand/README.md:22`). Say so in the same change.

2. **The new "only soon courses" state says there are no courses, right above two course cards.**
   - Code: `src/features/catalog/components/course-cards.tsx:53-55`. Message: `src/messages/en.json` / `ar.json` `catalog.courseList.empty`.
   - With no published course, the page shows "There are no courses yet. The first course appears here as soon as it is published." and then the Machine Learning and Java cards. The sentence contradicts the screen, and "as soon as" sits right next to the "Soon" badges.
   - This package creates the state and unit-tests it (`catalog.test.tsx:416`). It has no gallery state and no screenshot.
   - Fix: give this case its own sentence in English and Arabic, for example "No course is open yet. These are coming.". Add a gallery state, and take screenshots at 375 and 1280 in both languages.

**MINOR**

3. **The logo snaps back if the pointer leaves mid-turn.**
   - File: `src/ui/card.css:77-79`.
   - The animation only runs while the card is hovered or focused. A quick pass over the grid cancels it partway, and the logo jumps back to upright.
   - I worked this out from the CSS and did not watch it happen.
   - Fix: let the turn finish once it starts (a class added on pointer enter or focus and removed on `animationend`), or record that you accept the jump.

4. **Whether "Soon" and the title get a space in the heading's spoken name depends on CSS.**
   - File: `course-cards.tsx:167-171`.
   - The badge and the title are two spans with no text between them, so `textContent` is "SoonMachine Learning". The e2e pattern `\s*` (`e2e/catalog-soon-journey.spec.ts`, in `soonCards`) accepts that.
   - The comment at line 166 promises "Soon, Machine Learning", which nothing delivers.
   - Fix: add a screen-reader-only ", " after the badge, and make the test require it.
   - Also, the comment at line 154 still says "the title and 'Soon'", in the old order.

5. **The redrawn Machine Learning icon has no recorded owner sign-off.**
   - Files: `brand/track-machine-learning.svg`, `src/ui/primitives/track-icon.tsx:98-108`.
   - The drawing is good. But `DESIGN.md:13` says the owner approved the mark, and he approved the earlier drawing.
   - Fix: list it under "Needs the owner" in the pull request description.

6. **One admin message still uses "soon" as a noun.**
   - File: `src/messages/admin.ts:640`.
   - It reads "Only a draft can show as soon."
   - Fix: "Only a draft can be marked Soon on the catalog. Publishing or archiving the course turns this off."
   - The disabled switch (published or archived course), which shows this text, has no screenshot either.

7. **The screenshots show "Sample course", not "Python basics".**
   - Screens: every `home-*` and `courses-*`.
   - The done-when asks for Python basics with the logo. The local seed's course reads "A sample course for the local and staging databases.", and a stranger would take it for a placeholder.
   - Fix: take the screens after importing `content/python-basics`, or say in the pull request description that the published card is the seed course.

Not a finding, for the owner: the admin course tree shows "Draft" for an announced course, so you cannot tell there which drafts are public.

**Checked and fine**
- The 3 unit test files pass: `track-icon.test.tsx`, `tokens-contrast.test.ts` and `catalog.test.tsx`, 182 tests.
- The logo's gradient colours in `tokens.css:49-52` match `brand/python-logo.svg`.
- Reduced motion turns the animation off.
- Only cards with `data-interactive` turn. Soon cards have no link, no hover and no focus.
- Arabic flips correctly at all three widths. At 375 the cards are laid out properly, not squeezed.
- No em dashes in the new messages. One accent only.

**What I did not check**
- e2e and axe, as instructed.
- `pnpm verify` and `pnpm test:db`.
- The animation itself. The hover screen is taken after it ends, so I relied on the CSS and the unit test.
- Reduced motion and the card's keyboard focus ring in a browser.
- The Delivery Gate report: the pull request description does not exist, so I could not check it line by line.
- I did not recompute the contrast figures myself. I relied on `tokens-contrast.test.ts` passing.

**Screenshots looked at**, all in `/Users/fahad/heap-fix/.claude/worktrees/wp114/docs/reports/screens/WP-11.4/`:
- home-1280.png, home-768.png, home-375.png
- home-ar-1280.png, home-ar-768.png, home-ar-375.png
- courses-1280.png, courses-768.png, courses-375.png
- courses-ar-1280.png, courses-ar-768.png, courses-ar-375.png
- python-card-hover-1280.png
- admin-course-show-as-soon-1280.png

## What was done

- MAJOR 1, motion against the spec: the implementer may not edit the spec (CLAUDE.md rule 11). The description records the choice under "Decisions taken without the owner" and asks for a `spec-change` to section 5.1 under "Needs the owner". DESIGN.md line 13 now says the shadow ellipse is not drawn.
- MAJOR 2, the "only soon courses" sentence: a sentence of its own, `catalog.courseList.onlySoon` ("No course is open yet. These courses are coming." / "لا توجد دورة متاحة بعد. هذه الدورات قادمة."). It has a catalog gallery state, `list-soon-only`, with an e2e check, axe, the keyboard walk, and screens `catalog-list-soon-only-{375,768,1280}.png`. The gallery is English only, as every development gallery is. The Arabic sentence is covered by the messages' style tests, not by a screen.
- MINOR 3, the snap back mid-turn: fixed. A started turn runs to its end (code review 2, MAJOR).
- MINOR 4, the spoken separator: a screen-reader-only `catalog.common.soonSeparator` (", " / "، ") between the badge and the title. The unit and e2e tests require it.
- MINOR 5, the redrawn icon: listed under "Needs the owner", and DESIGN.md line 13 says it waits for the owner's look.
- MINOR 6, "show as soon": now "Only a draft can be marked Soon on the catalog. Publishing or archiving the course turns this off." No screenshot of the disabled switch; J-15 asserts its state and text.
- MINOR 7, "Sample course": stated in the description (decision 10).
- The course tree showing "Draft" for an announced course: passed to the owner in the description.
