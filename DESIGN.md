# DESIGN.md

The visual direction for Heap Academy. Revision 3 comes from the owner's redesign brief of 2026-12-04 (`docs/spec/10-redesign-plan.md` sections 0 to 3). The implementer wrote it in WP-10.1. Where it and `docs/spec/03-experience.md` section 10 differ, this file wins. Where it and the redesign plan differ, the plan wins. Two token values changed after measurement (section 4.3); the plan's table is corrected to match in the same pull request.

Design Read: *Reading this as: a coding practice tool for beginners arriving from short videos, in English and Arabic, in a formal, clean, professional style that does not read as machine-made, dial ENERGY 1 / RHYTHM 1 / MOTION 2.*

Dial: ENERGY 1 / RHYTHM 1 / MOTION 2

## 1. Identity

- The wordmark is the words "Heap Academy" set as live text in IBM Plex Sans 600.
- The owner approved two marks on 2026-12-04 (`CLAUDE.md` rule 6). One is the amber square mark beside the wordmark. The other was the track glyph, which WP-11.4 replaced.
- On 2026-12-05 the owner approved the track marks of `docs/spec/11-arabic-and-catalog-plan.md` section 5: the official Python logo (the two snakes, no wordmark, unaltered but for the source file's grey shadow ellipse, which is not drawn on the dark card) on Python course cards, and two monoline track icons, a small node graph for Machine Learning and a cup for Java. The Machine Learning icon was redrawn after that approval (a diamond graph with no crossing lines) and waits for the owner's look. They are in `brand/` with their sources (`brand/README.md`); the interface draws them inline (`src/ui/primitives/track-icon.tsx`) and a test compares them with the files. No Java or Oracle logo, and no other mark, icon set, mascot, or illustration is made.
- No illustrations anywhere: no empty-state art, no completion art, no not-found art.
- Favicon and app icons: the amber square mark alone, from the owner's plan of 2026-12-08 (`docs/spec/14-launch-gaps-plan.md` section 1.1): `src/app/icon.svg` full bleed with the header's corner ratio, a 32 px `favicon.ico`, and a 180 px `apple-icon.png` with the mark at 108 px on `--bg`.
- Social preview image: one 1200 by 630 image for every page and both languages, in English: `--bg`, the mark and the wordmark at the top start, the home page's heading at 72 px 600 in `--text`, its lede at 30 px in `--text-dim`, and `heapacademy.dev` in mono `--text-faint` at the bottom start. Nothing else. It and the icons are drawn on `/dev/share` with the tokens and photographed by `scripts/capture-brand-images.mjs`.

## 2. Character

Professional and simple. A tool that respects the learner's time. Hierarchy comes from type size, weight, and space. There is one accent, and decoration is absent.

- Every screen has one focal point. On the workspace it is the editor. On every other page it is the one primary action.
- Layouts are uniform and predictable (RHYTHM 1). Screens of the same kind share one structure.
- Identity motif: a typographic voice. IBM Plex Mono carries the structural labels: lesson numbers (`1.3`), test case names, console prompts. Plex Sans, or Plex Sans Arabic on Arabic pages, carries everything else.
- The current item in a vertical list has a 2 px amber `border-inline-start`, weight 600 text, and `aria-current`. The current header link has the same 2 px bar on its block-end edge. A selected tab has a 2 px `--text-2` bar there instead, so the lesson screen keeps amber for its actions (`docs/spec/13-lesson-declutter-plan.md` section 2.6). It is a border, not a background, so it still shows in forced-colors mode.

## 3. Theme and languages

- Dark only (ADR-0015). Components use the tokens of `src/ui/tokens.css` only, so a second theme stays a token file.
- Two interface languages, English and Arabic (ADR-0035). English pages are left to right; Arabic pages, under `/ar`, are right to left. Layout uses logical properties only, so one stylesheet serves both.
- Code, program output, test expectations, email fields, and the editor are always left to right and never translated.
- Digits are Western (0 to 9) in both languages.

## 4. Color

### 4.1 Tokens

`src/ui/tokens.css` is the only place a color value is written. Lint fails a hex literal anywhere else in `src/app`, `src/features`, and `src/ui`, and stylelint fails one in any other stylesheet. Tailwind reads the same values as `--color-<name>` (for example `bg-surface`, `text-text-dim`).

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0F1115` | Page ground |
| `--bg-deep` | `#0B0D10` | Editor pane, admin sidebar |
| `--surface` | `#13161B` | Cards, editor chrome, inputs |
| `--surface-2` | `#171A20` | Selected row, dialogs, hover on `--bg` |
| `--surface-3` | `#1E222A` | Selected pill, active tree item, the progress track, hover on `--surface-2` |
| `--border` | `#22262E` | Section dividers, table rows, disabled controls |
| `--border-strong` | `#2A2F38` | Card and panel borders |
| `--border-hover` | `#3A404B` | Card hover, breadcrumb separators |
| `--border-control` | `#30353F` | Secondary button border |
| `--border-field` | `#656D7B` | The boundary of a text field or select, and a selected pill |
| `--text` | `#E8EAEE` | Body, headings, the wordmark |
| `--text-2` | `#C9CED6` | Lesson prose |
| `--text-muted` | `#B9BFC9` | Nav links, secondary buttons |
| `--text-dim` | `#9AA1AD` | Descriptions, labels, field help |
| `--text-faint` | `#838B98` | Meta (counts, captions), placeholders, disabled text. The lowest color for readable text. |
| `--text-ghost` | `#5F6775` | Decoration only, such as line numbers away from the caret. Never readable text under 24 px. |
| `--accent` | `#E0A526` | Primary action, current-step markers, focus, progress, the caret |
| `--accent-hover` | `#EAB540` | Primary button on hover |
| `--accent-press` | `#C8921F` | Primary button while pressed |
| `--accent-fg` | `#0F1115` | Text on amber. Never white. |
| `--success` | `#7CC8A1` | A passed test, published |
| `--success-border` | `#2B4A3A` | The level badge's border |
| `--danger` | `#E07A5F` | A failed test, errors, an invalid field's border |
| `--warn` | `#D9B36B` | The draft dot, the admin badge |
| `--track-python` | `#3776AB` | The Python card tint |
| `--track-machine-learning` | `#7C5FC4` | The Machine Learning card tint and its icon |
| `--track-java` | `#B8652C` | The Java card tint and its icon |
| `--backdrop` | `rgb(0 0 0 / 0.6)` | Behind a dialog |

Amber is the single accent. It marks action, focus, progress, and the current item, and it is never decoration.

**The one exception: frame colours** (owner, 2026-12-09, `docs/spec/15-leaderboard-and-frames-plan.md` sections 0 and 3.2). Six colours drawn only as the ring around a learner's picture, never on text, a control, a surface or a border elsewhere. Amber is not one of them: amber is the focus ring. A ring is not an illustration and not a brand asset (owner decision for `CLAUDE.md` rule 6). Each measures 5.5 to 1 or more on the ground and the three surfaces a picture sits on; `src/ui/tokens-contrast.test.ts` holds each at 3 to 1 or more.

| Token | Value | `--bg` | `--surface` | `--surface-2` | `--surface-3` |
|---|---|---|---|---|---|
| `--frame-sky` | `#5AA7E0` | 7.23 | 6.94 | 6.67 | 6.10 |
| `--frame-mint` | `#5FC7A6` | 9.18 | 8.81 | 8.47 | 7.75 |
| `--frame-rose` | `#E58AA6` | 7.66 | 7.35 | 7.07 | 6.47 |
| `--frame-violet` | `#A48BE0` | 6.61 | 6.34 | 6.10 | 5.58 |
| `--frame-lime` | `#B5CC5A` | 10.57 | 10.14 | 9.75 | 8.92 |
| `--frame-silver` | `#C9CED6` | 11.95 | 11.47 | 11.02 | 10.08 |

Ratios computed from the token values with the WCAG 2 formula on 2026-12-09, the same formula the test uses.

Pass, fail, and warning always carry a word, and an icon where the plan gives one. Color is never the only signal.

Links in running text are underlined (`text-underline-offset: 0.15em`). On hover the underline thickens from 1 px to 2 px. Header links are `--text-muted` without an underline, and turn `--text` on hover.

A link that leaves the site (`ExternalLink`) opens a new tab with `rel="noopener noreferrer"`, ends with the external-link icon at 16 px, and its accessible name ends with "(opens in a new tab)". It has four forms: `inline` in running text, as any text link; `nav`, in the footer's and header's muted style with a 44 px target, also for the home page's "Follow Heap:" row; `muted`, underlined in `--text-muted` with a 44 px target, for a way on that is not the screen's next step, such as the community under the action once a course is complete; and `secondary`, a secondary button, such as the home page's "Join the community" beside its primary action. Links out are text: no brand logo (`docs/spec/14-launch-gaps-plan.md` section 3.1). The home page's closing paragraph is at most 60 characters wide, which in IBM Plex Sans at 16 px is `--container-closing`, 46ch.

### 4.2 The course card's fade

Treatment A: the track's color at 18% opacity at the card's inline start, gone by 60% of its width, over `--surface`. One rule in `src/ui/card.css` draws it. Its angle is the variable `--card-fade-angle`: 90deg, or 270deg under `[dir="rtl"]`. It is the only gradient on the site.

### 4.3 Measured contrast

Measured on 2026-12-04 from `src/ui/tokens.css` with the WCAG 2 formula. `src/ui/tokens-contrast.test.ts` recomputes every pair below on each test run and fails under 4.5 to 1 for text or 3 to 1 for a boundary. `.claude/skills/antislop-human/contrast-check.py` gives the same numbers: `#838B98` on `#1E222A` prints `ratio: 4.64:1`.

Two values differ from the plan's first draft. Both were changed because the draft value failed a WCAG threshold:

- `--text-faint`: the plan's `#7F8794` measured 4.40 on `--surface-3`, under 4.5. `#838B98` measures 4.64 there and passes on every surface.
- `--border-field` is new. A text field's boundary needs 3 to 1 against its surface (WCAG 1.4.11), and the plan's `--border-strong` measures 1.35 on `--surface`. `#656D7B` measures 3.06 or more on every surface.

Text on surfaces:

| Foreground | `--bg` `#0F1115` | `--bg-deep` `#0B0D10` | `--surface` `#13161B` | `--surface-2` `#171A20` | `--surface-3` `#1E222A` |
|---|---|---|---|---|---|
| `--text` `#E8EAEE` | 15.69 | 16.15 | 15.05 | 14.47 | 13.23 |
| `--text-2` `#C9CED6` | 11.95 | 12.31 | 11.47 | 11.02 | 10.08 |
| `--text-muted` `#B9BFC9` | 10.22 | 10.52 | 9.81 | 9.43 | 8.62 |
| `--text-dim` `#9AA1AD` | 7.27 | 7.48 | 6.97 | 6.70 | 6.13 |
| `--text-faint` `#838B98` | 5.50 | 5.66 | 5.28 | 5.07 | 4.64 |
| `--accent` `#E0A526` | 8.62 | 8.88 | 8.27 | 7.95 | 7.27 |
| `--success` `#7CC8A1` | 9.57 | 9.85 | 9.18 | 8.82 | 8.07 |
| `--danger` `#E07A5F` | 6.41 | 6.60 | 6.15 | 5.91 | 5.40 |
| `--warn` `#D9B36B` | 9.55 | 9.83 | 9.16 | 8.81 | 8.05 |

`--text-ghost` measures 2.80 to 3.41 on these surfaces, so it is never used for readable text.

Text on amber: `--accent-fg` on `--accent` 8.62, on `--accent-hover` 10.06, on `--accent-press` 6.83.

Boundaries, against the 3 to 1 rule:

| Element | Against | Ratio |
|---|---|---|
| Field border `--border-field` | `--bg`, `--bg-deep`, `--surface`, `--surface-2`, `--surface-3` | 3.62, 3.73, 3.48, 3.34, 3.06 |
| Focus ring `--focus` (`--accent`) | the five surfaces, then `--editor-selection` | 8.62, 8.88, 8.27, 7.95, 7.27, 6.48 |
| Progress fill `--accent` | track `--surface-3` | 7.27 |
| Bracket match `--editor-bracket-match` | `--bg-deep`, `--editor-selection` | 10.52, 7.68 |
| Invalid field `--danger` | `--bg` | 6.41 |
| Track color `--track-python` | `--surface` | 3.75 |
| Machine Learning icon `--track-machine-learning` | `--surface` | 3.70 |
| Java icon `--track-java` | `--surface` | 4.26 |

A soon card's fade is half the usual strength (`--card-fade-strength-soon`, 0.09). Where it is strongest, its title (`--text`), summary (`--text-dim`) and "Soon" badge (`--text-muted`) keep 4.5 to 1 on every track; `src/ui/tokens-contrast.test.ts` measures them. On a published card, at the fade's full strength, the title (`--text`), summary and lesson count (`--text-dim`), level badge (`--success`) and Start link (`--accent`) keep 4.5 to 1 on every track, measured by the same test. The lesson count is in `--text-dim`, not `--text-faint`: faint text measures 4.36 to 4.42 to 1 over the fade.

A secondary button's `--border-control` border (1.54 on `--bg`) is not its only cue: its words name it as a button. A disabled control is exempt from contrast rules and keeps a 1 px `--border` outline so its shape shows.

### 4.4 Syntax and the editor

The editor sits on `--bg-deep`. Comments are not italic, because Plex Mono italic is not shipped.

| Token | Value | On `--bg-deep` | On `--surface` | On `--editor-selection` `#262B35` | Applies to |
|---|---|---|---|---|---|
| `--code-text` | `#E8EAEE` | 16.15 | 15.05 | 11.79 | Operators, punctuation |
| `--code-keyword` | `#C98AE0` | 7.59 | 7.08 | 5.54 | `def`, `if`, `for`, `return`, `import` |
| `--code-string` | `#D9B36B` | 9.83 | 9.16 | 7.17 | Strings |
| `--code-ident` | `#8A93A3` | 6.28 | 5.86 | 4.59 | Names |
| `--code-number` | `#7CC8A1` | 9.85 | 9.18 | 7.19 | Numbers, `True`, `False`, `None` |
| `--code-function` | `#E8EAEE` | 16.15 | 15.05 | 11.79 | Function names |
| `--code-builtin` | `#E0A526` | 8.88 | 8.27 | 6.48 | Built-ins such as `print`, `input`, `len` |
| `--code-comment` | `#9AA1AD` | 7.48 | 6.97 | 5.46 | Comments |
| `--code-error` | `#E07A5F` | 6.60 | 6.15 | 4.81 | The error underline and gutter marker |

Editor chrome: the selection is `--editor-selection` `#262B35`, 1.37 against the editor. The caret is `--accent`, 2 px wide. Line numbers are `--text-faint`; the caret's line number is `--text`. A matching bracket gets a 1 px `--text-muted` outline. The caret's line has no background, so a selection stays readable; the gutter marks it.

### 4.5 Component states

Hover is one step above the surface a control sits on.

| Component | Rest | Hover | Press | Disabled | Other |
|---|---|---|---|---|---|
| Primary button | `--accent` fill, `--accent-fg` text | `--accent-hover` | `--accent-press`, 1 px down | No fill, 1 px `--border`, text `--text-faint` | One per screen. The home page's closing section repeats the hero's, to the same first lesson, as the page's last step (`docs/spec/14-launch-gaps-plan.md` section 3.3) |
| Secondary button | Transparent, `--border-control` border, `--text-muted` text | Text `--text`, one surface step up | `--surface-3`, 1 px down | As primary | Run (the lesson screen's only bordered button), Retry |
| Ghost button | Transparent, no border, `--text-muted` | Text `--text` | `--surface-3`, 1 px down | Text `--text-faint`, still no border | Low-emphasis actions beside a primary; the hint control |
| Icon-only button | A 44 px square, any variant, the icon only, named from the message catalog | As its variant | As its variant | As its variant | Reset in the editor's bar: ghost, its name also in a tooltip (`docs/spec/13-lesson-declutter-plan.md` section 2.2) |
| Destructive button | Transparent, `--danger` border and text | One surface step up | `--surface-3`, 1 px down | As primary | Delete my account, Archive. Never a red fill. |
| Text field, select | `--surface` fill, `--border-field` border, 16 px `--text`, placeholder `--text-faint`, 44 px tall | Border `--text-dim` | | `--bg` fill, `--border`, text `--text-faint` | Invalid: `--danger` border and a sentence below. Read-only: `--bg` fill, `--border`. |
| Card | `--surface`, 1 px `--border-strong`, 8 px radius | Border `--border-hover`, only on a card that is a link | | | `track` adds the fade of 4.2 |
| Pill (filter) | Transparent, `--border-strong`, `--text-muted`, fully round | Border `--border-hover`, text `--text` | | Text `--text-faint` | Selected: `--surface-3` fill, `--border-field`, text `--text` |
| Tabs | Text `--text-muted` | Text `--text` | | | Selected: text `--text`, 600, 2 px `--text-2` bar on the block-end edge (`docs/spec/13-lesson-declutter-plan.md` section 2.6) |
| Tooltip | `--surface-3`, 1 px `--border-strong`, 4 px radius, 12 px `--text`, 6 by 8 px padding, no shadow, no arrow, 6 px from its control | | | | On hover and keyboard focus; Escape closes it. Fades only, not under reduced motion. Describes its control (`aria-describedby`), never names it. A shortcut in it reads left to right. |
| Progress bar | Track `--surface-3`, fill `--accent`, 4 px tall | | | | Width eases over 500 ms; always with a text value |
| Badge | 1 px border, 4 px radius, 12 px text | | | | Level: `--success-border` and `--success`. Status: a dot and a word. Soon: `--border-hover` and `--text-muted`, in the level's place on a soon card. Tag: as Soon, a word that marks one item among like items, such as "You" on the viewer's own leaderboard row. |
| Switch | Track `--surface-3`, 1 px `--border-field`, thumb `--text-muted`, 44 px tall with its label | Border `--text-dim` | | `--bg` track, `--border`, thumb `--text-ghost`, label `--text-faint` | On: `--accent` track, `--accent-fg` thumb at the inline end. Focus ring on the track. |
| Avatar | A circle, 28 px in the header, 40 px in a leaderboard row (`row`, `--spacing-avatar-row`), or 96 px on the profile: the learner's own picture, or the first letter of their name, 600, `--text` on `--surface-3` | | | | The initial is the default picture (owner decision, `docs/spec/12-profile-picture-plan.md`), not an illustration. Placing a picture: a 192 px circle, 1 px `--border-field`, on `--surface-3`. Every picture has a fixed width and height. On a frame's card in the shop the avatar is 56 px (`shop`, `--spacing-avatar-shop`). **Frame:** where frames show (the header, the profile, every leaderboard row, the join dialog, the owner's table, the shop), the avatar keeps the room of a ring around the picture, worn or not, so pictures line up and putting a frame on moves nothing; the picture keeps its size. Ring and gap by size, as tokens (`--frame-ring-*`, `--frame-gap-*`): 28 and 40 px, 2 and 2; 56 px, 3 and 3; 96 px, 4 and 4. The ring is a border on a layer over the picture's box (`src/ui/frame.css`): one solid ring; two thin rings (a double border one pixel wider than the ring, which takes that pixel from the gap); twelve dashes (the ring cut by a mask of twelve equal turns with hard edges, the only use of a gradient function besides the card fade, and it never blends a colour); or two halves meeting at the corners on a straight, hard edge. The halves sit on logical sides, so on an Arabic page they trade sides with the layout (WP-15.3 decision, for the owner). An ID the code does not know draws no ring, and a box with no frame has no border at all, so forced colours draw nothing there. Under forced colours every ring is `CanvasText`. The ring has no text alternative: the name beside it or the card's words say it. The focus ring stays on the link around the avatar. |
| Notice | `--surface`, 1 px `--border-strong`, `--text-muted` text | | | | No icon. The kind is a word in `--text`, or `--danger` / `--success`. |
| Confirm dialog | `--surface-2`, 1 px `--border-strong`, 8 px radius, `--backdrop` behind | | | | An `alertdialog` |
| Leaderboard row | In one `--surface` panel with 1 px `--border-strong` and 8 px radius, a 1 px `--border` hairline between rows, each at least 56 px tall (`--spacing-leaderboard-row`): the place in tabular `--text-dim` (the first three `--text` at 600), the 40 px avatar, the name in a `bdi` cut with an ellipsis, the XP tabular at the inline end | | | | The viewer's own row: `--surface-2`, the 2 px amber current-item marker at the inline start, the Tag badge "You", `aria-current="true"`. No medals, crowns, cups or emoji (`docs/spec/15-leaderboard-and-frames-plan.md` section 2.3). |
| Test case state | Pass: `--success`, check icon, "Passed". Fail: `--danger`, error icon, "Failed". | | | | Not run: `--text-muted`, dash icon, "Not run" |

Focus: a 2 px `--focus` ring, offset 2 px, on every focusable element. Inside an overflow container (the console, the tests panel, the editor) the ring is inset so it is not clipped. Nothing else glows.

## 5. Type

- Families: IBM Plex Sans 400, 500, 600; IBM Plex Mono 400, 500; IBM Plex Sans Arabic 400, 500, 600 in the Arabic subset. All are self-hosted WOFF2 files from Fontsource, under the SIL Open Font License 1.1, with the license files beside them. Only Arabic pages load the Arabic family, and it is not preloaded. Each family has a metric-matched fallback so the swap does not shift layout.
- Weights: headings 600, body 400, labels and buttons 500. No uppercase labels with wide tracking.
- Arabic: body line height 1.7; display 48 px at 1.3 with no letter-spacing.
- XP, streak, and counts use `tabular-nums`.

Sizes in px for reading. The tokens are in rem, so text follows the browser's zoom.

The `share-*` and `apple-*` tokens are the exception: fixed px sizes of the photographed social image and Apple icon, used by `/dev/share` alone (`docs/spec/14-launch-gaps-plan.md` section 1). No product screen uses them.

| Token | Size / line height | Use |
|---|---|---|
| `--text-2xs` | 12 / 1.5 | Badges, admin previews |
| `--text-xs` | 13 / 1.5 | Meta, small buttons, field help |
| `--text-sm` | 14 / 1.5 | Labels, tabs, nav, buttons |
| `--text-md` | 15 / 1.5 | Descriptions, dialog text |
| `--text-base` | 16 / 1.5 | Body, inputs |
| `--text-prose` | 17 / 1.6 | Long prose outside the workspace |
| `--text-lesson` | 16 / 1.7 | Lesson instructions and hints (`docs/spec/13-lesson-declutter-plan.md` section 1.6) |
| `--text-lesson-title` | 22 / 1.3 | The first heading of a lesson's instructions |
| `--text-lg` | 18 / 1.5 | Ledes, dialog titles |
| `--text-xl` | 24 / 1.3 | Section headings |
| `--text-2xl` | 26 / 1.25 | Page headings |
| `--text-3xl` | 36 / 1.15 | Large headings |
| `--text-display` | 52 / 1.1, letter-spacing -0.02em | The home headline (Arabic: 48 / 1.3) |
| `--text-code` | 14 / 1.7 at 768 px and wider; 16 / 1.7 below | The editor |
| `--text-output` | 13 / 1.6 | Program output, test tables |

Lesson prose measure: 60 to 75 characters (`max-inline-size: 68ch`).

## 6. Space, shape, depth

- Space on a 4 px base: `--spacing-1` 4, `-2` 8, `-3` 12, `-4` 16, `-5` 24, `-6` 32, `-7` 48, `-8` 64 px.
- Lesson instructions (`docs/spec/13-lesson-declutter-plan.md` section 1): an example's panel is padded 14 by 18 px (`--spacing-example-block`, `--spacing-example-inline`), the task's panel 20 px (`--spacing-task`); 28 px between the lesson's groups (`--spacing-lesson-group`) and 40 px above the first (`--spacing-lesson-top`). These sit off the 4 px base on purpose: they are the values of the approved declutter canvas. A tooltip is padded 6 by 8 px (`--spacing-tooltip`, section 2.4 of the same plan).
- The page is 1120 px wide at most, with 32 px side padding, or 16 px under 640 px. Legal pages are 680 px wide at most.
- Touch targets are at least 44 by 44 px.
- Program output box: `--spacing-output` 20rem, the tallest a box of output grows before it scrolls (approved by the owner on 2026-11-24).
- Radii: 4 px for chips and badges, 6 px for buttons and inputs, 8 px for cards, panels, and dialogs, fully round for filter pills.
- Borders are 1 px. Depth comes from surface steps and borders. No `box-shadow` and no `backdrop-filter` anywhere; lint fails both.

## 7. Motion

MOTION 2: state changes, plus the few moments below. WP-10.2 builds the moments; WP-10.1 ships only the state changes.

- State changes: 120 to 160 ms, ease-out (`--motion-fast`, `--motion-base`). A pressed button moves 1 px down.
- Home hero: the starter program is typed into the real editor at about 45 ms per character, once per page load. Then it runs for real, with no canned output. Any focus, click, or key stops the typing and leaves the whole program editable.
- Course card hover or keyboard focus: the border turns `--border-hover`, and the Python logo turns 180 degrees over 600 ms, ease-in-out (`--motion-logo-turn`), about the point halfway between the snakes' eyes, then turns back over the next 600 ms, once. A turn that has started runs to its end even if the pointer or focus leaves, so the logo never snaps back. Half way round the snakes have traded places and colors, so the logo never rests there: it always settles as drawn. The drawing never changes. The logo is 40 px. Track icons: 56 by 56 viewBox, 2-unit stroke, round caps and joins, in the track's color, still.
- A soon card (an announced course) has no hover, no focus, and no motion.
- Check results: rows appear one every 380 ms with a 6 px rise and fade. The progress bar's width eases over 500 ms. The summary line appears after the last row.
- Lesson complete: the completion card rises 8 px and fades in over 250 ms.
- Caret: a 1 s blink, on the hero only.

Under `prefers-reduced-motion: reduce`, every animation and transition is off and the typing is instant. Nothing else moves: no parallax, no background effects, no scroll-triggered reveals, no GIF, Lottie, or Rive.

## 8. Icons

- IBM Carbon icons, Apache License 2.0, imported one by one, at 16 or 20 px in `currentColor`. Few, each naming a real action or state: Run, Stop, Check, Reset, pass, fail, menu, close, external link. A new icon needs a real action or state.
- An icon-only button gets its accessible name from the message catalog.
- The Google sign-in button uses Google's official "G" mark and dark button style, unaltered, as Google's branding rules require. It is a third-party mark, not a Heap asset.
- The links out to YouTube, TikTok and Instagram carry each network's mark before its name, from Simple Icons (CC0), unaltered and in one colour, the link's text colour, as the networks' guidelines allow for a monochrome icon beside a link to a profile. They are third-party marks, not Heap assets (owner, 2026-12-09).
- Direction-implying icons (previous, next, breadcrumb separators) flip on Arabic pages.

## 9. Distinct from IBM's own design system

IBM Plex and Carbon icons sit close to IBM's Carbon design system. The amber accent, the Plex Mono label motif, the 6 and 8 px radii, and the card fade keep it distinct. No square tabs with a filled selected tab, no 0-radius fields, no Carbon component styles.

## 10. Never

Everything in `docs/spec/03-experience.md` section 10.9, plus:

- No illustration, mascot, or generated imagery. No mark beyond those section 1 names.
- No emoji in the interface.
- No shadows, no gradients except the card fade, no `backdrop-filter`.
- No second accent color, and no amber used as decoration. The frame colours are the one named exception, and only as a ring (section 4.1).
- No frame that moves, glows, or fades between colours.
- No "Coming soon" or "Next course" cards, except a course the owner announces from the dashboard: it shows after the published courses as a soon card, with its title, summary and a "Soon" badge, and leads nowhere (`docs/spec/11-arabic-and-catalog-plan.md` section 5.2). Nothing else is a placeholder.

## 11. Signature

Revisions 1 and 2 were signed by Fahad on 2026-11-15.

Revision 3, the redesign: the palette, type, Arabic, radii, motion, and states above, written in WP-10.1 from the owner's brief of 2026-12-04 (`docs/spec/10-redesign-plan.md` sections 0 to 3). It includes two measured changes to the plan's values (section 4.3).

Signed: awaiting the owner (listed under "Needs the owner" in the WP-10.1 description).
