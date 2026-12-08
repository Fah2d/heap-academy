# WP-14.1 design review

Reviewer: `design-reviewer`, on `06db90e0..7191496b`'s predecessor (`53f2e8ef`). Verdict: CHANGES REQUIRED. Outcomes after each finding.

## MAJOR

1. **The captures are not the shipped files.** `docs/reports/screens/WP-14.1/share-social-1200.png`, `share-apple-icon-180.png`, `share-favicon-32.png`, made by `e2e/share-gallery.spec.ts:29`, measure 1200×631, 180×181 and 32×33; the shipped files (`public/opengraph-image.png`, `src/app/apple-icon.png`, the PNG inside `src/app/favicon.ico`) measure 1200×630, 180×180 and 32×32, and their hashes differ. The favicon capture has an opaque ground; the shipped favicon has transparent corners. An element screenshot rounds outward by one pixel, as `scripts/capture-brand-images.mjs` already notes. Fix: put the shipped bytes in the folder, or clip as the script does.
   - Outcome: fixed in `7191496b`. The folder holds byte copies of the shipped files; the gallery spec asserts sizes and axe and saves no picture.

## MINOR

2. **Plan 1.1 no longer describes what ships** (`docs/spec/14-launch-gaps-plan.md:40-41`): the image ships in `public/` with no `.alt.txt` files. Fix: correct the table in the same spec-change pull request.
   - Outcome: fixed in `7191496b`, listed in the description as a proposal.
3. **Stale comment** (`src/proxy.ts:160-165`) said the social images are in `src/app`.
   - Outcome: fixed in `84034ef0`.
4. **The new tokens break a DESIGN.md rule without saying so** (`src/ui/tokens.css`, `share-*`, `apple-*`): DESIGN.md section 5 says tokens are in rem so text follows zoom; these are px, right for a photographed image, but usable by any component. Fix: one line in DESIGN.md.
   - Outcome: fixed in `7191496b`; `src/ui/share-tokens.test.ts` (from the code review) also holds them to `/dev/share`.
5. **The new Arabic string drops "with an editor"** (`workspace.metaDescription`). It matches plan 14 section 7 word for word and is otherwise clean (glossary, no cut-list word, no em dash, no diacritics, Python in Latin letters). The owner's call under O-5.
   - Outcome: listed in the description's Messages section.

## Checked, no finding

- Social image: `--bg`, the amber square mark and the live-text wordmark at 32 px 600 top start, the heading at 72 px 600 in `--text` on one line, the lede at 30 px in `--text-dim`, `heapacademy.dev` in mono `--text-faint` bottom start; nothing else. 36,717 bytes; og and twitter files byte-identical. Contrast on `--bg`: 15.69, 7.27, 5.50.
- Icons: `icon.svg` a single rect, `#e0a526`, `rx` 8 on 32 (the header's 4-in-16 ratio); Apple icon 180×180 with a 108 px mark, radius 27, on `#0F1115`; favicon one 32×32 PNG entry with transparent corners. No new mark.
- Head captures: all eight carry the og and twitter tags of plan 1.4, absolute image addresses, `en_US`/`ar_SA` each with the other as alternate, and the three icon links.
- Development page: strings in `shareGallery`, tokens only, h1 then h2.
- Outside this package: DESIGN.md revision 3 still reads "Signed: awaiting the owner".
