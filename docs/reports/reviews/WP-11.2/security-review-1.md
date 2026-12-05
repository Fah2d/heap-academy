# WP-11.2 security review 1

Range: `f89bcb63..c0bc9840` on `wp/11.2-arabic-copy`. Reviewer: `security-reviewer`. The reviewer is read-only; this file records its report as returned.

**Verdict: APPROVE.** No BLOCKER, MAJOR or MINOR findings.

## Checked

- **Sign-in email (T-11, FR-AUTH-02), `supabase/templates/sign-in-code.html`.** Only the two Arabic paragraphs changed. The comment, both `lang`/`dir` wrappers and the English block are byte-identical. There is exactly one template variable, `{{ .Token }}`, in the same monospace paragraph. No `ConfirmationURL`, `<a>`, `href`, `src=`, `<img>`, `<script>` or `<form>`.
- **What the email says.** The Arabic still says to type the code above on the Heap Academy sign-in page, that it is valid for 10 minutes, and to ignore the email if you did not ask to sign in. "You can ignore" became the imperative "ignore", which follows the style rule and keeps the meaning. The 10 minutes match `mailer_otp_exp: 600`.
- **English subject.** `supabase/config.toml` lines 50 and 54 still read "Your Heap Academy sign-in code". `scripts/infra-verify.mjs:805-822` checks the subject, the presence of `{{ .Token }}` and the absence of `{{ .ConfirmationURL }}`. `scripts/infra-verify.test.ts:581` reads this template as the known-good body and passes.
- **Message catalog, `src/messages/ar.json`.** Keys unchanged and identical to `en.json` (311). 145 values changed. All 311 Arabic strings parse with `@formatjs/icu-messageformat-parser`, with the same arguments and tags as before. `{email}`, `{seconds}`, `{zone}` with `<name>`, `{limit}`, `{count}`, `{heading}` and `{printed}` are intact.
- **Sign-in and account meaning.** `codeRejected` still says mistyped or older than 10 minutes; `deleteSignInAgain` still says 5 minutes; `deleteWarning` still says it cannot be undone; `previewBody` still says nothing is recorded. `resent` ("we sent a new code") is the same for known and unknown addresses, so it reveals nothing about accounts.
- **New test, `src/messages/arabic-style.test.ts`.** Reads the template from disk in the test only; nothing in the app imports it.
- **Secrets and attribution.** No keys, tokens, URLs or attribution phrases in the diff or commit messages. `pnpm attribution` passes.
- **Out of scope.** `en.json`, `config.toml`, `scripts/`, `.github`, `.claude`, `package.json` and `pnpm-lock.yaml` unchanged. No dependency, no migration.

## Observations (not findings)

- The reviewer's first `pnpm verify` had six timing failures (5000 ms timeouts, one 689 ms result against the 500 ms NFR-PERF-06 limit) at a load average near 19, while an e2e run used the machine. None of those files import `ar.json`. They passed alone (270/270) and a second full `pnpm verify` passed (196 files, 3374 tests, exit 0).
- The new Arabic email reaches staging and production only when the owner pastes the template again (`docs/runbooks/infrastructure-setup.md` step 10). `infra-verify` does not check wording, so a deployed template with the old Arabic would not be flagged. It would still be safe.
- `supabase/seed.sql:148` still contains "الشيفرة". That is lesson content for WP-11.3.

## Ran

- `git log`, `git diff --stat` and full diffs for the range; `git diff --name-only` on out-of-scope paths (empty).
- A Node script comparing keys and ICU arguments across old `ar.json`, new `ar.json` and `en.json`.
- Greps for secrets, attribution, template variables and links.
- `pnpm exec vitest run src/messages scripts/infra-verify.test.ts`: 6 files, 117 tests passed.
- `pnpm verify`: second run exit 0.

## Not checked

- The templates deployed in staging and production (needs `pnpm infra:verify --auth` with the owner's token).
- End-to-end tests.
- Rendering of the Arabic email in real mail clients.
