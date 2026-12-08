# WP-14.3 code review

Reviewer: `code-reviewer`. One pass on `4131bd95..5010f561`: CHANGES REQUIRED, no BLOCKER, one MAJOR. Outcomes after each finding. The fixes are in `2474e832` and the captures in `bfd597b1`.

## MAJOR

1. **The community states have no Arabic captures or axe runs, and the workspace's community line had no Arabic test.** Plan section 5 asks for every 14.3 state in English and Arabic. The development pages that draw the community states (`/dev/links`, `/dev/workspace?links=`) sit outside the locale segment and draw English only.
   - Outcome: partly fixed, the rest recorded as a deviation for the owner. An Arabic unit test of the course-complete community line was added (`workspace.test.tsx`, "offers it in Arabic on an Arabic page"), beside the Arabic unit tests of the footer and the closing section. The Arabic states with no community link (the real `/ar` home page and footer) are captured and run through axe in `e2e/links-out-journey.spec.ts`. The Arabic states with a community link are not drawn: listed under "Deviations" and "Needs the owner" in the description.

## MINOR

2. **A new token, `--container-closing`, beyond plan section 0's one pair of row tokens.**
   - Outcome: kept, and named as a deviation in the description. Its value is now 46ch (design review m1), and DESIGN.md records it.
3. **On an empty catalog, the closing section promised a lesson that does not exist.**
   - Outcome: fixed. The section is absent with no lesson published; `catalog.test.tsx` holds it; 03-experience 5.1 says so.
4. **Noisy captures**: the home editor caught mid-typing; leftover journey courses in `home-*`.
   - Outcome: the editor is now captured after it stops typing (`[data-typing]` gone) in both specs. The leftover courses belong to the shared local stack and are not removed by this package; noted in the description.
5. **One gallery check selected links by the name it was meant to verify.**
   - Outcome: fixed. The check now takes the community link and the social list's links explicitly.

## NOTE

- The six decisions in the brief were judged sound: the `ExternalLink` forms and `name` union, the catalog's narrow import of `@/features/shell` with the font-loader stand-in, the closing link following the hero, the gallery's community host, the token (MINOR 2), and the host check living only in the test.
- The scroll after a pass takes the community line as the end of the block when there is no invitation (`tests-panel.tsx`, `lastElementChild`).
- The reviewer's own `pnpm verify` failed eight timing tests in files this branch does not touch, while the full e2e run loaded the machine; rerun alone the admin files passed 90/90. `pnpm verify` on a quiet machine is in the description.
