# WP-11.2 design review 2

Range: `1fa9ce5a..06076055`, against `design-review-1.md`. Reviewer: `design-reviewer`. The reviewer is read-only; this file records its report as returned.

**Verdict: APPROVE.** All three MAJORs and all 13 MINOR rows of review 1 are fixed. Three new MINORs, none blocking.

## M3 resolved

Cropped and enlarged address lines from the new `sign-in-code-ar-1280.png` and the `1fa9ce5a` capture. Line one: the Arabic on the right, then "screens-code-ar-" left to right with its hyphen at its right end, next to "إلى". Line two: "bd50b1ea1010@example.test" from the right edge, the full stop to its left, then "الرمز صالح لمدة 10". That is how a right-to-left paragraph shows a wrapping left-to-right address; nothing is out of order. Review 1 mistook the wrap for a reorder.

The captures match because this address starts with letters: the digits after its hyphen take the letters' direction (bidi rule W7), so it was already one left-to-right run. The isolate is still right: "2024-ada@example.test" without it would show as "ada@example.test-2024" in this sentence. DESIGN.md line 29 says email fields are always left to right. Keep it.

The address breaks at a hyphen it contains; the card is the same width at all three sizes, so it wraps at all three. Acceptable. No-wrap would scroll sideways at 375; the safe alternative is the address on its own line.

## Findings

- **MINOR 1. `workspace.completeAgain`.** "اكتمل الدرس. حسبنا نقاط XP لهذا الدرس أول مرة نجحت فيه." Unvowelled, "حسبنا" reads first as "حَسْبُنا". Proposed: "اكتمل الدرس. حصلت على نقاط XP لهذا الدرس أول مرة نجحت فيه." (corrects review 1's own proposal).
- **MINOR 2. Code comments describe a reorder that never happened** (`sign-in-view.test.tsx:125-126`, `sign-in-view.tsx:273-274`). Proposed: name the case the isolate guards (an address that starts with a digit or a symbol, such as 2024-ada@example.test), and use that address in the test.
- **MINOR 3. The Python loading status runs past the work pane's padding at 1280** (`lesson-ar-1280.png`, `lesson-untranslated-ar-1280.png`; `src/features/workspace/components/python-status.tsx`). Existed before this range. "جاري تشغيل Python 10.7 من 13.5 ميغابايت" is kept on one line by `md:whitespace-nowrap` in a fixed-width box (`md:w-(--python-progress-width)`), and reaches about 4 px from the screen's left edge (the `1fa9ce5a` capture, with "4.1", reached about 20 px). Nothing is cut off yet. Proposed: a minimum width instead of a fixed one, or the value on its own line; check with "13.5 من 13.5". Layout, not copy: can go to a later work package.

## Fixes checked against review 1

| Item | Result |
|---|---|
| M1, four XP keys | U+00A0 in `lessonXp`, `xpEarned`, `xpValue`, `completeFirst`; test covers both catalogs. In `lesson-checked-ar-375.png` "10" and "XP" stay together. Fixed. |
| M2, `signIn.showGoogle` | Fits on one line at 375, 768 and 1280. Fixed. |
| M3, `signIn.codeSentTo` | `<address>` tag in both catalogs, drawn as `<bdi dir="ltr">`. Fixed. |
| Eleven MINOR rows | Applied as proposed. |
| `input_ended` | "مما حصل عليه" (code reviewer's wording) accepted: no actor, more common. |
| `completeAgain` | Applied; corrected in MINOR 1. |

Every changed string read again against section 2 and the English: no "Never" or cut-list word, no em dash or exclamation mark, Western digits, only shadda and final-alif tanween; meaning kept apart from MINOR 1.

## Ran and not checked

- `arabic-style.test.ts` and `sign-in-view.test.tsx`: 2 files, 74 tests passed.
- e2e and axe not run (as instructed); relied on the reported 394 passed, 1 skipped.
- The description was not read in this pass.

All 66 screenshots in `docs/reports/screens/WP-11.2/` reviewed, plus the `1fa9ce5a` versions of `sign-in-code-ar-1280.png` and `lesson-ar-1280.png`.
