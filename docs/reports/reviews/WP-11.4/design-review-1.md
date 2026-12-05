# WP-11.4 design review 1

Reviewer: design-reviewer, range 66171ba5..3d60f269, screens in docs/reports/screens/WP-11.4/.

**CHANGES REQUIRED**

antislop active: during (global preference).

No blockers. There are four major findings and four minor ones.

**MAJOR**

1. **The Python logo is upside down while hovered.** Screen: `python-card-hover-1280.png`. Code: `src/ui/card.css` (`.python-logo-turn`, `rotate: 180deg`). The gradients turn with the snakes, so after the half turn the yellow snake sits on top and the blue one below. For as long as the pointer or focus stays, the card shows a colour-swapped Python logo. Spec 5.1 says the logo "settles looking the same", and the comment in `card.css` says it "settles as a whole logo". The screenshot shows that is false, and the PSF policy allows only "unaltered" logos. Fix: the owner decides, through a `spec-change`. Option A, a full 360° turn, which ends identical. Option B, one 600 ms animation that turns 180° and comes back. Option C, the owner accepts the swap in writing.

2. **The screenshots are full of test leftovers and don't show the required state.** Screens: every `home-*` and `courses-*`. J-15 left "Content journey 33502" (published) and "Content journey 15137" (soon, Arabic "رحلة المحتوى"). The done-when asks for the Python course plus the two soon cards and nothing else. A stranger would read "Content journey 15137" as product content. Fix: take the shots from a freshly seeded database before J-15 runs, for example in `e2e/catalog-soon-journey.spec.ts` with its own reset.

3. **The admin screenshot is stale and shows wrong status text.** Screen: `admin-course-show-as-soon-1280.png`. Code: `src/features/admin/components/course-status.tsx`. The switch is on and "Details saved." is showing, yet Status still says "Only admins can see it, in the dashboard." That sentence is false for an announced draft. The file is dated 22:12:04. The fix that shows `statusExplainAnnounced` landed in 3d60f269 at 22:12:58 (product code inside a `test(e2e)` commit). Fix: capture it again and check that the screen shows the announced sentence.

4. **`DESIGN.md` still forbids what this package builds.** File: `DESIGN.md`, section 10. It still says "No 'Coming soon' or 'Next course' cards. The catalog shows published courses only" and "No mark beyond the two in section 1". Section 1 now names a Python logo and two icons, so the file contradicts itself and the screens break its own rule. Fix: update section 10 to allow announced-course soon cards only (spec 11 section 5.2) and the marks section 1 now lists.

**MINOR**

5. **The Soon badge moves around.** Screens: all catalog shots. Code: `src/features/catalog/components/course-cards.tsx` (`SoonCard`). The badge sits beside short titles ("Java") but drops under longer ones ("Content journey 15137"). On published cards the badge is above the title, so titles in the same row don't line up (row 1 at 1280). With RHYTHM 1, cards of one kind should share one structure. Fix: put "Soon" in the level badge's slot above the title, and keep it in the heading's accessible name, for example by putting the badge first inside the heading.

6. **The Machine Learning icon reads as a close "X".** Screens: every catalog shot. File: `brand/track-machine-learning.svg`. At 40 px in the top corner, the two crossing edges make a strong "X" where a close button usually sits. Fix: drop the crossing edges, for example a 2-3-1 layered graph, and get the owner's sign-off since he approved the mark.

7. **The admin wording is awkward.** File: `src/messages/admin.ts`. "Show as soon on the catalog" and "...on the catalog as soon." use "soon" as a noun, and the second reads as an unfinished "as soon as". Fix: "Show on the catalog, marked Soon" and "Everyone sees its title and summary on the catalog, marked Soon."

8. **One Arabic word can be misread.** Content: the Machine Learning `summary_ar` (seed and migration). In "استخدم Python لتعلّم البرنامج أن يكتشف…", "لتعلّم" reads first as "to learn", not "to teach", so the sentence misleads. Fix: "استخدم Python وعلّم البرنامج أن يكتشف الأنماط في البيانات ويتوقّع النتائج." Also, the new primitives are missing from `DESIGN.md` section 4.5: the Switch (amber when on) and the `soon` badge (`--border-hover`, `--text-muted`). Add a row for each.

**Checked and fine**

- Soon cards have no link, no hover, no focus and no motion.
- The fade is at half strength and flips in Arabic.
- The heading carries the title and "Soon" together.
- The new track colours meet their contrast targets.
- The switch's label is part of its target and it has a visible focus ring.
- Logical layout holds in Arabic at all three widths, and 375 is laid out properly in both languages.

**Not verified:** the Delivery Gate report. The package description (`docs/reports/pull-requests/wp/11.4-*.md`) hasn't been written, so I couldn't check it line by line against the screens.

**Screenshots looked at**, all in `/Users/fahad/heap-fix/.claude/worktrees/wp114/docs/reports/screens/WP-11.4/`:
- home-1280.png, home-768.png, home-375.png
- home-ar-1280.png, home-ar-768.png, home-ar-375.png
- courses-1280.png, courses-768.png, courses-375.png
- courses-ar-1280.png, courses-ar-768.png, courses-ar-375.png
- python-card-hover-1280.png
- admin-course-show-as-soon-1280.png
## What was done

- MAJOR 1, logo colour swap: the logo now turns 180 degrees and back in one animation, 600 ms each way (`src/ui/card.css`, `@keyframes python-logo-turn`). It never rests turned, so it always settles as drawn. The unit test and the e2e test (`getAnimations()`: name, 1200 ms, 180 degrees at 50%) cover it. Recorded as a decision in the pull request description.
- MAJOR 2, polluted screens: retaken on a fresh `supabase db reset` with the fetch cache cleared, running `catalog-soon-journey` alone, then J-15 alone.
- MAJOR 3, stale admin screen: retaken; it shows the switch on and the new status sentence.
- MAJOR 4, DESIGN.md section 10: the exceptions for the soon card and the turning logo are written there.
- MINOR 5, badge place: the Soon badge now stands first in the heading, where a published card's level is. The heading reads "Soon, Machine Learning".
- MINOR 6, ML icon: redrawn as a diamond graph, one node in, two in the middle, one out, with no crossing lines.
- MINOR 7, switch label: kept as the spec writes it ("Show as soon on the catalog"). The status sentence now says "It is marked Soon on the catalog".
- MINOR 8, Arabic "لتعلّم": now "وعلّم" in the migration and every fixture. DESIGN.md section 4.5 has rows for the Soon badge and the switch.
