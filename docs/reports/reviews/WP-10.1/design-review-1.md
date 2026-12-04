# WP-10.1 design review 1

- Reviewer: `design-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `origin/docs/redesign-plan..bc33bd5`. Screenshots: `docs/reports/screens/WP-10.1/`, plus a sample of the re-taken earlier screens.
- Verdict: **CHANGES REQUIRED**: no BLOCKER, 3 MAJOR, 7 MINOR, plus Arabic wording corrections. The reviewer's `pnpm verify` exited 0.
- The first run stopped at the tool's usage limit and was resumed after the reset with the same context.

## Findings and what was done

| # | Severity | Finding | Outcome |
|---|---|---|---|
| 1 | MAJOR | On Arabic legal pages the "Last updated" line rendered as "26 آخر تحديث November 2026". The Arabic label sat inside the `lang="en" dir="ltr"` article. | Fixed in `e49f0af`. The label belongs to the legal text: it moved into `src/messages/legal.ts` with the English text (`updated.label`), and the catalogs drop `legal.updatedLabel` (282 keys). New test in `shell.test.tsx`: on `/ar/privacy` the line reads "Last updated 26 November 2026" inside `lang="en"`. It failed before the fix. `privacy-ar-*.png` were taken again. |
| 2 | MAJOR | `DESIGN.md` revision 3 is not signed, and the description with the Delivery Gate report did not exist yet. | The description now exists with the Delivery Gate report, the axe evidence and the strings table. The signature is listed under "Needs the owner". |
| 3 | MAJOR | "أكملت 0 من درس واحد" reads badly on every course card (`catalog.common.progress`). | Fixed in `e49f0af`: "الدروس المكتملة: {completed} من {total}", as proposed, matching `workspace.summary`. The older-engine digits test now expects "الدروس المكتملة: 3 من 12". |
| 4 | MINOR | The language switch is `text-sm`, but the other header links rendered at the body size. At 375 px the Arabic header wraps to two rows. | Fixed in `e49f0af`: the `nav` link variant is `text-sm`, as `DESIGN.md` section 5 says. A test checks a nav link and the switch share it. The two-row Arabic header at 375 px is left for WP-10.2's layouts. |
| 5 | MINOR | The screens show leftover journey courses ("Add a lesson / A course made by the J-8 journey"). | Open. The shared local database holds earlier runs' data, one from another session's run. Listed under "Needs the owner" (optional `supabase db reset` and a re-take). |
| 6 | MINOR | `print` is not amber in the home captures. | Fixed in `e49f0af`. Two causes:<br>- In the editor, the highlighter's function span sits inside the built-in mark, and with the new `--code-function` (the text colour) it won: a regression from the token change. `code.css` now lets the mark's colour through.<br>- The 1280 px captures show the pre-load `<pre>`.<br>New e2e test in `e2e/locale.spec.ts` (on `/` and `/ar`): the loaded editor is left to right and `print` has the `--code-builtin` colour. It failed before the fix with `rgb(232, 234, 238)`. |
| 7 | MINOR | The Arabic font has no metric-matched fallback (`adjustFontFallback: false`), against `DESIGN.md` section 5. | Open. Recorded as a deviation; WP-10.2 measures layout shift and adds the fallback or corrects `DESIGN.md`. |
| 8 | MINOR | The switch's doc comment and the primitive gallery said "العربية"; the header says "عربي". | Fixed in `e49f0af`: "عربي" in the comment, the gallery and the switch tests. |
| 9 | MINOR | `next/font/local` instead of the plan's `next/font/google`, and `Accept-Language` detection, are not recorded. | Recorded in the description (decisions 3 and 7). |
| 10 | MINOR | `sign-in-ar-375.png` shows the loading state of the bot check, not the widget. | Kept. It is a real state; the description says so. |
| 11 | — | Arabic wording corrections. | Applied in `e49f0af`:<br>- "بدء" for starting Python.<br>- "نقاط XP" for the profile label and the empty state.<br>- "السلسلة الحالية" and "أطول سلسلة"; "0 يوم".<br>- "عدد" in the three Python errors.<br>- "صالح" and "لم يُقبل" for the code; "لم يُشغَّل" and "تُشغَّل".<br>- The restored, memory, not-found and English-only lines.<br>- "تحقُّق" for Check, and where other strings quote it.<br>- The email template's two lines.<br>`completeFirst` keeps "{xp} XP", because "نقطة" does not agree with every number. |

## Checked and found fine (reviewer)

- **Gate:** `pnpm verify` green. No hex outside `tokens.css`, no `box-shadow` or `backdrop-filter`. The card fade flips under `[dir="rtl"]`.
- **Tokens:** match `DESIGN.md` 4.1, with the contrast test in the gate.
- **Primitives:**
  - Button, Notice, ProgressBar, ConfirmDialog, Field and Pill match `DESIGN.md` 4.5.
  - ConfirmDialog is an `alertdialog`, focuses Cancel, and ignores outside clicks.
  - An invalid field shows an icon and a sentence.
- **Focus and motion:** a global focus ring and a reduced-motion override.
- **Language and direction:**
  - `<html lang dir>` comes from the locale.
  - Code elements, the editor, the console and the email field read left to right.
  - The switch is a plain link with `lang` and `hreflang`, hidden outside localized pages.
- **Proxy tests:** cover the nonce plus the locale on `/ar`.
- **Current-item bar:** shows in both languages.
- **Brand:** no illustration or invented mark.
- **Earlier screens:** the re-taken WP-1.4 gallery and WP-4.1 dialog match the new tokens.
- **Arabic plurals and digits:** all six plural categories are correct, and every number uses `latn`.

## Not checked by the reviewer

- The e2e and axe runs (the description has the output).
- Hover and focus live.
- Terms, profile, the workspace on `/ar`, and Arabic error states.
- Plan sections 4.2 and 4.3 (WP-10.3, WP-10.2).
- Layout shift from the Arabic font.
- The email template in staging.

The reviewer was not run again after these fixes. Most are small and each has a test; the Arabic wording goes to the owner for correction in any case.
