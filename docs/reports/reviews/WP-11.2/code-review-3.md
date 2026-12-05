# WP-11.2 code review 3

Range: `06076055..426829db`, against `code-review-2.md` and design review 2 MINORs 1 and 2. Reviewer: `code-reviewer`. The reviewer is read-only; this file records its report as returned.

**Verdict: APPROVE.** All six code review 2 findings and design MINORs 1 and 2 are resolved. No false positives on the current `ar.json` or the sign-in email. Removing `${START}` from `word()` fails 2 tests; the old catalog `f89bcb63:src/messages/ar.json` fails 5. Four MINORs, none blocking.

## Review 2 findings

| Finding | State |
|---|---|
| MAJOR, `workspace.notRun` | Resolved: "لم يجر تشغيله", no actor and no "yet". The only renderer is `tests-panel.tsx:41`. |
| MINOR, `word()` anchor untested, Heap without samples | Resolved: removing `${START}` fails the Heap and رحلتك pair tests; Heap has "هيب أكاديمي" / "شيء رهيب"; رحلتك's near miss is "مرحلتك". |
| MINOR, حيث أن / كما أن without a word end | Resolved: "من حيث أنهيت", "كما أنشأته", "كما أنت" pass; removing the lookahead fails 2 tests. |
| MINOR, hamza, tatweel, START range, نفّذ prefixes | Behaviour resolved: "حيث ان", "كما ان", "بالاضافة الى", "شـيفرتك", "سينفذ", "ننفذ", "،افحص" are flagged. Only the hamza fold is guarded by a test; see MINOR 1. |
| MINOR, `pythonErrors.TypeError` | Resolved, the suggested string. |
| MINOR, `signIn.showGoogle` | Recorded as decision 4 in the description. |
| Design MINOR 1, `completeAgain` | Resolved. |
| Design MINOR 2, address comments | Resolved. A leading "2024" after Arabic becomes AN (bidi rule W2), so without the isolate the address would show as "ada@example.test-2024". |

## Findings

- **MINOR** Four rule changes can be reverted with all 48 tests passing: the tatweel strip, START back to `[؀-ۿ]`, the نفّذ prefixes back to `[يت]?`, and the pronoun group in حيث أن / كما أن. Add a bad sample per rule: "شـيفرتك", "،افحص الكود", "سينفذ البرنامج", "حيث أنه", "كما أنك".
- **MINOR** `arabic-style.test.ts:11`: the comment says tatweel does not count, but U+0640 is inside `ء-ي`; it works only because `bare()` strips tatweel first. Reword the comment.
- **MINOR** "كما أنني", "كما أنهما", "لينفذ", "لتنفذ" are not flagged: add `ل` to the نفّذ prefixes and `ني|ي|هما|كما` to the pronouns.
- **MINOR** `word("هيب")` also flags "هيبة" and "الهيبة". Add a negative lookahead for ة/ت.

## Other observations

- No false positives across the catalog and the email's Arabic block. 131 strings contain a hamza-alif, so the fold changes real input. No pattern still contains أ/إ/آ.
- The description's review 3 line was a placeholder at the time.
- No skip, suppression, timeout or retry change; nothing under `.claude`, `docs/spec` or package files; no byte above 0x7F in the test file. Author and committer are the owner; no AI credit.

## Ran

- `git log --format=fuller` and `git diff` for the range.
- `pnpm exec vitest run src/messages src/features/auth/components/sign-in-view.test.tsx`: 6 files, 104 tests passed.
- Mutations and the old-catalog run in a temporary copy under `/tmp`.
- `prettier --check`, `eslint` on the changed files; `tsc --noEmit` exit 0.

## Not checked

- Full `pnpm verify`, e2e, rendered pages; design MINOR 3.

## Implementer's follow-up (`5f1b3424`)

All four MINORs fixed: the samples "شـيفرتك" (tatweel), "،افحص الكود", "سينفذ البرنامج", "حيث أنهما مكتوبان", "كما أنكما تعرفان", and "شيء رهيب له هيبة"; `ل` added to the نفّذ prefixes; ني, ي, هما, كما added to the pronouns; the lookahead `(?![ةت])` on هيب; the comment reworded. Each of these mutations now fails one test: removing the tatweel strip, START back to `[؀-ۿ]`, dropping ل and س from the نفّذ prefixes, removing هما, removing كما, removing the هيب lookahead. The old catalog still fails 5 tests; the current one passes 48.
