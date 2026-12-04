# ADR-0035: Two interface languages, Arabic content optional per lesson

- Status: Accepted (owner, `docs/spec/10-redesign-plan.md` section 0, 2026-12-04: two interface languages, English unprefixed, Arabic under `/ar`, Western digits). Recorded in WP-10.1. The means below (library, detection order, how digits are forced) are the implementer's, listed in the WP-10.1 description under "Decisions taken without the owner".
- Decision due: WP-10.1
- Date proposed: 2026-12-04
- Decider: the owner
- Relates to: NFR-I18N-01 to NFR-I18N-03; supersedes ADR-0016; ADR-0015, ADR-0022, ADR-0028, ADR-0031

## Context

ADR-0016 kept the first release in English and paid for right-to-left readiness: every string in a message module, logical CSS only, and the document's language and direction from one value. The audience reads Arabic. In the redesign brief of 2026-12-04 the owner made Arabic a second site language, with Arabic lesson text optional per lesson. That brings in a translation library, locale routing, and a second font. ADR-0016 deferred all three until a second language was commissioned.

## Decision

- Two interface locales, `en` and `ar`, listed in `src/messages/locale.ts`. English is the default and has no prefix (`/courses/...`). Arabic lives under `/ar/...`. Existing English addresses do not change.
- next-intl serves both. `src/messages/routing.ts` defines the routing. The locale comes from the address; on an unprefixed address, from the `NEXT_LOCALE` cookie, then from the browser's `Accept-Language`, then English. The cookie records the locale of the last page opened, for one year. Paths outside the locale routing, and files (any last segment with a dot), are left alone. `src/proxy.ts` picks the locale before any other work. A redirect returns at once, without a session refresh. `src/messages/request.ts` loads the catalog for the request.
- All interface copy lives in `src/messages/en.json` and `src/messages/ar.json`. `scripts/check-messages.mjs` runs inside `pnpm lint` and fails when a key is in one file and missing from the other.
- The root layout reads the locale and sets `<html lang dir>` from it (NFR-I18N-03). Arabic text uses IBM Plex Sans Arabic with its own line height. Code, program output, and test expectations stay left to right and are never translated.
- Digits are Western (0 to 9) in both languages. Every number in `ar.json` is written `{n, number, latn}`, never `{n, number}` or a plural's `#`; the `latn` format (`MESSAGE_FORMATS` in `src/messages/locale.ts`) sets `numberingSystem: "latn"`. Western digits therefore do not depend on the browser's locale data: CLDR made `latn` the default for `ar` only in version 42. `formatNumber` does the same for numbers formatted outside a message. A test fails on a bare number in `ar.json`.
- The admin dashboard, the developer galleries, sign-in callbacks, route handlers, `robots.txt`, and `sitemap.xml` are outside locale routing and stay English.
- The legal pages show their English text under `/ar/...` too, inside a block marked `lang="en" dir="ltr"`, after an Arabic note that says so. The canonical address stays English.
- Arabic lesson content is optional per lesson. The data model and the admin's language tabs come in WP-10.3. A lesson with no Arabic text shows its English text on an Arabic page.

## Consequences

- Gain: Arabic readers get the whole interface in Arabic, at stable addresses that search engines can index.
- Gain: the readiness work of ADR-0016 paid off. The change replaced string modules and routes. It did not touch layout rules.
- Cost: every interface string now has two versions. A missing translation fails the lint step, so a copy change needs an Arabic line before it can merge.
- Cost: next-intl is a new runtime dependency, sitting in the proxy, which every page passes through.
- Cost: the client receives the message catalog of the current locale. Page weight is measured in WP-10.2.
- Risk accepted: the owner checks the Arabic wording. The pull request of each work package lists the strings, so he can correct them.

## Alternatives considered

- **Stay English only (ADR-0016).** The owner has commissioned Arabic. This is the trigger ADR-0016 named.
- **A locale prefix on every address (`/en/...` and `/ar/...`).** Every existing English address and link would change, and old links would need a redirect. The default locale without a prefix keeps them.
- **Choose the language by cookie or header alone, with one address per page.** One address would serve two languages, and search engines could index only one. (Detection still sends an unprefixed address to `/ar` for a visitor whose cookie or browser asks for Arabic; the Arabic page has its own address and the switch goes back.)
- **Hand-written translation lookup without a library.** Plurals for Arabic's six categories, number formatting, and typed keys would all have to be rebuilt. next-intl provides them and works with server components.

## Evidence

- next-intl 4.16.2 documentation: routing with `localePrefix: "as-needed"`, middleware composition, `getRequestConfig`, and `NextIntlClientProvider` inheriting messages from the server. Checked 2026-12-04 at https://next-intl.dev/docs.
- CLDR: Arabic has the plural categories zero, one, two, few, many, and other, and since CLDR 42 its default numbering system is `latn`; older locale data defaults to Arabic-Indic digits, hence the explicit format. Checked 2026-12-04 in Node 26.13.1: `new Intl.NumberFormat("ar").resolvedOptions().numberingSystem` is `latn`, and `new Intl.PluralRules("ar")` lists those six categories.

## Revisit when

A third interface language is commissioned, or the message catalog sent to the client grows past what the WP-10.2 page-weight budget allows.
