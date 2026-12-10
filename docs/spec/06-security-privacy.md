# 06 Security and Privacy

The product runs code written by strangers, in a browser that also holds their session. It also has a dashboard that can change what every learner sees. Those are the two security problems. This document names what is protected, what can go wrong, what stops it, and the test that proves it.

It is not legal advice. Section 8 says what the owner approves for launch and what a qualified person reviews later.

## 1. Objectives

1. Code written by a learner cannot read or change anything it should not: the app's session, other learners' data, the page around it.
2. A learner can read and change only their own data.
3. Only the owner, past a second sign-in step, can create or change a course, a lesson, or a test case.
4. Solutions and unpublished lessons reach nobody but the owner.
5. Secrets stay out of the repository, the browser, logs, and analytics.
6. The build and its dependencies are what we think they are.
7. Only the minimum personal data is held, and it can be deleted.

## 2. Assets

| Asset | Why it matters |
|---|---|
| Session cookies | Whoever holds them is the learner, or the owner. |
| The admin's rights | Control of every lesson every learner sees. |
| Personal data: email, display name, time zone, completions and their code | Privacy and trust. |
| Solutions and unpublished lessons | The value of the course. |
| Server secrets: the privileged database key, provider keys | Full control of data. |
| The integrity of a pass | The product's reason to exist. |
| The deployment pipeline | Control of what learners run. |

## 3. Trust boundaries

```mermaid
flowchart TB
  subgraph browser [A browser]
    page[App page: app origin, holds the session]
    worker[Python worker: app origin, network removed]
  end
  subgraph server [Platform]
    app[App server: acts with the caller's session]
    db[(Database: deny by default)]
  end
  code{{Learner code: untrusted}}
  lesson{{Lesson content: written by the owner, still sanitized}}

  code --> worker
  lesson --> page
  page <-->|validated messages| worker
  page -->|session, validated input| app
  app -->|verified identity, row level security| db
```

Untrusted: learner code, everything typed by a learner, every request, every server action call. Trusted after review: harness code, dependencies pinned by the lockfile. Lesson content is written by the owner and is sanitized all the same, so that a stolen admin session cannot plant script.

## 4. Threats and controls

Each row has a test. A control without a test is a hope. IDs match the archived plan where the threat is the same; gaps belong to features that wait.

| ID | Threat | Controls | Verified by |
|---|---|---|---|
| T-01 | Python that a learner was tricked into pasting uses the learner's session (same-origin requests from the worker) or sends data elsewhere. | After start-up the worker removes network and spawning APIs (`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `Worker`, and related) from its global scope and prototype chain. The worker script's response carries a policy with `connect-src 'self'` and no `unsafe-eval`. Account deletion requires a recent sign-in. No feature runs code written by another learner. | Runtime test: from Python, `js.fetch` and known recovery paths are unavailable, and evaluating JavaScript is refused (prototype result in E-07). Action test for recent sign-in. |
| T-02 | Learner code freezes or crashes the tab. | Worker isolation, external watchdog, output cap, memory error handling, automatic restart. | J-4; fault fixtures (loop, print flood, memory bomb). |
| T-06 | Script injected through lesson content. | No raw HTML in Markdown; an allowlist renderer on the server; one component renders lesson content; no raw HTML injection sink exists anywhere, enforced by lint. This applies to the owner's own input too. | Malicious fixture lessons: every payload is neutralized in the rendered output and in the dashboard preview. |
| T-07 | Script injected through learner-controlled strings shown in the interface: console output, expected and actual values, display name. | Rendered as text by the framework. Control characters and terminal escape sequences are stripped from console output. | Component tests with injection payloads. |
| T-08 | Reading or changing another learner's data. | Identity from verified claims only. Every read and write uses the caller's session, so row level security applies. Default deny. | Policy tests for every table and operation; action tests that substitute another user's IDs. |
| T-10 | Forged completions or XP. | Accepted by design (ADR-0007). Bounded: one completion per learner and lesson, only for published lessons, XP copied from the lesson by the database. Nothing of value depends on XP in this release. | Policy and trigger tests for the bounds. |
| T-11 | Sign-in abuse: open redirect, cross-site request forgery, code guessing, email flooding, account enumeration. | Return path allowlist. PKCE. The framework's same-origin check on server actions plus `SameSite` cookies. Provider rate limits. Bot challenge on code requests. Identical responses whether or not an email is registered. | Dedicated tests for each; provider settings checked in WP-7.1. |
| T-12 | Secrets exposed in the repository, the client bundle, logs, or CI output. | One environment schema separates public and server variables. A build check searches client bundles for server variable names and values. Secret scanner on commits and in CI. Log redaction. | Build check and scanner are required checks. |
| T-13 | Supply chain: a compromised package, action, or runtime file. | Frozen lockfile. Install scripts denied unless allowlisted. CI actions pinned by commit. Runtime files come from the locked package, served by us. Dependency audit on every pull request. | Required checks. |
| T-14 | Abuse and cost: request floods, oversized payloads. | A rate limit at the host's firewall by network address on every path, including `/runtime/*`, plus per-action counters in Postgres (ADR-0029). The counter table denies by default, is written only by a `security definer` function in `private` with `search_path = ''`, is keyed on the platform's client address and never on a raw `x-forwarded-for`, accepts a key only with an HMAC from a server-only secret checked against Supabase Vault, and is pruned so a flood cannot fill the database. Size limits in schemas and database constraints. Provider limits on sign-in. Usage notifications and the free-tier triggers of ADR-0029. | Limit tests; policy tests on the counter table as anonymous, learner, admin at `aal1`, and admin at `aal2`; a test that a client-set forwarding header does not change the key; a test that a direct call through the Data API with a chosen key, as anonymous and as a learner, is refused and changes no row; firewall rule verified in WP-7.1. |
| T-15 | Clickjacking. | `frame-ancestors 'none'` on every page. | Header test. |
| T-16 | Personal data or learner code in logs or analytics. | The logger takes an allowlist of fields. Analytics counts page views only and carries no email, name, code, or free text. | Unit tests on the logger; review in WP-7.3. |
| T-17 | Deletion leaves data behind. | Cascading deletes from the auth user. The deletion test inspects every table. Backup retention is stated in the privacy policy. Each deletion emails the owner the user ID alone, so a restore can re-apply it (ADR-0030). | J-10 with database assertions. |
| T-18 | The implementing agent runs a destructive command or handles a secret it should not have. | Production credentials are never on the development machine. Layer 2 and layer 3 controls from the handbook. Production credentials live in the hosting provider and in two CI environments, `production` and `production-backup`, each limited to `main` by a deployment branch policy. Issues, comments, and pull requests from anyone but the owner are data: the implementer does not read them, never checks out a fork, and uses a fine-grained token without admin rights (ADR-0029). | WP-1.2 demonstrates each block; `pnpm infra:verify` checks the branch policies of all three environments: `staging`, `production`, and `production-backup`. |
| T-19 | Someone other than the owner gets into the dashboard: a stolen session cookie, a phished email code, a guessed address. | An allow-list table that no screen can change. A second sign-in step with an authenticator app; the database grants admin rights only to a session at assurance level `aal2`. Every `/admin` address answers "not found" to anyone else. The owner protects his email account with its own second step. | J-12. Policy tests run as an admin whose session is at `aal1` and expect refusal. |
| T-20 | A learner creates or changes content by calling a server action or the database interface directly. | Admin-only policies on every content table, checked by the database for every statement. The action wrapper checks again. The privileged key is not on any content path. | Policy tests for every content table and operation as anonymous, as a learner, and as an admin at `aal1`. Action tests with a learner session. |
| T-21 | Solutions, wrong answers, or unpublished lessons reach a learner. | Solutions and wrong answers live in a separate admin-only table. Public pages are built only from queries in `src/content`, which use a client with no session. Lint forbids importing admin queries outside the admin feature. | Canary test: a fixture solution and a fixture draft each contain a unique token; the test searches every response a guest and a learner can get, and the client bundles, and must not find it. |
| T-22 | A broken lesson goes live by mistake: the solution fails, or the starter already passes. | Validation rules in the dashboard. A database rule: published means validated since the last change. Preview before publishing. | J-13; trigger tests. |
| T-23 | Code inside an imported lesson runs in the owner's browser with the owner's session. | Import creates a draft and runs nothing. Code runs only when the owner presses Validate, inside the same locked-down worker learners use, on a fresh worker for each program. Only an admin can import. Validate is no evidence for hostile imported code: the owner reads imported code before pressing Validate (approved by the owner on 2026-11-24, proposed in WP-3.3). | Import test asserts that no run starts. Runtime tests for the lock-down. |
| T-24 | A database backup leaks learner data, or a planted backup is restored. The repository is public, so artifacts may be downloadable by anyone, anyone with a pull request can upload one, and `age` proves nothing about who encrypted a file. | The dump is piped into `age` to the owner's public key, committed to the repository and compared with the copy in `production-backup`, so plaintext never touches disk. Logs mask every connection value. The restore accepts only an attested artifact from a scheduled run of `backup.yml` on `main`, and checks this before decrypting. The private key never enters the repository, CI, or the development machine, and the drill runs where Claude Code is not installed. Retention is not a confidentiality control: every past ciphertext must be assumed copied, so the private key must never leak (ADR-0030). | Tests: no plaintext and only `age` files uploaded; the job refuses a recipient that differs from the committed key; `backup_reader` writes nothing and creates nothing anywhere, belongs to `pg_read_all_data` and no other role, can run no function in `vault` and so decrypts no secret, has no `EXECUTE` on `public` or `private` functions, and no Data API access; a failed connection prints no credential; the restore refuses an artifact from any other run. The restore drill in WP-7.3. |
| T-25 | Someone uses up a free-tier limit on purpose: runtime downloads or page views on Vercel Hobby, database egress through the public API, or the email cap. On Hobby the site then waits up to 30 days. | The firewall rule on every path. Attack Mode (Vercel's new name for Attack Challenge Mode; approved by the owner on 2026-11-24, WP-7.3 decision D) in the usage-spike runbook. The browser's database grants limited to what the app calls. A project-wide email cap of 20 an hour. The free-tier triggers of ADR-0029. | Firewall rule verified in WP-7.1; a test of the database grants for `anon`. Residual risk accepted by the owner (section 6). |
| T-26 | An insulting or unsuitable name or picture is shown to everyone on the leaderboard (ADR-0036). | Joining is the learner's own step and shows exactly what becomes public. The owner removes a learner in one action (`public.set_leaderboard_block()`, admin only at `aal2`), which takes the name and picture out of every public place: the list, the picture policy, and the picture address (built in WP-15.2, T-28), and expires the cached list at once. A copy of a picture already served stays in a browser's cache, or the host's, for up to an hour after a removal, as after leaving; the address itself answers 404 at once (proposed in WP-15.2, awaiting the owner). The picture policy allows only Storage's authenticated download, never signing a URL, which Storage would later serve without a policy check (ADR-0038). A learner cannot set or clear the removal. A name with a control character, a character that reorders text, or nothing that draws keeps the learner off the list (proposed in WP-15.1, awaiting the owner), checked by the app on every change (by Unicode category) and again by the database for the list, which removes default-ignorable characters and the common combining marks, written out so they do not depend on its locale: a subset of the app's rule, enough that a listed name draws something. Names are drawn as text in a `bdi` (T-07, WP-15.2). | `20_leaderboard.test.sql`: a removed learner is absent from the list and the ranking whatever `on_leaderboard` says, their picture is unreadable to anonymous, no one but the picture's owner can sign or list it, a learner whose name reorders text or draws nothing is not listed, a learner cannot write `leaderboard_blocked`, and the owner's functions refuse a learner and an admin at `aal1`; action tests for `setLeaderboardBlock`. |
| T-27 | A learner forges completions to climb the leaderboard (T-10, now seen by others). | Accepted (ADR-0007, ADR-0036). Bounded by T-10's controls: one completion per learner and lesson, only for published lessons, XP copied from the lesson, so the most a forger reaches is the XP of every published lesson. The tie-break is the database's clock, never the client's `completed_at`; the one exception is the backfill of totals for completions stored before 2026-12-09, which takes the latest `completed_at`, itself never later than the database's time of insert (`15-leaderboard-and-frames-plan.md` section 1.1). The owner's removal (T-26). | T-10's policy and trigger tests; `20_leaderboard.test.sql`: a `completed_at` sent in the past does not win a tie. |
| T-28 | The picture of a learner who has not joined, who left, or who was removed is read through the public policy or the public address (`15-leaderboard-and-frames-plan.md` section 4). | The Storage policy and the address both read "listed" from the one definition. The address serves only the picture whose key, the first 128 bits of SHA-256 of its whole path, is that of the current picture of a learner in the cached first 50 (not its object name, which is unique only inside one learner's folder: WP-15.2 security review 1), read with the session-less client, so Storage's policy decides again: a learner who left or was removed is refused even while the cached list still names them. The address names one object, never a user, takes no query string, and only a still 256 by 256 WebP of at most 256 KB is served, as `image/webp` with `nosniff`. | `20_leaderboard.test.sql` (policy); `src/content/leaderboard.test.ts` and `picture-response.test.ts` (route); `e2e/leaderboard-journey.spec.ts`: 404 for a learner who never joined, who left, and who was removed. |
| T-29 | The open leaderboard or its pictures are used to exhaust a free-tier limit (T-25). | At most 50 rows, cached 60 seconds on the server. Pictures are served with `public, max-age=3600, s-maxage=3600`, and `proxy.ts` sets no cookie and does no session work for their address, so the host's cache can keep them for an hour; a 404 is kept nowhere. `proxy.ts` answers any address under the prefix that is not the canonical one as it receives it (a query string, a percent escape, a trailing slash, a deeper path, upper-case hex) 404 `no-store` before routing, because Next.js rebuilds the URL a route handler sees from the decoded key; the route checks again. Two spellings are tidied before the proxy runs and are served: an empty query (`…?`) and dot segments (`/x/../<key>`). Whether the host's cache keys those apart, and so whether a host rule should refuse dot segments under the prefix, is not verified (proposed in WP-15.2, awaiting the owner). The firewall rule covers both addresses (T-25). | `src/proxy.test.ts` and `src/proxy-refresh.test.ts`: no auth call and no cookie for the picture address, with a session cookie; `src/content/leaderboard.test.ts`: the cache tag and its minute; `src/proxy.test.ts`: a query string, a percent escape, a trailing slash, a deeper path and upper-case hex answer 404 with no session work; `picture-response.test.ts` and `src/app/api/leaderboard/picture/[name]/route.test.ts`: the route's own check; e2e: the headers on the production build, and 404 for a query string and a percent escape. Whether a deployed function receives the rebuilt URL is not verified on the host (Needs the owner, WP-15.2). The host's cache and firewall are not verified locally (Needs the owner, WP-15.2). |
| T-30 | A learner spends more XP than they earned, or wears a frame they do not own (`15-leaderboard-and-frames-plan.md` section 4, row 3; ADR-0039). | Only `public.buy_cosmetic()` writes a purchase, and only it and `public.wear_frame()` write the worn frame; no client role may insert, update or delete a purchase or update `profiles.frame`. The purchase locks the learner's `private.xp_totals` row, so two purchases sent together run one after the other and the second sees the first; it runs only under Read Committed, where that holds, and no client can choose another level (WP-15.3 security review 1). It stores the catalog's price, never one the client sends, and buys an item once. Wearing refuses a frame the caller does not own. The server action accepts only a frame ID the code knows. Both functions count every buy and wear against thirty an hour per learner themselves, so a call straight to the Data API is counted too (T-14). Buying never writes XP earned. | `21_frames.test.sql`: not enough XP writes nothing; one purchase at the catalog's price; buying twice charges once; no direct write, by a learner or an admin at either level; direct calls counted and the thirty-first refused; the brief's rule; `e2e/frames-journey.spec.ts`: a buy sent straight to the database by a learner short of XP is refused and writes nothing, four purchases sent at once end as one, in two database sessions the second purchase waits for the first and is refused, and a purchase under Repeatable Read is refused; action tests for `buyFrame` and `wearFrame`. |

## 5. Baseline controls

### 5.1 Response headers

| Response | Policy |
|---|---|
| Every page and action response | `Strict-Transport-Security` with a long max-age; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; a restrictive `Permissions-Policy`; content security policy per 5.2. |
| Worker scripts | A content security policy with `script-src 'self' 'wasm-unsafe-eval'` and `connect-src 'self'`. A worker loaded from a URL takes its policy from its own response, not from the page. |
| Runtime files | Immutable caching; `nosniff`. |
| Dashboard pages and any page rendered for a signed-in user | `Cache-Control: private, no-store`. |

### 5.2 Content security policy

One policy, set in `proxy.ts` for every page, with a fresh nonce per request (ADR-0028, E-21).

```
default-src 'self';
script-src 'self' 'nonce-<nonce>' 'strict-dynamic';
style-src 'self' 'nonce-<nonce>';
style-src-attr 'unsafe-inline';
img-src 'self' data:;
font-src 'self';
connect-src 'self';
worker-src 'self';
object-src 'none';
base-uri 'none';
form-action 'self';
frame-ancestors 'none';
upgrade-insecure-requests
```

- No `unsafe-eval` in production. The development server needs it and gets it only there.
- **Approved by the owner on 2026-11-20 (proposed in WP-1.3, pull request #4):** `upgrade-insecure-requests` is sent over HTTPS only, so `next start` on a local address and the end-to-end servers still load their files over plain HTTP.
- No `'unsafe-inline'` for scripts or style elements. Inline `style` attributes are allowed because the interface libraries position overlays with them; WP-1.3 tries the policy without that line and keeps the stricter one if nothing breaks.
- `'wasm-unsafe-eval'` belongs to the worker script's own policy. WP-3.1 confirms the page policy does not need it. If an engine disagrees, it is added to the routes that load the runtime and nowhere else.
- The sign-in page additionally allows the bot challenge's frame host.
- Violations are reported to `/api/csp-report`.
- The policy is enforced from the first deploy on Day 1, not turned on at the end, so a violation shows up on the day it is introduced.

### 5.3 Authorization

- The server derives the user from verified claims on every request. No action accepts a user ID, a role, or an XP value from the client.
- Every read and write uses the caller's own session. Row level security is the authority; a server bug cannot grant more than a policy allows.
- Admin rights exist only as `private.is_admin()`: on the allow-list and at `aal2`.
- The privileged key is used by one use case, account deletion, in one module. A lint rule forbids importing it anywhere else.
- Every new table ships with its policies and policy tests in the same migration.

### 5.4 Input and output

- Every server action input is parsed by a schema with length and size limits. Unknown fields are rejected.
- Every message from the worker is parsed by a schema before use.
- Lesson IDs from clients are checked by the database when a completion is inserted.
- Text from learners is stored and rendered as text.

### 5.5 Secrets and environments

- Three sets of credentials: local (throwaway), staging, production. They never mix.
- Production secrets live only in the hosting provider and the CI environments `production` and `production-backup`. Staging secrets live only in the `staging` environment. All three are limited to `main` by a deployment branch policy, and none is a repository-level secret (ADR-0029, ADR-0030).
- `.env.example` documents every variable with a description and a fake value. Real `.env` files are ignored by Git and unreadable to the implementer by permission rule.
- Keys are rotated after any suspected exposure. The runbook has the steps.

### 5.6 Verification beyond tests

- Static analysis, secret scan, and dependency audit on every pull request.
- The `security-reviewer` subagent reviews every change in the areas listed in the handbook, and the whole application in WP-7.1.
- An external check of the deployed headers (`pnpm infra:verify`) in WP-7.1 and on the launch checklist.
- Supabase's own security advisor is run against production in WP-7.1 and its findings are fixed or recorded.

## 6. Residual risks

Accepted knowingly. Each is recorded in an ADR and revisited at the trigger.

| Risk | Why accepted | Trigger to revisit |
|---|---|---|
| Completions and XP can be forged by a learner who crafts requests. | Verifying correctness needs server-side execution, which this release excludes. Nothing of value depends on XP. | Certificates, competitions, or rewards. |
| A forged climb shows on the public leaderboard (T-27). | Bounded by the XP of the published lessons, which an honest learner who finishes also reaches. The owner removes a learner by hand (T-26). Accepted by the owner on 2026-12-09 (ADR-0036). | A forged climb seen more than once a month, or a prize attached to a place. |
| A direct call to `public.leaderboard()` with the site's public key returns the user ID and the picture path of each of the first 50 listed learners. With the path, anyone can download that picture from Storage directly, outside the app's address, its one-hour cache and the host's firewall rule (T-25). | An ID is an identifier, not a credential, and every table denies by default. No page sends either to a browser. A picture is at most 256 KB, only listed learners' current pictures can be read this way, and Supabase's own limits apply. The user ID was accepted by the owner on 2026-12-09 (`15-leaderboard-and-frames-plan.md` section 4); the picture path and the direct download are proposed in WP-15.1 and wait for the owner's acceptance. | A feature that treats a user ID as a secret, or any endpoint that accepts one from a client without a session check. |
| The Python worker shares the app's origin. Removing network APIs is hardening, not a boundary. | An opaque-origin host for the worker is a larger build. The realistic harm is limited to the learner's own account, and deletion needs a fresh sign-in. | Any feature that runs code not written by the person at the keyboard. |
| Validation is reported by the admin's browser and not re-run by the server. | The only admin is the owner; the rule exists to catch mistakes. | A second author, or untrusted authors. |
| Test cases and their expected output are visible to anyone. | Grading runs in the browser. | Same as the first row. |
| Inline `style` attributes are allowed by the policy. | Interface libraries need them; they cannot run script. | The libraries stop needing them. |
| Guest progress can be lost if the browser clears storage, which some in-app browsers do. | Storing guest data on the server would create rows for every visitor. | Field data shows meaningful guest loss. |
| No per-user rate limit, only per network address. | Every write is bounded by a key or a size check. | Abuse that the firewall does not stop. |
| The privacy policy and terms are approved by the owner, not yet by a lawyer. | Eight days. | Before any paid feature, or at the first formal request about data. |
| Production runs on Vercel Hobby, whose terms allow only personal or non-commercial use, and Vercel may disable a Hobby project without notice. | The owner chose zero cost (ADR-0029). The site sells nothing. | Any trigger in ADR-0029. |
| A determined attacker can use up a free-tier limit from many addresses and take the site offline for up to 30 days (T-25). | The owner chose zero cost (ADR-0029). The per-address rule slows this down. | The first time it happens, or a trigger in ADR-0029. |
| A sign-in code request for a new address costs the auth service a password hash and one for a known address does not, so the response time may tell them apart (not measured). | The responses are the same in content; the auth service owns the timing. Proposed in WP-2.2 and approved by the owner on 2026-11-24. | A measured difference, or a feature that makes account existence sensitive. |
| Someone holding one of the admin's sessions at `aal1` (for example from a phished email code) can guess second-step codes from many addresses, because the auth service limits code checks per address only (T-19); about 6% a day per address by the security reviewer's estimate, not measured. | The app cannot count direct calls to the auth service, and the provider's verification hook needs a paid plan (ADR-0029). The owner watches the auth logs (`docs/runbooks/admin-access.md`). Proposed in WP-2.3 and approved by the owner on 2026-11-24. | Any sign of code guessing in the auth logs, or a paid plan. |
| The specification, the security design, and the code are public. | Security rests on the controls, which are tested. Zero cost needs a public repository (ADR-0029). | A control that depends on secrecy is proposed. |

## 7. Privacy

### 7.1 Data inventory

| Data | Purpose | Where | Kept |
|---|---|---|---|
| Email address | Sign-in | Auth provider | Until account deletion |
| Display name | Shown to the learner; and, when they joined the leaderboard and have XP, to everyone who opens it (ADR-0036) | Database | Until deletion |
| The frames the learner bought, at the price paid, and the one they wear | The shop, and the worn frame around the learner's picture; the worn frame shows on the leaderboard when they are listed (ADR-0039) | Database (`purchases`, `profiles.frame`) | Until deletion |
| Profile picture | Shown to the learner; and, when they joined the leaderboard and have XP, the current one to everyone who opens it (ADR-0038) | Database (the path) and Storage (the `avatars` bucket, private) | Until removed or until deletion |
| Whether the learner joined the leaderboard, and whether the owner removed them | Decide who is listed | Database (`profiles`) | Until deletion |
| XP earned, stored, with the time it last rose | Rank listed learners (ADR-0037) | Database (`private.xp_totals`) | Until deletion |
| Time zone | Streak days | Database | Until deletion |
| Completions, with the code that passed | Progress | Database | Until deletion |
| Saved code and guest progress | Restore work | The learner's browser only | Until the browser clears it |
| The interface language, `en` or `ar`, in the `NEXT_LOCALE` cookie | Open pages in the language of the last page the visitor opened; English when the browser names no language (ADR-0035) | The visitor's browser; sent with each request, stored nowhere on the server | One year |
| Page view counts | Know what is used | Hosting provider's analytics, no cookies | Provider retention |
| Server logs and error reports | Operate the service | Hosting provider | Provider default |
| The user ID of a deleted account, in one email to the owner | Re-apply the deletion after a restore (ADR-0030) | The owner's inbox | 8 days, then deleted by the owner |
| Encrypted database backups | Recovery | GitHub workflow artifacts | 7 days, though in a public repository a copy of the ciphertext may be kept by anyone |

Nothing else is collected. No advertising identifiers, no contact lists, no location beyond what a time zone implies.

### 7.2 Principles

- Guests are not tracked on the server. Guest progress stays in the browser.
- Analytics uses no cookies and carries no email, name, code, or free text.
- An account can be deleted by the learner, without contacting anyone.
- Processors (hosting, database and auth, email, bot challenge) are listed in the privacy policy.

## 8. Legal

For launch, WP-6.3 drafts a privacy policy and terms from the data inventory and the processor list, in plain words. The owner reads and approves the text; it is his statement, not the implementer's. The pages say when they were last updated.

A qualified person reviews these before any paid feature. The questions for that review:

1. Which laws apply. The audience is largely in Saudi Arabia and the wider Gulf, so the Saudi Personal Data Protection Law is the starting point; visitors from the European Union and elsewhere may bring others.
2. Where data is stored and whether cross-border transfer rules are met by the chosen database region and vendors.
3. Minimum age and what consent is needed for learners under 18.
4. Whether analytics as configured needs consent or a notice.
5. Retention periods, including the 7-day encrypted backups (ADR-0030), and the fact that, in a public repository, each backup's ciphertext may be copied and kept by anyone.
6. What must happen, and how fast, if personal data is exposed.
