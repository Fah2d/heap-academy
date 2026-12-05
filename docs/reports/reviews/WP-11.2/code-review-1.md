# WP-11.2 code review 1

Range: `f89bcb63..c0bc9840` on `wp/11.2-arabic-copy`. Reviewer: `code-reviewer`. The reviewer is read-only; this file records its report as returned.

**Verdict: CHANGES REQUIRED.**

## Findings

- **MAJOR** `src/messages/arabic-style.test.ts:10-26`: the "Never" list misses forms with a suffix. With a suffix, the final ة becomes ت (شيفرة becomes شيفرتك, شيفرتها, شفرته). Those were the most common bad forms in the old file, so one string going back to "شيفرتك" would still pass. The list has "حالات الاختبار" but not "حالة الاختبار". Evidence: the test's list run over the old file (`git show f89bcb63:src/messages/ar.json`) lets ten bad strings through: `catalog.home.lede` (شيفرتها), `workspace.work`, `workspace.toCode`, `workspace.failed`, `workspace.restored`, `workspace.testsBefore`, `workspace.checking`, `workspace.previewBody`, `workspace.memoryBody`, `workspace.errorSuggestion.crashed` (شيفرتك). Fix: match stems, with a lookbehind so "مشفر" passes, and one known-bad sample per entry.
- **MAJOR** `src/messages/ar.json:335` and `:345`: two strings blame the learner where the English is neutral (section 2.2, "Keep the meaning"). `errorHeading.input_ended` "…أكثر مما أعطيته" (than you gave it) and `errorSuggestion.inputEndedInteractive` "بعد أن أنهيت الإدخال" (after you ended the input). Both show during Check too (`src/features/workspace/components/tests-panel.tsx:342`), where the input comes from the test. Fix: "…أكثر مما حصل عليه" and "…بعد انتهاء المدخلات".
- **MAJOR** The work package is not done at `c0bc9840`: the description with the changed-string table, the empty 2.3 grep and a passing `pnpm test:e2e` are not in the range.
- **MINOR** `arabic-style.test.ts:46,86`: the alif tanween (U+064B) is allowed everywhere. Section 2.2 says "No diacritics, except a shadda". Reasonable (جدًا, رمزًا are standard spelling) but a departure; record it under "Decisions taken without the owner".
- **MINOR** `arabic-style.test.ts:30,92`: plain substrings can flag correct Arabic: "قم ب" inside "رقم ب…", `/هيب/` inside "رهيب". Anchor to a word start.
- **MINOR** `arabic-style.test.ts:44-46`: bare combining marks in source are invisible in an editor or diff. Use `\u` escapes.
- **MINOR** `arabic-style.test.ts:67` onward: NFR-I18N-01 is about catalogs and keys, not Arabic style. Name `docs/spec/11-arabic-and-catalog-plan.md` section 2 next to the ID, or propose a requirement.
- **MINOR** `supabase/templates/sign-in-code.html:15-16`: staging and production use a pasted copy (runbook step 10). List it under "Needs the owner".
- **MINOR** `ar.json:255` `resetBody` "زر «تراجع» يعيده": the pronoun can point at كود البداية. Suggest "زر «تراجع» يعيد كودك".

## What holds

- All 311 keys unchanged, same order; `en.json` unchanged; 145 values changed.
- `@formatjs/icu-messageformat-parser` parses every message; same arguments, plural categories and tags (including `<name>` in `profile.timeZone`) as before.
- All 14 plural messages rendered in `ar` for 0, 1, 2, 3, 5, 11 and 100: forms match their position (حرفين to حرفان as predicate, "بعد ثانيتين").
- No file in `src/`, `e2e/` or `scripts/` quotes an Arabic string that exists only in the old file.
- Both commits authored by the owner, no AI credit. No migrations, skips or suppressions.

## Ran

- `pnpm vitest run src/messages/arabic-style.test.ts`: 30 passed.
- `pnpm verify`: format, lint, check-messages, types, attribution passed; the unit step stopped because another Vitest process held `coverage/`.
- `pnpm vitest run` three times: run 1 had 3 failures in 2 files (including `lesson-editor.test.tsx` near line 1115) while another process ran; runs 2 and 3 passed 196 files, 3374 tests. Not explained by this diff; a flaky-test defect for the owner.

## Not checked

- `pnpm test:e2e`; rendered `/ar` pages; a full native-speaker read; `supabase/seed.sql` (WP-11.3).
