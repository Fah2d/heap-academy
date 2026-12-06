# 10 Redesign, Arabic, and admin content (pre-launch)

Owner's brief (2026-12-04): a professional, simple design that does not read as AI-built; Arabic as a second site language; the admin adds and removes content himself without engineering; course cards with a per-track edge fade; restrained motion (typing hero, card hover, test ticks). Reference: the design canvas "Heap Academy — redesign concepts" (artboards: Home EN, Home AR, Courses, Card treatments, Lesson, Admin, Motion). Treatment A is the chosen card.

This file is the work package source for WP-10.x. Everything in `05-engineering-handbook.md` still holds except where section 9 replaces it: one package per branch, tests with the code, reviewers, no AI attribution, the owner merges. Where this file and an earlier spec disagree, this file wins.

## 0. Decisions already made

| Topic | Decision |
|---|---|
| Look | Dark only. Ground `#0F1115`, one amber accent, IBM Plex Sans / Mono / Sans Arabic, 1px borders, 6–8px radii, no shadows, no gradients except the card edge fade, no emoji, no illustrations. |
| Arabic | Full interface plus optional Arabic lesson content. English stays the default and unprefixed (`/courses/...`); Arabic lives under `/ar/...`. Western digits everywhere. Code, program output, and test expectations are never translated. |
| Cards | Treatment A: per-track tint fading out by 60% of the card width, under 25% opacity. Track and level become course fields. |
| Motion | CSS and small state only. No GIF, Lottie, or Rive. Everything off under `prefers-reduced-motion`. Hero typing plays once per page load, then the editor is a normal editor. |
| Admin | Archive, never hard-delete from the interface. Drag to reorder. Language tabs per lesson. One "Save and publish" that validates first. |
| Order | WP-10.1 → WP-10.3 → (WP-10.2 ∥ WP-10.4). 10.2 and 10.4 run in separate worktrees. |
| Supersedes | ADR-0016 (English only). Record ADR-0035 "Two interface languages, Arabic content optional per lesson" in WP-10.1. |
| Brand assets | Owner-approved on 2026-12-04 for `CLAUDE.md` rule 6: the amber square mark (the current wordmark mark) and the track glyph (two square brackets with a curve between them, geometry in section 2). Store the glyph as `brand/track-glyph.svg` in WP-10.2 and import it from there. No other illustration, icon set, or mascot is created. |
| Placeholders | `CLAUDE.md` rule 3 holds: no "Next course" or "Coming soon" cards. The catalog shows published courses only; the grid simply has fewer cells. |

## 1. Design tokens (the single source)

Written once in WP-10.1 as `src/ui/tokens.css` (CSS custom properties) and mirrored into the Tailwind theme so classes and inline styles read the same values. No raw hex anywhere outside this file; the `static` check enforces it (section 7).

### 1.1 Color

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0F1115` | Page ground |
| `--bg-deep` | `#0B0D10` | Editor pane, admin sidebar |
| `--surface` | `#13161B` | Cards, editor chrome, inputs |
| `--surface-2` | `#171A20` | Selected row |
| `--surface-3` | `#1E222A` | Selected pill, active tree item |
| `--border` | `#22262E` | Section dividers, table rows |
| `--border-strong` | `#2A2F38` | Card and input borders |
| `--border-hover` | `#3A404B` | Card hover, breadcrumb separators |
| `--border-control` | `#30353F` | Secondary button border |
| `--border-field` | `#656D7B` | Text field and select border, 3:1 on every surface (WP-10.1, WCAG 1.4.11) |
| `--text` | `#E8EAEE` | Body |
| `--text-2` | `#C9CED6` | Lesson prose |
| `--text-muted` | `#B9BFC9` | Nav links, secondary buttons |
| `--text-dim` | `#9AA1AD` | Descriptions, labels |
| `--text-faint` | `#838B98` | Meta (counts, captions). Minimum for text under 24px. (WP-10.1: `#7F8794` measured 4.40 on `--surface-3`.) |
| `--text-ghost` | `#5F6775` | Line numbers, decorative only; never for readable text under 24px (fails 4.5:1) |
| `--accent` | `#E0A526` | Primary action, current-step markers, caret |
| `--accent-fg` | `#0F1115` | Text on accent |
| `--success` | `#7CC8A1` | Passed test, published |
| `--success-border` | `#2B4A3A` | Level badge border |
| `--danger` | `#E07A5F` | Failed test, errors |
| `--warn` | `#D9B36B` | Draft dot, admin badge |
| `--track-python` | `#3776AB` | Python card tint and glyph |
| `--code-string` | `#D9B36B` | Syntax: strings |
| `--code-keyword` | `#C98AE0` | Syntax: keywords |
| `--code-ident` | `#8A93A3` | Syntax: identifiers |
| `--code-builtin` | `var(--accent)` | Syntax: builtins |

Verify every text/background pair with the antislop-human contrast checker; adjust a value (and this table) if a pair used for readable text falls under 4.5:1.

Card fade: `background: linear-gradient(90deg, rgb(from var(--track-X) r g b / 0.18) 0%, transparent 60%), var(--surface)`. In RTL the angle is `270deg`; implement with one logical helper class, not two hand-written rules per card.

### 1.2 Type

- Families via `next/font/google`, self-hosted by the build (no runtime request to Google, so the CSP is unchanged): `IBM Plex Sans` 400/500/600, `IBM Plex Mono` 400/500, `IBM Plex Sans Arabic` 400/500/600. The Arabic family is loaded only on `/ar` routes.
- Scale (px): 12, 13, 14, 15, 16, 17, 18, 24, 26, 36, 52. Body 16/1.5. Display 52/1.1 with `letter-spacing: -0.02em`; Arabic display 48/1.3 with no letter-spacing; Arabic body line-height 1.7. Headings 600, body 400, labels and buttons 500.
- Mono: 14/1.7 in editors, 13/1.6 in output and test tables, 12 in admin previews.

### 1.3 Space, shape, layout

- 4px base. Container `max-width: 1120px; padding-inline: 32px` (16px under 640px).
- Radii: 4 (controls, small chips), 6 (buttons, inputs, editor inner boxes), 8 (cards, panels), 999 (filter pills).
- Borders 1px. No `box-shadow` anywhere. No `backdrop-filter`.
- Logical properties only (`margin-inline-start`, `padding-inline`, `inset-inline-end`, `text-align: start`).
- Touch targets 44px minimum on phones.

### 1.4 Primitives (`src/ui`)

Each is a React Aria Component or a plain element with the token styles, exported from `src/ui/index.ts`, with a Vitest component test for states and roles.

`Container`, `PageHeader` (title, lede, optional action), `Button` (primary / secondary / ghost; sm 13px / md 14–15px; an icon-only form that must be named from the message catalog, `13-lesson-declutter-plan.md` section 2.2), `Card` (plain, or `track` prop for the fade and glyph), `Input`, `Textarea`, `Select`, `Field` (label + control + help + error), `Tabs` (underline style, `--text-2` indicator, `13-lesson-declutter-plan.md` section 2.6), `Tooltip` (`13-lesson-declutter-plan.md` section 2.4: shown on hover and on focus, closed by Escape; it describes its control and never names it), `Pill` (filter), `ProgressBar` (4px, accent, eased width), `Badge` (level, status), `CodeBlock` (server-highlighted), `Breadcrumb`, `EmptyState`, `Notice` (muted box, no icon), `LanguageSwitch`, `ConfirmDialog`.

Delete every component or style in `src/ui` that these replace. Nothing old stays next to the new.

## 2. Motion (built in WP-10.2)

| Where | Behavior | Implementation |
|---|---|---|
| Home hero editor | On first view, the starter program is typed into the real editor at ~45ms per character, Run highlights, the program runs for real, output appears as it streams. Plays once per page load. Any focus, click, or key in the editor stops the typing and leaves the editor editable with the full program. | Client component wrapping the existing home editor. Progressive document dispatch; `IntersectionObserver` to start; timers cleared on unmount. If the runtime is not ready when typing ends, the Run uses the existing remembered-intent path (`02-architecture.md` 5.7). No canned output. |
| Course card hover | Border lifts to `--border-hover`; the track glyph's curve draws itself (stroke-dashoffset 140→0 over 0.9s, ease-out); the bracket strokes sway ±3px over 1.6s, opposite directions. | CSS in the `Card` primitive. Glyph: 56×56 viewBox, stroke 2.5, round caps; left bracket `M16 10 H10 V46 H16`, right bracket `M40 10 H46 V46 H40` (both `--code-ident`), curve `M14 36 C20 36 20 20 28 20 S36 36 42 36` plus a 1.6r dot at (42,36) in `--track-<track>`. |
| Check results | Rows appear one per 380ms with a 6px rise and fade; the progress bar animates width over 0.5s; the summary line appears after the last row. | State in the workspace results component; a `rise` keyframe. The runtime statechart is untouched; this is presentation of results that already arrived. |
| Lesson complete | The completion card slides up 8px and fades in over 250ms. | CSS. |
| Caret | 1s blink, `steps(1)`, accent color, hero only. | CSS. |

`@media (prefers-reduced-motion: reduce)` sets every animation to `none` and makes the typing instant. A component test removes the capability (`matchMedia` mock) and asserts the instant path (handbook 8.2).

Nothing else moves. No parallax, no background effects, no scroll-triggered reveals.

## 3. Screens (WP-10.2)

Structure follows the canvas artboard of the same name. Every screen in both languages. Screenshots at 375, 768, 1280 into `docs/reports/screens/wp-10.2/<screen>-<locale>-<width>.png`.

| Screen | Route | Structure |
|---|---|---|
| Home | `/`, `/ar` | Header (mark + wordmark, Courses, language switch, Sign in). Hero: eyebrow, 52px headline, 18px lede, primary + secondary button, "Free. No account needed to start." line; the live editor on the inline-end side. Courses section: 3-column grid of `Card track`, published courses only. "How a lesson works": three numbered columns (01 Read / 02 Write and run / 03 Check). Footer (Privacy, Terms). |
| Courses | `/courses`, `/ar/courses` | PageHeader, filter pills (All + one per track present, hidden when only one track exists), 3-column card grid with level badge, lesson count, and a progress bar when the learner has progress; "Continue where you left off" panel when a current lesson exists. |
| Course | `/courses/[slug]` | PageHeader with summary and outcomes; chapter list with lesson rows (title, XP, done mark); current-lesson marker kept. |
| Lesson | `/courses/[slug]/[lesson]` | Header: breadcrumb (course / chapter · lesson n of m), progress fraction + 120px bar, Sign in. Two panes: instructions (max 520px, prose at `--text-2`, task box, hints as disclosure, prev/next) and workspace (file tab, Reset / Run / Check, editor, results tabs Tests / Output / Input, four-column test table, summary line). Stacks under 900px: instructions, then workspace. Every existing workspace behavior (input strategies, phone symbol row, error explanations, near-miss messages) is kept. |
| Sign in | `/sign-in` | One card: email field, code step, Google button under it; in-app browser notice kept. |
| Profile | `/profile` | Display name, time zone, XP, streak, completions list, delete account. |
| Legal | `/privacy`, `/terms` | Prose at 680px max. Arabic routes show the English legal text inside a `dir="ltr"` block with a one-line Arabic notice, until the owner supplies an Arabic text. |
| Not found / error | — | EmptyState with one link home. |

Header: the language switch shows the other language's name in its own script ("عربي" on English pages, "English" on Arabic pages), keeps the current path, and sets the `NEXT_LOCALE` cookie.

## 4. Arabic (WP-10.1 plumbing, WP-10.3 content, WP-10.2 screens)

### 4.1 Routing and strings (WP-10.1)

- `next-intl` with `localePrefix: 'as-needed'`, locales `['en','ar']`, default `en`. App routes move under `src/app/[locale]/`. Existing English URLs do not change; `/ar/...` is added. Unknown locale → 404. Auth callback, API routes, and `/admin` stay outside the locale segment; the admin area is English only.
- The existing `proxy.ts` (nonce, session refresh, CSP) stays the outer layer and composes the next-intl middleware for locale resolution. It does no auth network work for a request that only needs a locale redirect, and it keeps failing open. One integration test proves a `/ar` request gets both the nonce policy header and the locale.
- `<html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>` in the locale layout. Font class per locale.
- Messages: `src/messages/en.json` and `src/messages/ar.json`, nested by screen. A type declaration makes `Messages = typeof en`, so a key missing from code fails types; `scripts/check-messages.mjs` fails `static` when `ar.json` lacks a key in `en.json` or has an extra one. Move every string now in `src/messages` into `en.json`.
- Arabic strings: formal Modern Standard Arabic, short sentences, no transliterated English where an Arabic term exists; product names (Heap Academy, Python) stay Latin. The implementer writes the first pass; the pull request description lists every string in a table (key, en, ar) for the owner to correct before merge.
- Numbers through `Intl.NumberFormat(locale, { numberingSystem: 'latn' })`. Dates through the existing clock helpers with the locale.
- The sign-in code email carries both languages, English first, in one short message.

### 4.2 Content in two languages (WP-10.3)

Migration `supabase/migrations/<timestamp after the latest>_arabic_content.sql`:

```sql
alter table courses  add column title_ar text, add column summary_ar text, add column outcomes_ar jsonb,
                     add column track text not null default 'python', add column level text not null default 'beginner';
alter table chapters add column title_ar text, add column summary_ar text;
alter table lessons  add column title_ar text, add column instructions_md_ar text, add column hints_ar jsonb;
-- the same size checks as the English columns; track in ('python'); level in ('beginner','intermediate','advanced')
```

- Each test case in `tests` gains optional `name_ar` and `hint_ar`; the schema in `src/grader` is updated and existing rows parse unchanged. These two fields are not gradable content: changing them does not move `gradable_changed_at` (update the trigger and test it).
- A lesson has Arabic content when `title_ar` and `instructions_md_ar` are both present. Partial Arabic is treated as missing. Each hint and test-case text falls back to English individually.
- Public queries in `src/content` take the locale and return fields already resolved (`title`, `instructions_md`, `hints`, test names, `hasTranslation`), English as the fallback. Pages never read `_ar` fields.
- On `/ar` a lesson without Arabic shows a one-line `Notice` above the instructions saying it is not translated yet and is shown in English. English prose inside an Arabic page sits in a `dir="ltr"` block.
- Export format version 2 includes every `_ar` field, `track`, and `level`; import accepts versions 1 and 2.
- Policies are unchanged (same tables). pgTAP tests cover the new checks and the trigger change. Seed data gets Arabic for the first three lessons so the e2e journey has real content.
- Content cache tags include the locale; every admin mutation invalidates both.

### 4.3 Right-to-left (checked in WP-10.2)

- Logical properties everywhere (lint). Direction-implying icons (prev/next arrows, breadcrumb separators) flip in RTL.
- `dir="ltr"` forced on: editor, output, test-table cells holding code or output, code blocks in prose, the hero editor, email inputs.
- Playwright journey J-14 "Arabic learner": opens `/ar`, switches language both ways with the path preserved, opens a translated lesson, runs and checks, sees Arabic test names, opens an untranslated lesson and sees the notice. Axe passes on each screen in `ar`.

## 5. Admin content management (WP-10.4)

Everything the Admin artboard shows. Server actions stay behind the wrapper; row level security stays the authority; the publish rule in `02-architecture.md` 7.2 is unchanged.

### 5.1 Layout

Two panes under the admin header (`Content` / `Learners`).

Left, the tree (`--bg-deep`, 300–340px, stacks on narrow screens):
- Courses with status badge; chapters numbered with lesson count; lessons with a status dot: green published, amber draft, grey archived (each dot also has a text label for screen readers and a visible label for draft/archived, so status is not color alone).
- `+ Course`, `+ Chapter` under each course, `+ Lesson` under each chapter: inline, each creates a draft with a default title and opens it.
- Drag to reorder lessons within a chapter, chapters within a course, and courses in the catalog (`@dnd-kit/core` + `@dnd-kit/sortable`; keyboard reorder works). Drop calls the existing `reorder` action; failure reverts and shows a `Notice`.
- A "Show archived" toggle at the bottom.

Right, the editor for the selected item:
- Header: breadcrumb, title, "Validated n min ago" or "Not validated since the last change", buttons Preview · Validate · Save and publish (Save draft when the status is draft).
- Tabs: `English` · `Arabic` (suffix "· missing" when 4.2's rule is not met) · `Code and tests` · `Settings`.
- English / Arabic tabs: Title, Instructions (Markdown textarea, mono), Hints (one per line), with the live learner preview beside them from `renderInstructionsPreview`. The Arabic tab renders its preview `dir="rtl"`.
- Code and tests: starter, solution, wrong answers, test cases (the existing editor, plus `name_ar` / `hint_ar` fields collapsed by default).
- Settings: slug, XP, status, chapter (move), Duplicate, Archive, Export JSON. Course settings add track, level, summary, outcomes, and their Arabic fields.

### 5.2 Actions

| Action | Rule |
|---|---|
| Save and publish | Runs validation in the browser; on pass calls `saveLesson` with the validation hash and status `published`; on fail saves nothing, stays on the page, and lists the failing rules. One click. |
| Save draft | `saveLesson` without status change. Allowed with invalid content. |
| Archive | `setLessonStatus('archived')` or `setCourseStatus('archived')`. A `ConfirmDialog` names what disappears from the site. A chapter is archived by archiving every lesson in it; an empty chapter can be deleted (existing rule). |
| Restore | Archived → draft. |
| Duplicate | New `duplicateLesson` action: copies every field into the same chapter at the end, slug gets `-copy` (then `-copy-2`, ...), status draft, `validated_at` null. |
| Delete | Only a draft lesson with no completions, from Settings, behind a `ConfirmDialog`; the foreign key already blocks the rest. Never offered for published or archived lessons. |
| Unsaved changes | Leaving a dirty editor asks first. The `save_lesson` conflict check (FR-ADM-10) surfaces as a notice that the lesson changed in another tab, with Reload. |

Each new or changed action has an integration test against local Supabase and a policy test proving that a learner and an `aal1` admin are refused.

### 5.3 Learners tab

Keep what exists (completion counts per lesson). Add a per-course total and a "last 7 days" column by extending `lesson_completion_counts()` with a window argument; admin-only inside the function, same security definer pattern, pinned search path, reviewed by `security-reviewer`.

## 6. Work packages

### WP-10.1 Foundation: tokens, primitives, locale plumbing

Depends on: `main`. Time box: 1 day. Branch `wp/10.1-foundation` from `main`.

1. `src/ui/tokens.css`, Tailwind theme mapping, `next/font` setup; build the primitives in 1.4 with component tests; move existing screens onto them; delete what they replace.
2. next-intl routing under `src/app/[locale]`, proxy composition, `html lang/dir`, message files, `scripts/check-messages.mjs`, `LanguageSwitch` in the existing header.
3. Lint: no hex literal outside `src/ui/tokens.css` in `src/app`, `src/features`, `src/ui`; no physical CSS (`stylelint-use-logical`, and an ESLint rule against physical Tailwind classes such as `ml-`, `pl-`, `left-`, `text-left`); no `box-shadow`. Wire all of them into `static`.
4. ADR-0035. Rewrite `DESIGN.md` from sections 0–3 of this file.
5. This package does not redesign page layouts; it ships the system under them. Pages may look plain but must be complete and pass every check.

Done when: `pnpm verify` green; every primitive has its states and roles tested; `/ar` serves the existing pages with `dir="rtl"` and Arabic strings; `check-messages` failing on a removed key is shown in the description; no hex literal outside `tokens.css`.

### WP-10.3 Content in two languages

Depends on: 10.1. Time box: half a day. Branch `wp/10.3-arabic-content` from `wp/10.1-foundation`.

Section 4.2 in full: migration, schema, trigger change, `src/content` by locale, export v2 / import v1+v2, seed Arabic for three lessons, pgTAP tests, cache tags by locale.

Done when: `pnpm verify` and `pnpm test:db` green; a lesson page on `/ar` shows Arabic for a seeded lesson and the notice for an unseeded one (screenshots); an export round-trips through import with every field equal (test).

### WP-10.2 Learner screens and motion

Depends on: 10.3. Time box: 2 days. Branch `wp/10.2-learner-screens` from `wp/10.3-arabic-content`, in its own worktree. No migrations.

Section 3 screen by screen: Home, Courses, Lesson, Course, Sign in, Profile, Legal, errors. Section 2 motion. `brand/track-glyph.svg`. J-14 added and existing journeys updated for the new structure. Screenshots at three widths in both languages, axe on each, antislop Delivery Gate report.

Done when: every screen exists in both languages with every state (loading, empty, error, and `03-experience.md` section 8); `pnpm verify` and `pnpm test:e2e` green on Chromium; the reduced-motion path is tested; the hero types once and becomes editable on interaction (test); Lighthouse performance on `/` measured and compared with the number in `docs/reports/launch-readiness.md` (paste both; a drop of more than 5 points is fixed before pushing).

### WP-10.4 Admin editor

Depends on: 10.3. Time box: 1.5 days. Branch `wp/10.4-admin-editor` from `wp/10.3-arabic-content`, in its own worktree. Owns any migration in this phase after 10.3.

Section 5 in full, using the same primitives. The dashboard is captured at 1280 px only.

Done when: J-15 "Admin edits content" passes, covering: create a course, add a chapter and two lessons, reorder by drag and by keyboard, fill Arabic for one lesson, publish with one click, see it on the public site in both languages, archive one, restore it, duplicate one, export the course; integration and policy tests for every action; `pnpm verify`, `pnpm test:db`, `pnpm test:e2e` green.

## 7. Checks added to `static`

- `scripts/check-messages.mjs`: key parity en ↔ ar.
- ESLint: no hex literal outside `src/ui/tokens.css`; no physical Tailwind direction classes.
- Stylelint: `color-no-hex` (except `tokens.css`), `stylelint-use-logical`, no `box-shadow`.

Changing these later is a spec change that needs the owner.

## 8. Out of scope now

Light theme; a third language; an Arabic admin area; per-account language (the cookie is enough); translating program output or test expectations; Rive/Lottie assets; marketing pages beyond the home page; search; course images.

## 9. Running unattended

The owner runs these packages in long unattended windows. For WP-10.x only, these rules replace the stop points in `05-engineering-handbook.md` 3.1, 3.4, and 12.3 and in the `work-package` skill:

- **Stacked branches.** A dependency that is pushed but not merged counts as ready. Branch names and bases are fixed in section 6.
- **No questions.** Where the handbook says stop and ask about an ambiguity, take the option you would recommend, record it in the description under "Decisions taken without the owner" (situation, options, choice, how to reverse), and continue.
- **Time boxes** are reported, not stopping points.
- **Three failed attempts** at one problem: record what was tried under "Blocked", leave the branch with `pnpm verify` passing and the blocked part absent (absent, not stubbed), and finish everything else.
- **Still stop** before anything irreversible or outside the repository: no push to `main`, no merge, no pull request, no production or staging command, no secret changes, no change to `.claude/settings.json`, hooks, CI workflows, or branch protection. If a step needs one of these, list it under "Needs the owner" and continue without it.
- **Pull requests** are opened by the owner's release process, not the implementer. Push the branch and write the description to `docs/reports/pull-requests/wp/10.x-<slug>.md` from the template, as earlier packages did, including the reviewer reports. They are merged in order 10.1, 10.3, 10.2, 10.4.
- **Before the final push**, rebase on the latest commit of the dependency branch (it may have moved) and re-run the package's checks.
- **Finished** means the branch is pushed with its description file committed. Then print `DONE` as the last line of output, alone.

## 10. Kickoff

Attended: `claude --dangerously-skip-permissions`, then `/work-package WP-10.1`, then 10.3, then 10.2 and 10.4 in two worktrees.

Unattended: the loop commands in `docs/runbooks/agent-loops.md`.
