# Brand files

There is no brand kit for the first release (ADR-0031). The wordmark is live text in IBM Plex Sans, there is no illustration, and `DESIGN.md` holds every visual value.

The owner approved two marks on 2026-12-04 (`docs/spec/10-redesign-plan.md` section 0):

| File | What it is |
|---|---|
| `track-glyph.svg` | The track glyph on course cards: two square brackets with a curve between them, at the geometry in `docs/spec/10-redesign-plan.md` section 2. The brackets are `--code-ident` and the curve and its dot the track's color (`--track-python` here). |

The other approved mark, the amber square beside the wordmark, is a CSS square in `src/features/shell/components/site-shell.tsx` and has no file.

The interface draws the glyph inline, so its parts can move on hover. `src/ui/primitives/track-glyph.test.tsx` reads this file and fails when the interface's geometry differs from it. Change the glyph here first.

If the owner supplies another brand file later, such as a favicon or a logo, it goes here. A new ADR decides where it appears. The implementer never draws, generates, or edits a brand asset (`CLAUDE.md` rule 6).

Only add files you are allowed to self-host on a commercial site.
