# 11 Arabic everywhere, catalog cards, and the canary fix

Owner's brief (2026-12-05):
- The Python basics lessons must be in Arabic, as well as the course card (title, summary) and chapter names.
- The current Arabic wording reads badly. Nobody says "شيفرة"; use "كود". Rewrite every Arabic string to sound natural, and remove AI-sounding writing (rules in section 2).
- Replace the bracket-and-curve track glyph with the Python logo, with motion where it fits.
- Add two more course cards, Machine Learning and Java, marked "soon" and not clickable.

This file is the source for WP-11.1 to WP-11.4. Everything in `05-engineering-handbook.md` holds except where section 7 replaces it. Where this file and an earlier spec disagree, this file wins. These owner decisions override `CLAUDE.md` rules 3 and 6 for the items named here only:

| Rule | Override (owner, 2026-12-05) |
|---|---|
| 3 (no "coming soon") | Courses the admin marks as announced show as "soon" cards (section 5). Nothing else becomes a placeholder. |
| 6 (no brand assets) | The official Python logo (unaltered) replaces the track glyph. Two monoline track icons are approved for the soon cards: a small node graph for Machine Learning and a cup for Java. No Oracle or Java logo. |

## 1. WP-11.1 The canary guest walk (do first)

On pull request #38 (`docs/privacy-language-cookie`, privacy text only), `[T-21] [NFR-SEC-03] a guest receives no solution, wrong answer, draft or archived content` in `e2e/canary-journey.spec.ts` failed in two runs in a row. #37 passed it with the same application code. What is known:

- The failure is at line 377: the English course page `/courses/<canary slug>` shows the not-found page to the guest.
- The `beforeAll` hook had already polled `/courses/<slug>`, `/learn/<slug>/<lesson>` and both `/ar` forms with a request context until all four returned 200.
- The guest walk visits `/`, `/ar`, `/courses`, `/ar/courses`, then the course page. The signed-in walk, which runs later in the same file, passes the same check.
- On production, missing pages do return 404, so the poll's status check is meaningful for a missing course.

Find the root cause, then fix it there. Treat "a guest sees not-found for a published course while signed-in visitors see it" as a possible product defect (a cache entry keyed differently for the first guest request, a stale-while-revalidate read, a request header that changes the cache key, or a journey running in parallel that touches the catalog). Do not lengthen timeouts or add retries (`CLAUDE.md` rule 2). Reproduce with `pnpm test:e2e --project stack -g "canary"` and `--repeat-each`. Report what you found as evidence in the description.

Done when: the cause is named with evidence; the fix is in the product if the product is wrong, in the test if the test is wrong; `pnpm test:e2e --project stack -g canary --repeat-each 5` passes; the full `pnpm test:e2e` passes.

## 2. Arabic style (applies to WP-11.2 and WP-11.3)

The reader is a young Saudi or Gulf beginner. Write the way a good Saudi tech teacher writes on a slide: plain Modern Standard Arabic, short, warm, close to speech. Not academy Arabic, not a translation.

### 2.1 Glossary (use exactly these)

| English | Arabic | Never |
|---|---|---|
| code | الكود | الشيفرة، الشفرة، الرماز |
| program | البرنامج | |
| run (button / verb) | تشغيل / شغّل | نفّذ، قم بالتشغيل |
| check (button) | تحقّق | افحص |
| output | الناتج | المخرجات |
| input | المدخلات (noun), اكتب (verb) | |
| variable / function / loop / list / string | متغيّر / دالة / حلقة / قائمة / نص | |
| error | خطأ | |
| hint | تلميح | |
| test (test case) | اختبار | حالة اختبار |
| lesson / chapter / course | درس / فصل / دورة | |
| sign in / sign out | تسجيل الدخول / تسجيل الخروج | |
| editor | المحرّر | |
| Python, Java, Heap Academy | stay in Latin letters | بايثون |

### 2.2 Rules

- Talk to the learner directly with a short imperative: اكتب، شغّل، جرّب، غيّر. Not "قم بـ" or "يرجى".
- Cut these, they mark translated or generated Arabic: قم بـ، يرجى، عملية، حيث أن، كما أن، بالإضافة إلى ذلك، يتيح لك، رحلتك، استكشف، انطلق، عالم البرمجة، من خلال (when "بـ" works).
- One idea per sentence. Vary length: a short sentence after a long one.
- No em dashes, no exclamation marks, no stacked adjectives, no closing moral, no rhetorical question answered in the next sentence.
- No diacritics, except a shadda where a word would be misread without it (شغّل، تحقّق، متغيّر).
- Western digits (0–9) everywhere. Code, program output, and expected output are never translated.
- Keep the meaning of the English string. Do not add claims or warmth the English does not have.

Examples:

| Now | Write |
|---|---|
| تعلَّم Python بكتابة الشيفرة. | تعلّم Python وأنت تكتب الكود. |
| دروس قصيرة تقرؤها وتكتب شيفرتها وتشغّلها | دروس قصيرة: تقرأ، تكتب الكود، وتشغّله |
| قم بتشغيل البرنامج | شغّل البرنامج |

### 2.3 Review

After writing, read every Arabic string against 2.1 and 2.2 and fix what fails. Then grep the Arabic files for each "Never" word and each word in the cut list; the description pastes the grep output (it must be empty). Also add a unit test that fails if `ar.json` contains any "Never" word from 2.1, so the rule holds after this package.

## 3. WP-11.2 Arabic interface copy

Rewrite every value in `src/messages/ar.json`, plus any Arabic held elsewhere (the sign-in email Arabic block in `supabase/templates/sign-in-code.html`, Arabic notices on legal pages, error explanations and near-miss messages if they have Arabic), under section 2. Keys and English stay. Update tests whose expectations quote the old Arabic.

Done when: the section 2.3 grep is empty; the new unit test exists and passes; `pnpm verify` and `pnpm test:e2e` pass; the description has a table of every changed string (key, old, new).

## 4. WP-11.3 Arabic lesson content

Translate the Python basics course: course `title_ar` ("أساسيات Python"), `summary_ar`, `outcomes_ar`; every chapter `title_ar` and `summary_ar`; every lesson `title_ar`, `instructions_md_ar`, `hints_ar`; every test case `name_ar` and `hint_ar`. Source of the English: `content/python-basics/`. Write under section 2.

- In `instructions_md_ar`, translate the prose and keep every code block, inline code span, and expected-output sample byte for byte as in English.
- Update the source files in `content/python-basics/` with the Arabic fields (export format v2), so the repository copy stays the full source.
- Ship the content to staging and production with one data migration, `supabase/migrations/<timestamp after the latest>_python_basics_arabic.sql`:
  - Match rows by course slug `python-basics`, chapter position, and lesson slug; test cases by their `id`.
  - Only set `_ar` fields and the `name_ar` / `hint_ar` keys inside `tests`. Never change any other column or key. Use dollar quoting for Markdown.
  - A row that does not match is skipped, and the migration `raise notice`s how many rows it updated per table, so a mismatch with production shows in the deploy log.
  - These fields are not gradable (`gradable_changed_at` must not move; WP-10.3 made the trigger ignore them). A pgTAP test proves that after the migration a seeded lesson has its Arabic fields and an unchanged `gradable_changed_at`, and that a published lesson stays published.
- Seed data: the local seed gets the same Arabic, so e2e sees Arabic for every lesson. Update the Arabic journey (J-14) where it expected the "not translated" notice: keep one test for the notice by using a lesson created in the test without Arabic.

Done when: every lesson page under `/ar` shows Arabic (screenshots of three lessons and the course card at 1280 and 375); the 2.3 grep is empty for the new content too; `pnpm verify`, `pnpm test:db`, `pnpm test:e2e` pass.

## 5. WP-11.4 Catalog cards: Python logo and soon courses

### 5.1 Python logo

- Use the official two-snake Python logo, logo only, no wordmark, unaltered (Python Software Foundation trademark policy: the mark may be used unmodified to refer to Python). Download the SVG from the Devicon project (`icons/python/python-original.svg`, MIT-licensed repository) or python.org's community logos page, check that it is the official mark, and save it as `brand/python-logo.svg` with its source URL and licence note in `brand/README.md`. Delete `brand/track-glyph.svg` and its CSS.
- Shown at 40 px on course cards and wherever the glyph appeared.
- Motion: on card hover or keyboard focus, the logo turns 180 degrees over 600 ms (ease-in-out). The mark has rotational symmetry, so it settles looking the same; the drawing itself is never changed. The card border lifts to `--border-hover` as today. No motion under `prefers-reduced-motion`.

### 5.2 Soon courses (admin-controlled)

- Migration: `courses.announced boolean not null default false`; `track` allows `('python','machine-learning','java')`. A check keeps `announced` true only while `status = 'draft'`.
- Policy: anonymous and signed-in visitors may select a course row when it is published, or when it is a draft with `announced` true. Chapters, lessons, and solutions keep their current policies, which require a published course, so nothing inside an announced course is readable. pgTAP tests prove: an anonymous client reads the announced course row, reads none of its chapters or lessons, and cannot read a draft that is not announced.
- `src/content`: the catalog query returns published courses first, then announced ones, each by position, with a `soon` flag. The course page and every lesson address of an announced course answer not-found.
- Card: a soon course renders as a plain `Card` with the track icon, title, summary, and a `Badge` "Soon" / "قريبًا", with no link, no `href`, no hover lift, and no progress. It is not focusable. Screen readers hear the title and "Soon". The track fade stays at half its usual strength.
- Tokens: `--track-machine-learning` and `--track-java`, chosen so every text and badge on the card keeps 4.5:1 (check with the antislop-human contrast checker). Icons: monoline, 2 px stroke, same 56-unit grid as before, in `brand/`.
- Admin: course Settings gets a "Show as soon on the catalog" switch, enabled only for draft courses, with help text that it shows the title and summary publicly. Covered in J-15.
- Seed and data migration: insert two draft, announced courses if their slugs do not exist: `machine-learning` ("Machine Learning" / "تعلّم الآلة", track `machine-learning`) and `java` ("Java" / "Java", track `java`), each with a one-line English and Arabic summary written under section 2. Positions after Python basics.
- Filter pills on the courses page include a track only when it has a published course.

Done when: home and courses pages show Python basics (with the logo) plus the two soon cards in both languages (screenshots at 1280 and 375); clicking or tabbing never reaches a soon card; `/courses/java` and `/courses/machine-learning` answer 404; pgTAP and e2e cover section 5.2; `pnpm verify`, `pnpm test:db`, `pnpm test:e2e` pass.

## 6. Order and branches

| Package | Branch | From |
|---|---|---|
| WP-11.1 | `wp/11.1-canary-fix` | `docs/plan-11` |
| WP-11.2 | `wp/11.2-arabic-copy` | `wp/11.1-canary-fix` |
| WP-11.3 | `wp/11.3-arabic-lessons` | `wp/11.2-arabic-copy` |
| WP-11.4 | `wp/11.4-catalog-cards` | `wp/11.3-arabic-lessons` |

Migrations: 11.3 adds one; 11.4 adds one dated after it. 11.1 and 11.2 add none.

## 7. Running unattended

The same rules as `10-redesign-plan.md` section 9, with the branches above:

- A dependency that is pushed but not merged counts as ready.
- No questions: take the option you would recommend and record it under "Decisions taken without the owner".
- Time boxes are reported, not stopping points.
- Three failed attempts at one problem: record it under "Blocked", leave `pnpm verify` passing with that part absent, and finish the rest.
- Never push to `main`, merge, open a pull request, run anything against staging or production, change secrets, `.claude/settings.json`, hooks, CI workflows, or branch protection. List such needs under "Needs the owner".
- Write the description to `docs/reports/pull-requests/wp/11.x-<slug>.md` and commit it on the branch.
- Before the final push, rebase on the latest commit of the dependency branch and re-run the package's checks.
- Finished means the branch is pushed with its description committed. Then print `DONE` as the last line of output, alone.
