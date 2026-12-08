# WP-14.3 design review

Reviewer: `design-reviewer`. First pass on `4131bd95..3ca6cf61`: CHANGES REQUIRED, no BLOCKER, three MAJORs. Second pass on `4131bd95..bfd597b1`: APPROVE, on condition that the owner accepts the Arabic gap (M1) as a deviation and that the Delivery Gate report is checked against the captures. Outcomes after each finding.

## First pass

### MAJOR

1. **M1: the Arabic community states have no screenshots.** The footer's community link, "Join the community" and the course-complete community line have never been drawn in Arabic, because the development galleries draw English only.
   - Outcome: an Arabic unit test of the workspace line was added; the visual gap is a deviation in the description, with a step for the owner on the O-2 pull request's preview. Downgraded to MINOR in the second pass.
2. **M2: with nothing published, the closing section promised a first lesson that does not exist.**
   - Outcome: fixed in `2474e832`. The section is absent with no lesson published; two unit tests; 03-experience 5.1.
3. **M3: two primary links on the home page, and DESIGN.md not changed to allow it.** Judged acceptable on screen: both go to the same lesson, about 1,000 px apart.
   - Outcome: DESIGN.md 4.5's primary-button row names the case (spec-change).

### MINOR

1. **m1: the closing paragraph was about 77 characters wide, not 60** (`60ch` is sixty widths of the digit 0).
   - Outcome: `--container-closing: 46ch`, recorded in DESIGN.md. The second pass measured 58 characters on the first line.
2. **m2: the community line in the workspace used the footer's link style**, unlike the lesson's other ways on.
   - Outcome: a `muted` form of `ExternalLink` (underlined, `--text-muted`, 44 px), used there and listed in DESIGN.md.
3. **m3: below 640 px the footer's two groups ran together.**
   - Outcome: `gap-y-2` between the stacked groups.
4. **m4: the same three social links appear twice within about 150 px at 375 px.** Plan 3.2 and 3.3 ask for both.
   - Outcome: left for the owner.

### NOTE

- The external-link icon on links out was judged right; the "Follow Heap:" line and Arabic RTL ordering correct; the copy is the plan's, with two English claims for the owner under O-5.
- `gallery-links.ts` repeated the social addresses. Outcome: it now takes them from `SITE_LINKS`.

## Second pass

- M2, M3, m1, m2, m3 and the captures after typing: resolved.
- MINOR: M1 still has no Arabic screenshot; downgraded from MAJOR because the icon is already seen placed correctly in RTL, the strings are unit-tested, and the development pages are English by design. To be accepted by the owner in the description.
- MINOR: the Delivery Gate could not be checked, as the description did not exist yet.
- NOTE: m4 for the owner; at 375 px the footer's outbound group wraps "Instagram" onto a row of its own.
- NOTE: the `home-*` captures come from a local database holding leftover journey courses; the `links-*` captures show the same page with clean content.
- NOTE: no screenshot of the home page with no lesson published; the unit test covers it.
