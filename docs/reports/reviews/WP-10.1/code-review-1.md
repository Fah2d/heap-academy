# WP-10.1 code review 1

- Reviewer: `code-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `origin/docs/redesign-plan..b17a26d`
- Verdict: **CHANGES REQUIRED**. One BLOCKER, two MAJORs, thirteen MINORs. The reviewer's `pnpm verify` exited 0 (183 files, 3066 tests).

## Findings and what was done

| # | Severity | Finding | Outcome |
|---|---|---|---|
| 1 | BLOCKER | The language switch showed on every admin and development page and led to `/ar/admin/...` or `/ar/dev/...`, a 404: a dead control in an English-only area. | Fixed in `c7ad2a5`. `LanguageSwitchLink` renders nothing when the path is outside the locale routing. New `language-switch-link.test.tsx`: the href and `hreflang` both ways with the query kept, and no link on `/admin`, `/admin/courses`, `/dev/workspace`. |
| 2 | MAJOR | Localized hrefs were tested at one call site only (`lesson-nav`). | Fixed: Arabic href tests at every call site the reviewer listed (see the commit after `563b8ab`). |
| 3 | MAJOR | Western digits in Arabic depended on the engine's locale data (CLDR 42 or later made `latn` the default for `ar`). The ADR presented this as the owner's choice. | Fixed in `0a77380`. Every number in `ar.json` is `{n, number, latn}`, never `{n, number}` or a plural's `#`, with the `latn` format (`numberingSystem: "latn"`) passed to next-intl's request config, to every provider, and to the test translators. Two tests: one fails on any bare number in `ar.json`; one stands in for an older engine (`Intl.NumberFormat` defaulting to Arabic-Indic digits) and still gets `12 درسًا`. ADR-0035 now separates what the owner decided from the implementer's means. |
| 4 | MINOR | The hex rule's `JSXText` handler never fired; inline `filter: drop-shadow()` passed. | Fixed in `d2a6911`, with test cases for both. `shadow-none` stays reported, as `boxShadow: "none"` already was. |
| 5 | MINOR | No test proved the stylelint rules fire. | Fixed in `d2a6911`: tests for `color-no-hex`, `box-shadow`, `backdrop-filter`, and five physical properties, plus the allowed cases and the token-file exception. |
| 6 | MINOR | A guest test was edited around new behavior: with no `Accept-Language`, next-intl writes `NEXT_LOCALE=en`. | Tested explicitly in `c561940` and recorded as a decision. The data inventory says what the cookie holds. |
| 7 | MINOR | Unprefixed addresses redirect to `/ar` by `Accept-Language`, which the plan does not ask for. | Kept as next-intl's default, tested in `c561940`, recorded as a decision, and the ADR's alternatives text corrected. |
| 8 | MINOR | Some server redirects and links skipped `localizedPath`. | Fixed with item 2, except `DEFAULT_RETURN_PATH` in `src/domain/auth/return-path.ts`: domain code is pure and has no locale, and the cookie sends `/courses` on to `/ar/courses`. |
| 9 | MINOR | The plan's token table no longer matched the code. | Fixed in `563b8ab`: the plan's table (section 1.1 asks for this) has `#838B98` and the new `--border-field`. |
| 10 | MINOR | `global-error.tsx` bundles both catalogs; its `/ar` check is untested. | Open. It is the last-resort page and sends only the `shell` and `system` namespaces to the provider; the page weight of the catalogs is WP-10.2's measurement. |
| 11 | MINOR | Unused exports in `navigation.ts`; `Translator` builds on next-intl's `_Translator`. | `navigation.ts` now exports only `usePathname` (`0a77380`). `_Translator` stays: it is the type next-intl documents for typing a passed translator, and it is used in one place. |
| 12 | MINOR | `font-sans` on the console's answer label replaced the Arabic face. | Fixed in `c561940`: Arabic pages redefine `--font-sans` as the Arabic stack, so every `font-sans` gets it. |
| 13 | MINOR | `Dialog` closed on an outside click and lost the typed DELETE text. | Fixed in `c561940`, with a test that types, clicks outside, and finds the dialog open with its text. The test fails without the fix (checked). |
| 14 | MINOR | `check-messages.mjs` compared `import.meta.url` with a hand-built URL, so a path with a space would skip the check silently. | Fixed in `d2a6911` with `pathToFileURL`; run from a directory with a space, it still checks. |
| 15 | — | Keeping `Dialog` (a form dialog) and `FieldErrorMessage` (non-text controls) | The reviewer judged both justified. Recorded under "Decisions taken without the owner". |

## The reviewer's "checked and found fine"

Proxy composition (redirect before session work, client locale header deleted, undecodable-path fallback, no forwarded-host `Link`, nonce plus locale on `/ar`, refreshed cookie handed on in both locales); `[locale]/layout.tsx` validation and 404 in Arabic; `html lang/dir` and the font class; 283 keys matching; no inline strings in learner components; all 18 primitives present, exported, and tested for states and roles; no lost tests; no hex outside `tokens.css`; no shadow or physical class; module boundaries; no `any`, suppression, skip, `.only`, raised timeout, or TODO; the contrast test; no attribution in any commit.

## Not checked by the reviewer

`pnpm test:e2e` and screenshots, the Arabic wording, the description file, page weight, and `DESIGN.md` against the plan.
