# Brand files

There is no brand kit for the first release (ADR-0031). The wordmark is live text in IBM Plex Sans, there is no illustration, and `DESIGN.md` holds every visual value.

The owner approved these marks (`docs/spec/10-redesign-plan.md` section 0, `docs/spec/11-arabic-and-catalog-plan.md` section 5):

| File | What it is |
|---|---|
| `python-logo.svg` | The Python logo, the two snakes with no wordmark, on Python course cards. See "The Python logo" below. |
| `track-machine-learning.svg` | The Machine Learning track's icon: a small node graph: one node in, two in the middle, one out, each middle node joined to both ends, with no line crossing another. Monoline, 2-unit stroke on the 56-unit grid, in `--track-machine-learning`. |
| `track-java.svg` | The Java track's icon: a cup with steam on a saucer. Monoline, 2-unit stroke on the 56-unit grid, in `--track-java`. It is not the Java or Oracle logo, and none is used. |

The other approved mark, the amber square beside the wordmark, is a CSS square in `src/features/shell/components/site-shell.tsx` and has no file.

The interface draws each mark inline (`src/ui/primitives/track-icon.tsx`), so the Python logo can turn on hover and the icons take the track's color token. `src/ui/primitives/track-icon.test.tsx` reads these files and fails when what the interface draws differs from them. Change a mark here first.

## The Python logo

- Source: the Devicon project, `icons/python/python-original.svg`, downloaded on 2026-12-05 from <https://raw.githubusercontent.com/devicons/devicon/master/icons/python/python-original.svg>. The file is saved byte for byte (SHA-256 `71493b4a732f0532b3a03a7a95da3ee11a65766367c8303b901ffbe7bf91a3a2`).
- It is the official mark. Compared with python.org's own "two snakes" SVG (linked from <https://www.python.org/community/logos/>): the same two snake shapes at another scale (every line of the first snake's outline is 1.0858 times Devicon's: `v 10.21875 h 26.8125 v 3.40625` against `v9.411 h24.693 v3.137`), and the same four gradient colors (blue `#5A9FD4` to `#306998`, yellow `#FFD43B` to `#FFE873`). Both files also carry the same grey shadow ellipse.
- Licence: the Devicon repository is under the MIT licence (Copyright (c) 2015 konpa). The logo itself is a trademark of the Python Software Foundation. Its trademark usage policy (<https://www.python.org/psf/trademarks/>) allows "the unaltered logos" to refer to the Python programming language, which is how the course cards use it.
- What the interface draws: the two snake paths and their two gradients exactly as in the file. The file's third element, a soft grey shadow ellipse under the snakes, is left out: it is not part of the two-snake mark, it would show as a grey smudge on the dark card, and it would break the mark's turn on hover. Nothing in the snakes is changed.
- Size: 40 px on a course card (`--spacing-glyph`). Its colors are tokens in `src/ui/tokens.css` (`--python-logo-*`), checked against the file by the test.

If the owner supplies another brand file later, such as a favicon or a logo, it goes here. A new ADR decides where it appears. The implementer never draws, generates, or edits a brand asset (`CLAUDE.md` rule 6), except the marks the owner approved in writing above.

Only add files you are allowed to self-host on a commercial site.
