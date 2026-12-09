# 14 Launch gaps

Owner's brief (2026-12-08): a review of the live site before launch found five gaps. This file closes them: four in code (three work packages) and one that only the owner can do (section 4).

What was measured on the live site (`https://heapacademy.dev`, signed in and signed out, English and Arabic, at 390, 1024 and 1440 wide):

1. The profile has no "Delete my account", while `/privacy` and `/terms` both say a learner can delete the account there. Cause: the three deletion variables are not set in production (`docs/runbooks/infrastructure-setup.md` section 5 step 3).
2. `/favicon.ico`, `/icon.svg`, `/apple-icon.png` and `/opengraph-image` answer 404 with the not-found page. No page carries an `og:` or `twitter:` tag or an icon link. The sitemap lists 5 addresses and no lesson. Every lesson page has the site's description as its own.
3. After a pass at 1024×768 and at 1440×900, the output panel is 184 px high and its content is 252 px (one test) or more, so the "Next lesson" action is cut off below the panel's edge. Below 768 px it is fully visible.
4. The last lesson of the course (`return-a-value`) has no next lesson, so after a pass the completion block offers no action at all. Nothing anywhere says a course is finished.
5. No page links to anything outside the site. The footer holds Privacy and Terms only, and the home page ends after "How a lesson works".

This file is the source for WP-14.1, WP-14.2 and WP-14.3. Everything in `05-engineering-handbook.md` holds except where section 10 replaces it. Where this file and an earlier spec disagree, this file wins, and the package that makes the change edits the earlier spec in the same pull request (section 9). Arabic strings follow `11-arabic-and-catalog-plan.md` section 2.

## 0. Decisions already made

| Topic | Decision |
|---|---|
| Tokens | No token value changes. One new pair of grid-row tokens (section 2.1). |
| Images | Static files in `src/app/`, captured from a development page drawn with the tokens. No image is generated on a request. No new dependency. |
| Social image | One image for every page and both languages, in English. The product name is Latin, and Arabic shaping inside a captured image is a risk that buys nothing here. |
| Course ending | Words and one action in the existing completion block. No certificate (`00-charter.md` section 4), no badge, no new screen, no new animation. |
| Deciding "course complete" | From the same completions the header's fraction uses, on the device and in the account alike. No database change. |
| Links out | Text links, opened in a new tab, each social one with its network's mark before its name (owner, 2026-12-09; WP-14.4): the Simple Icons mark, unaltered, in the link's text colour. No embeds, no tracking parameters. A destination that is not set renders nothing. |
| Community link | Not set in this plan. The owner gives the address (section 4, O-2). Until then every place that would show it shows nothing. |
| Not touched | The runtime, the grader, the statechart, the admin area, the database, the security policy headers, sign-in, the profile. No migration. |
| Order | WP-14.1 → WP-14.2 → WP-14.3, stacked, one after the other. All three edit the message catalogs. |

## 1. Icons, social preview, search metadata (WP-14.1)

### 1.1 Files

In `src/app/`, by the Next.js file conventions (check the current documentation for the exact names and sizes before adding them):

| File | What |
|---|---|
| `icon.svg` | The header's mark, the same shape and colour. A static SVG may hold the colour as a literal; say so beside the lint rule's scope in the description. |
| `favicon.ico` | One 32×32 entry of the same mark, for clients that ask for this address without reading the page. |
| `apple-icon.png` | 180×180: the mark on the `--bg` ground, with the padding the platform expects. |
| `opengraph-image.png` | 1200×630, under 300 KB. In `public/`, not `src/app/`, with its alt text set by the metadata helper of section 1.4 (WP-14.1 decision 1: the `src/app` convention with `.alt.txt` files, measured on a Next.js 16.5 build, gave no alt tag and tagged the pages that are not indexed). |
| `twitter-image.png` | The same image and words, in `public/` too. |

The social image: `--bg` ground; the mark and the wordmark "Heap Academy" at the top start corner; the home page's heading (`catalog.home.heading`, English) at 72 px, weight 600, `--text`; the home page's lede under it at 30 px, `--text-dim`; `heapacademy.dev` in mono at the bottom start corner, `--text-faint`. Nothing else: no editor picture, no gradient, no illustration. The alt text is the home page's title.

### 1.2 How the files are made

- A development-only page under `src/app/dev/` draws the social image and the icons at their exact sizes with the tokens and the site's fonts, so no hex and no font file is repeated. It is served under the same rule as the other `/dev` pages, never in production.
- `scripts/capture-brand-images.mjs` opens that page with Playwright against a local server and writes the PNG files and the `.ico` (an ICO file can carry one PNG entry; write its header by hand, no package). The script is run by hand and its output is committed. It is not part of the build or of `verify`.
- The description says how to run it again after a brand change.

### 1.3 The proxy

Today these addresses reach the locale routing and get the not-found page. Each file address above must answer 200 with its image content type, no redirect, with and without the `NEXT_LOCALE=ar` cookie, and under `/ar/...` nothing new is served. Prefer the narrowest change to `src/proxy.ts`; the security headers on pages must not change (`06-security-privacy.md` section 5). An integration test covers every address.

### 1.4 Tags on every public page

Every public page (home, course list, course, lesson, privacy, terms), in both languages, carries:

- `og:title` and `og:description`, equal to the page's own title and description;
- `og:url`, the page's canonical address; `og:site_name`; `og:type` `website`; `og:locale` (`en_US` or `ar_SA`) with the other as `og:locale:alternate`;
- `og:image` with its width, height and alt, an absolute address on `SITE_ORIGIN`;
- `twitter:card` `summary_large_image` and `twitter:image`;
- the icon links.

One helper beside `alternates()` in `src/features/catalog/server/metadata.ts` builds the shared part, so a page cannot set a title without its `og:title`. Next.js merges a page's `openGraph` over the layout's without combining them: read the current documentation on how file-based images merge with page-level fields, and let the test, not the reading, decide.

Sign-in, profile, admin, development and not-found pages stay out of indexing as today. They get the icons and nothing else new.

### 1.5 Lesson descriptions

A lesson page's description is the first paragraph of its instructions as plain text (Markdown removed, inline code kept as its text), cut at a word boundary to 155 characters at most. On `/ar` it comes from the Arabic instructions when the lesson has them. A lesson whose instructions start with no paragraph falls back to a new message (section 7). The extraction is a pure function with unit tests: a plain paragraph, a paragraph with inline code and bold, a heading first, a code block first, a long paragraph, an empty document.

### 1.6 Sitemap

`catalogSitemap()` adds the address of every published lesson of every open course (not announced ones). Each entry names its English and Arabic addresses as language alternates. `robots.ts` is unchanged.

## 2. Completion block (WP-14.2)

In `src/features/workspace/components/workspace.tsx` and `tests-panel.tsx`. The statechart, the events and the live regions stay as they are.

### 2.1 The action after a pass is always in view

From 768 px:

- When a check ends with every test passed, the workspace root's `data-output` becomes `passed`. It selects a new pair of row tokens beside the existing ones in `src/ui/tokens.css`, in which the editor and the output share the height equally: `minmax(var(--workspace-editor-floor), 1fr) auto minmax(var(--workspace-output-floor), 1fr)`, and its `-titled` form for the preview layout. It stays until the page is left, as `expanded` does (13 section 2.5). The change is not animated.
- When the completion block has rendered, the panel scrolls, at once, so that the end of the block is in view: the last of the action, the course-ending line, the community line, or the guest invitation, whichever is last. Where the panel is too short for the whole block, the action wins over the summary line and the test rows.
- Keyboard focus and the announcements do not change.

Below 768 px nothing changes: the Output view is a full view.

Done is measured, not judged: at 1024×768, 1280×800 and 1440×900, for a lesson with one test, with two, and with the most tests any published lesson has, after a pass and with no scroll by the learner, the action's box lies wholly inside the output panel's visible box. An e2e test asserts it from the two bounding boxes, in both languages.

### 2.2 The course ending

A pure function in `src/domain` decides what follows a pass, from the lesson's neighbours and the course's standing after this pass (`courseStanding`), with unit tests for every row:

| Case | The block shows, under the lesson-complete line |
|---|---|
| Lessons remain and a next lesson exists | The next-lesson action, as today. |
| Lessons remain and this is the last lesson in order | `lessonsLeft` and one primary action to the first lesson not yet completed, in course order (`catalog.common.action.continue`). |
| Every lesson of the course is completed | `courseComplete` and one primary action to the course page (`backToCourse`). No next-lesson action, wherever the lesson sits in the order. |
| Preview | As today. |

- The lesson-complete line and its XP wording are unchanged. The course-ending line is an `h3`-sized line in `--text`, not a second 24 px line.
- A guest gets the same block from the device's completions, and the guest invitation keeps its place at the end.
- The standing must be the one after this pass has been recorded. Say in the description how the block avoids showing "1 lesson left" for the lesson just passed.
- The completion announcement region adds the course-ending line to what it reads.

### 2.3 The course page and the cards

First capture what a learner with every lesson completed sees today on the course page, the course list, the home page and the profile, and put the captures in the description. Then:

- Course page: where the "Go to your next lesson" action is, a completed course shows `courseCompleteShort` with the pass mark in `--success`, and the action becomes a `secondary` link to the first lesson (`catalog.common.action.review`).
- Course cards (home and course list): a completed course's link reads `catalog.common.action.review`. The "Continue where you left off" panel is not shown for a course with nothing left.
- Profile: no change.

## 3. Links out (WP-14.3)

### 3.1 One source

`src/features/shell/site-links.ts` exports the destinations. Each is an `https` address or `null`:

| Key | Value |
|---|---|
| `community` | `null` (O-2) |
| `youtube` | `https://www.youtube.com/@heap_dev` |
| `tiktok` | `https://www.tiktok.com/@heap.dev` |
| `instagram` | `https://www.instagram.com/heap.dev` |

A unit test holds every non-null value to `https` and to this host list: `www.youtube.com`, `www.tiktok.com`, `www.instagram.com`, `www.skool.com`, `join.heapacademy.dev`. Adding a host is a change to that test, in the same pull request, by the owner's word.

An outbound link opens in a new tab with `rel="noopener noreferrer"`, and its accessible name ends with the new-tab message. If the `Link` primitive has no form for this, add one and cover it in the primitive's tests. The security policy needs no change for a navigation; confirm it on the preview and say so.

### 3.2 Footer

- Start side: Privacy, Terms, as today.
- End side: the destinations that are set, in the order community, YouTube, TikTok, Instagram, as text links in the same `nav` style, inside a `nav` named by `shell.footer.follow`.
- Below 640 px the two groups stack. Every link keeps its 44 px target.
- The lesson workspace still has no footer (13 section 2.7).

### 3.3 Home page closing section

After "How a lesson works", one section:

- Heading `home.closing.heading`, body `home.closing.body` (16 px, `--text-dim`, 60 characters wide at most).
- A primary link to the first lesson (`catalog.common.action.begin`, or the learner's next lesson when progress exists, the same rule as the hero).
- When `community` is set, a secondary link `home.closing.community` beside it.
- Under them, one line: `home.closing.follow` followed by the social links that are set.

No picture, no card, no new motion.

### 3.4 After a course

In the course-complete case of section 2.2, when `community` is set, one line under the action: `workspace.courseCompleteCommunity` with the link. When it is not set, nothing.

## 4. What only the owner can do

| ID | Step |
|---|---|
| O-1 | Account deletion. Follow `docs/runbooks/infrastructure-setup.md` section 2 step 5 and section 5 step 3: create the production secret key, then set `SUPABASE_SECRET_KEY`, `DELETION_NOTICE_FROM` and `DELETION_NOTICE_TO` in Vercel Production, all three together, and deploy. Check with a second, non-admin account that the profile shows "Delete my account". Do not delete your own account while you are the only admin. |
| O-2 | Give the community address (the Skool community, or the waitlist at `join.heapacademy.dev` until it opens). It goes into `site-links.ts` in a one-line pull request. |
| O-3 | Confirm the three social addresses in section 3.1. |
| O-4 | Look at the social image and the icon on the preview. After the deploy, paste the site's address into WhatsApp, X and a TikTok bio and check the card. |
| O-5 | Read the Arabic strings in each description's table and correct them. |

No package may do any of these, set a secret, or run against staging or production.

## 5. States to build and capture

English and Arabic, at 375, 768 and 1280, into `docs/reports/screens/WP-14.x/`:

- 14.1: the social image and each icon at full size; the head of the home page, a course page and a lesson page as text (the tags), in both languages.
- 14.2: after a pass with the action in view at 1024×768, 1280×800 and 1440×900, for one, two and the most tests; the last lesson with lessons left; the pass that completes the course; a later pass on a completed course; the same three as a guest with the invitation; the course page, a course card and the course list for a completed course.
- 14.3: the footer with every link, with none, and with the community link alone; the home closing section with and without the community link; the course-complete block with and without it.

Look at every capture. Run axe on each state. At 320 px the page does not scroll sideways. Every control is at least 44 by 44 px.

## 6. Tests that must change, and how

Change a test only where this file changes the behaviour it describes, and say which lines of this file justify each change. Do not delete a test whose behaviour still exists.

- `src/app/indexing.test.ts`: every public page, both languages, has the tags of section 1.4, and the excluded pages do not.
- `src/features/catalog/server/sitemap.test.ts`: lessons and language alternates.
- New: the proxy integration test of section 1.3; the description extraction; the decision function of section 2.2; the `site-links` test.
- `workspace.test.tsx`, `workspace-output.test.tsx`: `data-output="passed"`, the scroll target, the three endings.
- `shell.test.tsx`, the home page's tests: the footer groups and the closing section with links set and not set.
- `src/messages`: both catalogs keep the same keys (`check-messages`), and `arabic-style.test.ts` passes on the new strings.
- e2e: the bounding-box test of section 2.1; a journey that passes the last lesson with lessons left, then completes the course (seeded data, a short course); the footer links' targets and `rel`. Find every journey that reads the footer or the completion block with a search before changing any.

## 7. New messages

Arabic is a first pass that the owner corrects (O-5).

| Key | English | Arabic |
|---|---|---|
| `workspace.metaDescription` | {lesson}: a short Python lesson in {course}, with an editor and tests in your browser. | {lesson}: درس Python قصير من {course}، تكتب كوده وتختبره في متصفحك. |
| `workspace.lessonsLeft` | {count, plural, one {# lesson} other {# lessons}} left in this course. | {count, plural, one {بقي درس واحد} two {بقي درسان} few {بقيت {count, number, latn} دروس} many {بقي {count, number, latn} درسًا} other {بقي {count, number, latn} درس}} في هذه الدورة. |
| `workspace.courseComplete` | Course complete. You finished all {total, number} lessons of {course}. | أكملت الدورة. أنهيت كل دروس {course}، وعددها {total, number, latn}. |
| `workspace.backToCourse` | Back to the course | ارجع إلى الدورة |
| `workspace.courseCompleteCommunity` | Share what you built and ask questions: | شارك ما كتبته واسأل ما تريد: |
| `catalog.coursePage.courseCompleteShort` | Course complete | أكملت الدورة |
| `shell.footer.follow` | Heap elsewhere | Heap في أماكن أخرى |
| `shell.footer.community` | Community | المجتمع |
| `shell.footer.youtube` | YouTube | YouTube |
| `shell.footer.tiktok` | TikTok | TikTok |
| `shell.footer.instagram` | Instagram | Instagram |
| `shell.newTab` | {label} (opens in a new tab) | {label} (يفتح في تبويب جديد) |
| `catalog.home.closing.heading` | Start with one line of code. | ابدأ بسطر كود واحد. |
| `catalog.home.closing.body` | The first lesson takes a few minutes. Heap Academy is made by Heap, the short videos that explain tech in plain words. | الدرس الأول يأخذ دقائق. Heap Academy من فريق Heap، صاحب الفيديوهات القصيرة التي تشرح التقنية ببساطة. |
| `catalog.home.closing.community` | Join the community | انضم إلى المجتمع |
| `catalog.home.closing.follow` | Follow Heap: | تابع Heap: |

Each description lists every added, changed and removed string in a table (key, en, ar).

## 8. Work packages

### WP-14.1 Icons, social preview, search metadata

Depends on: `main` at or after the merge of #45. Branch `wp/14.1-share-metadata` from `origin/main`. Time box: half a day.

If this file is not on `main` yet, the first commit of the branch adds it and `docs/runbooks/agent-loops-14.sh`, copied unchanged from the `plan-14/` folder at the top of the owner's main checkout (section 10).

Section 1 in full, its message, its spec edits (section 9), and its share of sections 5 and 6.

Done when: each file address of section 1.1 answers 200 with its content type on the local build, with and without the Arabic cookie (output pasted); every public page in both languages carries every tag of section 1.4 and `indexing.test.ts` proves it; a lesson page's description is its own; the sitemap lists every published lesson with both language addresses; the security headers of a page are byte-for-byte what they were, apart from the nonce (diff pasted); `pnpm verify`, `pnpm build` with `check-static`, and `pnpm test:e2e` pass; the captures exist and were looked at.

### WP-14.2 Completion block

Depends on: 14.1. Branch `wp/14.2-completion` from `wp/14.1-share-metadata`. Time box: one day.

Section 2 in full, its messages, its spec edits, and its share of sections 5 and 6.

Done when: the bounding-box test of section 2.1 passes at the three sizes, for the three test counts, in both languages; the decision function has a unit test per row of the table in section 2.2; passing the last lesson with lessons left offers the first unfinished lesson, and the pass that completes the course offers the course page, as an account and as a guest; the course page, the cards and the course list show the completed state of section 2.3; nothing in `src/runtime`, `src/grader` or the statechart changed (`git diff --stat` pasted); axe passes on every state; `pnpm verify` and `pnpm test:e2e` pass; the captures exist and were looked at.

### WP-14.3 Links out

Depends on: 14.2. Branch `wp/14.3-links-out` from `wp/14.2-completion`. Time box: half a day.

Section 3 in full, its messages, its spec edits, and its share of sections 5 and 6.

Done when: with `community` null, no page shows a community link or an empty space for one, and with it set in a test, the footer, the home closing section and the course-complete block show it; every outbound link has the new-tab name, `target` and `rel`; the `site-links` test refuses an `http` address and a host off the list; the lesson workspace has no footer; axe passes on every state; `pnpm verify` and `pnpm test:e2e` pass; the captures exist and were looked at.

## 9. Spec edits these packages make

Each pull request carries the `spec-change` note in its description and names the IDs. Where a new requirement is needed, take the next free ID in its family.

| Where | Change | Package |
|---|---|---|
| `01-requirements.md` FR-SEO-01 | Add: every public page carries the social preview tags and the site has its icons; a lesson's description comes from its instructions; lessons are in the sitemap with both language addresses. | 14.1 |
| `02-architecture.md`, the proxy section | The image file addresses and how the proxy treats them. | 14.1 |
| `01-requirements.md` FR-WSP family, `03-experience.md` section 6 | After a pass the action is in view without scrolling; the three endings of section 2.2. | 14.2 |
| `03-experience.md` section 5 | The completed state of the course page and the cards. | 14.2 |
| `13-lesson-declutter-plan.md` section 2.5 | A third output state, `passed`. | 14.2 |
| `01-requirements.md` FR-SYS-03, `03-experience.md` section 4 and 5.1 | The footer's second group; the home page's closing section. | 14.3 |
| `DESIGN.md` | The outbound form of `Link`. | 14.3 |

## 10. Running unattended

The rules of `11-arabic-and-catalog-plan.md` section 7 and `13-lesson-declutter-plan.md` section 8 apply, with these branches. In addition:

- A dependency that is pushed but not merged counts as ready.
- The owner's main checkout (`~/heap-fix`) is on an old branch with local changes. Leave it exactly as it is: no switch, no stash, no commit, no clean there. Each package works in its own Git worktree under `.claude/worktrees/` (`wp141`, `wp142`, `wp143`), set up the way the 13.x worktrees were.
- Until 14.1 is merged this file is not on `main`. A copy of it, and of the loop script, is in `~/heap-fix/plan-14/`, which Git does not track. WP-14.1 commits both from there as its first commit (`docs(spec): plan 14, launch gaps`), to `docs/spec/14-launch-gaps-plan.md` and `docs/runbooks/agent-loops-14.sh`, unchanged. 14.2 and 14.3 then read this file from their own branch.
- Packages run one after the other. They share one local Supabase stack and one dev-server port, and all three edit the message catalogs.
- Local checks need Node 24.
- Nothing in section 4 is done by a package. List what is due under "Needs the owner".
- The social addresses in section 3.1 and every Arabic string are the plan's, not verified facts: copy them as written and list them under "Needs the owner" to confirm.
- Write the descriptions to `docs/reports/pull-requests/wp/14.1-share-metadata.md`, `14.2-completion.md` and `14.3-links-out.md`.

Start, on the owner's Mac: `caffeinate -dims bash ~/heap-fix/plan-14/agent-loops-14.sh`

## 11. Out of scope

A certificate or badge; streak or XP in the lesson header; a lesson list inside the workspace; video in lessons; the size of the Python download; Arabic legal text; Arabic starter comments; a web app manifest; a separate social image per page or per language; an about page; a FAQ; outbound click counting; a guard against the only admin deleting their own account.
