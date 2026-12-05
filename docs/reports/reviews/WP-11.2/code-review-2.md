# WP-11.2 code review 2

Range: `c0bc9840..06076055`, against `code-review-1.md`. Reviewer: `code-reviewer`. The reviewer is read-only; this file records its report as returned.

**Verdict: CHANGES REQUIRED.**

## Findings

- **MAJOR** `src/messages/ar.json:299` `workspace.notRun` "لم تشغّله بعد" ("you have not run it yet") says the learner did something the English ("Not run") does not say. After a Check, `src/grader/grade.ts:219-238` (`unfinished`) marks every test after one that hit the time limit, was stopped, or crashed as `not_run`, and `tests-panel.tsx:191-197` shows `t("notRun")` on those rows, so the learner is told they have not run tests they just checked. Fix: no actor and no "yet", such as "لم يجر تشغيله".
- **MINOR** `arabic-style.test.ts`: the word-start anchor inside `word()` is untested. None of the 12 `word()` rules has a near miss that the anchor alone rejects, so deleting `${START}` keeps every test green. The Heap rule has no samples. Fix: a real near miss for one `word()` rule (رحلتك: "مرحلتك"), and a bad/good pair for Heap.
- **MINOR** `arabic-style.test.ts:111-121`: "حيث أن" and "كما أن" have no word end: "تابع من حيث أنهيت", "كما أنشأته" and "كما أنت" would fail. Fix: allow pronoun endings, then require a non-letter.
- **MINOR** `arabic-style.test.ts`: realistic spellings get through because `bare()` strips harakat only: "حيث ان", "كما ان", "بالاضافة الى" (no hamza), "شـيفرتك" (tatweel), "سينفذ", "ننفذ", and "،افحص" (START's range includes the Arabic comma and tatweel). None is in the current or old catalog. Fix: strip U+0640, fold أ/إ/آ to ا, narrow START to letters.
- **MINOR** `ar.json:355` `pythonErrors.TypeError` "…لا يصلح لهذا الحساب" narrows "An operation" to arithmetic; a TypeError also comes from `len(5)` or calling a non-function. Suggest "هذه القيمة من نوع لا يصلح هنا، مثل جمع عدد مع نص."
- **MINOR** `ar.json:162` `signIn.showGoogle` "اعرض الدخول بحساب Google مع ذلك" shortens the glossary's تسجيل الدخول to الدخول, for a reason (one word wrapping alone at 375 px). Record it under "Decisions taken without the owner".

## Review 1 findings

| Review 1 | State |
|---|---|
| MAJOR, stems with suffixes | Resolved. The patterns flag 42 keys in `f89bcb63:ar.json`, including all ten listed; current copy has 0 hits; "الرقم المرجعي" and "من حيث توقفت" pass. |
| MAJOR, input_ended / inputEndedInteractive | Resolved. |
| MAJOR, description, 2.3 grep, e2e | Open by design. |
| MINOR, tanween | Open by design; the comment gives the reason. |
| MINOR, anchors | Resolved for قم ب and هيب; see the untested-anchor finding. |
| MINOR, escapes | Resolved: no byte above 0x7F in the test file. |
| MINOR, spec section in the title | Resolved. |
| MINOR, email template paste under "Needs the owner" | Open (description). |
| MINOR, resetBody | Resolved. |

## What holds

- `codeSentTo` against next-intl 4.16.2 (use-intl 4.15.1): `rich` returns ReactNode with `RichTagsFunction`; `markup` takes `MarkupTagsFunction = (chunks: string) => string`, so `address: (chunks) => chunks` is the right identity. `<bdi dir="ltr">` matches `profile.timeZone`. `tsc --noEmit` passes.
- No other path renders `codeSentTo` (`sign-in-view.tsx`, its unit test and two e2e call sites only).
- If `ar.json` drops `<address>`, `findByText(email)` in the new unit test fails; it also fails on a wrong `dir` or a missing BDI.
- Every `}…XP` in both catalogs has U+00A0 (4 keys each); the test catches a plain space and cannot pass with no XP string.
- `sign-in-code-ar-375.png` cropped: correct for an LTR isolate.
- No skips, suppressions, timeout or retry changes; nothing under `.claude`, `docs/spec` or package files; all five commits by the owner with no AI credit.

## Ran

- `git diff c0bc9840..06076055`, `git log --format=fuller`.
- The test's pattern block run over `f89bcb63:ar.json` (42 keys flagged) and current `ar.json` (0); a broad stem search; the anchor mutation; edge-case probes.
- `pnpm exec vitest run src/messages src/features/auth/components/sign-in-view.test.tsx src/features/profile/components/profile.test.tsx`: 7 files, 132 tests passed.
- `pnpm verify`: exit 0, 196 files, 3391 tests.

## Not checked

- `pnpm test:e2e`, rendered `/ar` pages, a full native-speaker read, the description.
