# 15 Leaderboard and frames

Owner's brief (2026-12-09): a leaderboard tab that counts the XP each learner has earned in total and orders learners by it. And cosmetics that a learner buys with XP, without losing anything from the total the leaderboard counts. The first cosmetics are frames around the profile picture, in different colours.

Owner decisions (2026-12-09), asked before this plan was written:

1. A learner appears on the leaderboard only after joining it, in one step, having been shown the name everyone will see.
2. A leaderboard row shows the learner's real picture, with their frame.
3. Anyone can open the leaderboard, signed in or not. It is kept out of search engines.

These reverse three earlier decisions: `00-charter.md` section 4 (leaderboards out of scope), `12-profile-picture-plan.md` section 1 (a picture is seen only by its owner), and ADR-0012 (no stored totals). ADR-0007 names leaderboards as its moment to revisit; section 0 answers it.

This file is the source for WP-15.1, WP-15.2 and WP-15.3. Everything in `05-engineering-handbook.md` holds except where section 11 replaces it. Where this file and an earlier spec disagree, this file wins, and the package that makes the change edits the earlier spec in the same pull request (section 9). Arabic strings follow `11-arabic-and-catalog-plan.md` section 2.

## 0. Decisions already made

| Topic | Decision |
|---|---|
| Two numbers | **XP earned** is the sum of a learner's completions. It never goes down, and it is the leaderboard's number. **XP to spend** is XP earned minus the prices of what the learner bought. Buying changes only the second. |
| The ranking number | Stored: `private.xp_totals`, one row per learner, kept by a trigger on `completions`. Completions are insert-only, so the total cannot drift through an update. The profile, the header and the course page keep deriving XP from completions as today, and a database test holds the two equal. A new ADR amends ADR-0012. |
| Order | XP earned, most first. With the same XP, whoever reached that total first, by the database's clock and never the client's `completed_at`. Then user ID. Places are 1, 2, 3 with no shared place. |
| Listed | A learner is listed when they joined, the owner has not removed them, and their XP is above 0. |
| Shown | The first 50 listed learners. A signed-in learner outside the 50 also sees their own row with its real place. |
| Forged completions | Still accepted (T-10, ADR-0007). The bound is unchanged: the most a forger reaches is the XP of every published lesson, which an honest learner who finishes also reaches. The owner can remove a learner from the leaderboard. No server-side grading. |
| Moderation | One control: the owner removes a learner from the leaderboard, and can allow them again. A removed learner's name and picture are public nowhere. No report button; one contact line on the page. |
| Freshness | The list is cached as data for 60 seconds. A learner sees their own join, leave, name, picture and frame at once, from their own session. Everyone else sees them within a minute. The owner's removal invalidates the cache at once. |
| Pictures | The `avatars` bucket stays private. Public reading is one new select policy, limited to the current picture of a listed learner. |
| User IDs | No user ID is sent to a browser by any page. |
| Cosmetics | Frames only. The table has a `kind` so another kind is a migration later. The catalog and its prices live in the database, added by migration; the look lives in code. No admin editor for the catalog. No refunds, gifts, trades, timed items or real money. |
| Frames | CSS only: rings drawn with tokens. Owner decision for `CLAUDE.md` rule 6: a ring is not an illustration and not a brand asset. No animation, no glow, no gradient. A two-colour ring has a hard edge between its halves. |
| One accent | Frame colours are a named exception to `DESIGN.md` "one accent": they appear only as an avatar's ring. Amber is not a frame colour, because amber is the focus ring. |
| Guests | A guest sees the leaderboard and cannot join or buy. XP held on a device is not ranked. |
| Not touched | The runtime, the grader, the statechart, the lesson workspace, sign-in, how a completion is recorded, the content tables. |
| Order | WP-15.1 → WP-15.2 → WP-15.3, stacked, one after the other. One migration in 15.1, one in 15.3, none in 15.2. |

## 1. Leaderboard data (WP-15.1)

No screen changes in this package.

### 1.1 Migration

`supabase/migrations/<date after the latest>_leaderboard.sql`. Follow the style of `20261206090000_avatars.sql`: every function with elevated rights pins its search path, is revoked from every role, and is granted only where this section says.

- `private.xp_totals`: `user_id uuid primary key references auth.users (id) on delete cascade`, `xp integer not null check (xp > 0)`, `reached_at timestamptz not null`. Row level security on, no policy, no grant, as `private.avatar_changes` has. Index on `(xp desc, reached_at, user_id)`.
- A trigger after insert on `public.completions`, for each row, security definer: adds `new.xp` to the learner's row, creating it if needed, and sets `reached_at` to the database's `now()`.
- Backfill in the same migration: one row per learner who has completions, `sum(xp)` and `max(completed_at)`.
- `profiles.on_leaderboard boolean not null default false`. `grant update (on_leaderboard)` to `authenticated`; the existing own-row policy limits it.
- `profiles.leaderboard_blocked boolean not null default false`. No grant to learners. Only `set_leaderboard_block` writes it.
- "Listed" is written once, in one private function or view, and everything below reads it: `on_leaderboard`, not `leaderboard_blocked`, and a row in `xp_totals`.
- `public.leaderboard()`: security definer, stable. Returns the first 50 listed learners in order: `place integer`, `user_id uuid`, `display_name text`, `xp integer`, `picture_path text` (the learner's `avatar_path`, or null). Granted to `anon` and `authenticated`. The server uses `user_id` and `picture_path`; neither reaches a browser (section 4, the accepted exposure).
- `public.leaderboard_standing()`: for the caller only. Returns `on_leaderboard`, `blocked`, `xp`, and `place` (null unless listed; the place is counted over every listed learner, not only the 50). Granted to `authenticated`.
- `public.admin_leaderboard()`: answers only when `private.is_admin()`. The first 50 listed learners and every removed learner: `user_id`, `display_name`, `picture_path`, `xp`, `place`, `blocked`.
- `public.set_leaderboard_block(target uuid, blocked boolean)`: answers only when `private.is_admin()`.
- A policy on `storage.objects`, for select, to `anon` and `authenticated`: `bucket_id = 'avatars'` and the object is the current `avatar_path` of a listed learner. The check runs in a security definer function, because `anon` cannot read `profiles`. Read the note on recursion in the avatars migration before writing it.

Check the current Supabase documentation for Storage policies and for function grants before writing any of this.

### 1.2 Database tests

`supabase/tests/database/20_leaderboard.test.sql`:

- For every learner, `xp_totals.xp` equals `sum(completions.xp)`: after one insert, after several in one statement, after a merge of many, and after a user is deleted (no row left).
- No client role can read or write `xp_totals`.
- The order, with two learners on the same XP, and with `completed_at` sent in the past by the later one (it does not win).
- `leaderboard()` as `anon`: only listed learners, never more than 50, in order.
- A learner cannot set `leaderboard_blocked`, and cannot set another learner's `on_leaderboard`.
- A removed learner is absent whatever `on_leaderboard` says.
- `leaderboard_standing()` for a listed learner, a learner who has not joined, a removed learner, a joined learner with no XP, and a learner outside the first 50.
- The two admin functions refuse a learner, and an admin at `aal1`.
- Storage: `anon` reads a listed learner's current picture; not the picture of a learner who has not joined; not a removed learner's; not an older object in a listed learner's folder.
- `06_backup_reader.test.sql` and `13_account_deletion.test.sql` still pass, and the deletion test names the new table.

### 1.3 Code

- `src/domain/leaderboard.ts`, pure, with unit tests: the row type, and `viewerList(rows, standing)`, which builds the list one viewer sees from the cached 50 and the viewer's own fresh standing. Rule: take the viewer's cached row out if it is there; if the fresh standing is listed with a place of 50 or less, put the viewer's row at that place; number the rows 1 to n; cut to 50; if the viewer is listed outside the 50, return their row separately with its real place. Tests: a guest; not joined; just joined and not yet in the cache; left and still in the cache; moved up; outside the 50; removed.
- `src/content/leaderboard.ts`: the public read, with the session-less client and the same data cache the other `src/content` queries use. Tag `leaderboard`, 60 seconds. Parsed by a schema.
- `src/infrastructure/db/leaderboard-store.ts`: the caller's standing, join and leave, with the caller's session.
- `src/features/leaderboard/` (a new feature; add it to the module table of `02-architecture.md` section 4): use cases `joinLeaderboard` and `leaveLeaderboard` behind the action wrapper, with the existing action counter at 10 an hour per learner.
- `src/features/admin/server`: `adminLeaderboard` and `setLeaderboardBlock`, behind the admin wrapper. A change invalidates the `leaderboard` tag.
- `src/infrastructure/db/database.types.ts` regenerated.
- WP-15.2 is the first caller of these. If a lint rule refuses an export with no caller, keep the unit and its tests and add the export in 15.2; say so in the description.

### 1.4 Decision records

With the `adr` skill, each `Accepted (owner, 2026-12-09)`:

- A public leaderboard that learners join. Replaces the charter's out-of-scope row, and answers ADR-0007's "Revisit when".
- A stored XP total for ranking and spending. Amends ADR-0012.
- A listed learner's picture is public. Amends `12-profile-picture-plan.md` section 1.

## 2. Leaderboard page (WP-15.2)

### 2.1 Route

`/leaderboard`, and `/ar/leaderboard`. `src/app/[locale]/leaderboard/page.tsx` stays thin. It has its own title and description, is excluded from indexing the way the profile is, is absent from the sitemap, and gets the icons and no social tags. It renders per request like every page.

### 2.2 Header

The main navigation gets a second link, Leaderboard, after Courses. One component replaces the five places that pass `<CoursesNavLink />` today. `aria-current="page"` only on the leaderboard itself. At 320 px, in both languages, signed in and signed out, the header does not scroll sideways and every link keeps its 44 px target. The lesson workspace's bar does not change.

### 2.3 The page

In order: the `h1`; one lede line; the join panel (2.4); the list; the contact line.

The list is an `ol` inside one panel (`--surface`, 1 px `--border-strong`, radius 8), a hairline between rows, each row at least 56 px tall:

- The place, in tabular numerals, `--text-dim`. The first three are `--text` at weight 600. No medals, crowns, cups or emoji.
- The `Avatar` at 40 px: a new size `row`, token `--spacing-avatar-row`. Its `alt` is empty, because the name is beside it.
- The name in a `bdi`, cut with an ellipsis when it does not fit.
- The XP at the inline end, tabular.

The viewer's own row: `--surface-2`, the current-item marker at the inline start, a `Badge` with the word from `leaderboard.you`, and `aria-current="true"`. Colour is not the only sign.

A viewer listed outside the 50: under the list, a heading from `leaderboard.yourPlace` and their one row with its real place.

States: empty; could not load (an error `Notice` in the list's place, the rest of the page still drawn); one row; 50 rows; names of 40 characters in Arabic, in Latin and mixed; the viewer in the list; the viewer below it; a guest; joined with no XP; removed.

### 2.4 Join and leave

| Viewer | The panel shows |
|---|---|
| Guest | `leaderboard.guest` and a sign-in link that returns to `/leaderboard` (FR-AUTH-04). |
| Signed in, not joined | Their avatar and name, and the page's one primary button, `leaderboard.join.action`. It opens a `ConfirmDialog` that shows the name and the picture exactly as everyone will see them, with `join.body`, and a link to the profile (`join.edit`). |
| Joined, no XP yet | `leaderboard.join.needXp` and the leave control. |
| Joined and listed | `leaderboard.joined` with the name and the place, and a quiet `leaderboard.leave.action` that opens a `ConfirmDialog`. |
| Removed by the owner | `leaderboard.blocked` with the contact address. No join control. |

Results are announced in a live region: joined, left, could not save (nothing changed), too many changes this hour, the sign-in has ended. After joining, the viewer's own row is in the list at once (section 1.3).

### 2.5 Public pictures

- `GET /api/leaderboard/picture/[name]`, where `name` is the 32 hex characters of an object's name. It serves only the picture of a learner in the current first 50, found by matching `name` against the cached list, so no user ID is in any address. It reads Storage with the session-less client.
- Answer: `Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, `Cache-Control: public, max-age=3600, s-maxage=3600`. Anything else: 404 with `no-store`.
- The proxy does no session work for this address and sets no cookie on it, or the host's cache will not keep it. An integration test covers it, as 14.1 did for the image file addresses.
- Rows after the tenth load their picture lazily. Every picture has a fixed width and height. `unoptimized` stays. The content security policy does not change.
- The viewer's own picture, in the join panel and in their own row, still comes from `/api/avatar`.
- The description states the measured transfer size of the page with 50 pictures.

> **Proposed in WP-15.2, awaiting the owner:** the address's last segment is the first 128 bits of SHA-256 of the picture's whole path, not its object name. An object name is unique only inside one learner's folder, and a learner picks their own, so a learner listed above another could store a picture under the other's name and have it served at the other's address (WP-15.2 security review 1, BLOCKER). The proxy skips session work only for the prefix and one 32-hex key, written exactly so, and answers any other address under the prefix 404 before routing (a query string, a percent escape, a deeper path); the route checks again.

### 2.6 Profile

When the learner has joined, one line under the name and picture: `profile.onLeaderboard`, with a link to the leaderboard. Nothing else on the profile changes in this package.

### 2.7 Admin

The Learners page gains a section, Leaderboard:

- A table of the first 50 listed learners: place, picture, name, XP, and "Remove from leaderboard" behind a `ConfirmDialog`.
- A table, Removed: name, and "Allow again".

Strings go in `src/messages/admin.ts`, in English, like the rest of the dashboard. A removed learner shows the initial only.

### 2.8 Legal text

In `src/messages/legal.ts`, with the page's date and `legal.test.ts` updated. The words below are this plan's; the owner approves them (O-1).

- The display name line becomes: "Your display name, which you see on your profile and can change. If you join the leaderboard, everyone who opens it sees your name."
- The picture line becomes: "Your profile picture, if you add one. We store it privately, and only you see it, unless you join the leaderboard: then everyone who opens the leaderboard sees it. We delete it when you remove it or delete your account."
- A new item after it: "Whether you joined the leaderboard. When you have joined and completed a lesson, the leaderboard shows your display name, your picture and your XP to everyone, signed in or not. You can leave at any time, and they stop showing within a minute. A copy of the picture can stay in a browser's cache, or our host's, for up to an hour."
- Terms, one new line: "A name or a picture on the leaderboard must not insult or threaten anyone, and must be suitable for young learners. We can remove a learner from the leaderboard."

## 3. Frames (WP-15.3)

### 3.1 Migration

`supabase/migrations/<date after the latest>_frames.sql`:

- `public.cosmetics`: `id text primary key` (lower-case letters, digits and hyphens, 2 to 40 characters), `kind text not null check (kind = 'frame')`, `price integer not null check (price between 1 and 100000)`, `position integer not null unique`, `active boolean not null default true`. Select for `anon` and `authenticated` where `active`. No write for any client role. The rows of section 3.2 are inserted here.
- `public.purchases`: `user_id uuid references auth.users (id) on delete cascade`, `cosmetic_id text references public.cosmetics (id) on delete restrict`, `price integer not null check (price > 0)`, `purchased_at timestamptz not null default now()`, primary key `(user_id, cosmetic_id)`. A learner selects their own rows. No insert, update or delete for any client role.
- `profiles.frame text null references public.cosmetics (id)`. No update grant to learners.
- `public.buy_cosmetic(cosmetic text)`: for the caller. In one transaction it locks the caller's `xp_totals` row, works out XP to spend (`xp` minus the sum of the caller's purchase prices), and answers `not_found` (no such active row), `already_owned`, `not_enough_xp`, or `bought`. On `bought` it inserts the purchase with the price copied from the catalog and sets `profiles.frame` to it. A later price change does not touch a past purchase.
- `public.wear_frame(cosmetic text)`: for the caller. Sets `profiles.frame` to an owned frame, or to null when given null. Refuses a frame the caller does not own.
- `public.leaderboard()` and `public.admin_leaderboard()` are replaced to return `frame` as well.

Database tests, `21_frames.test.sql`:

- Not enough XP: refused, and nothing is written.
- Enough: one purchase row with the catalog's price, and the frame is worn.
- Buying the same frame twice: `already_owned`, charged once.
- An inactive or unknown ID: `not_found`.
- XP to spend never goes below 0: two purchases sent together by a learner who can afford one end as one purchase. If the database test tool cannot hold two transactions open, a test under `pnpm test:db` or the stack e2e does, and the description says which.
- Wearing an owned frame, refusing one that is not owned, taking a frame off.
- A learner cannot insert, update or delete a purchase directly, cannot update `profiles.frame` directly, and cannot read another learner's purchases.
- **The brief's rule:** a purchase leaves `xp_totals`, `leaderboard()` and `leaderboard_standing()` exactly as they were.
- Deleting the account removes the purchases; `13_account_deletion.test.sql` and J-10 name the new table.

### 3.2 The catalog

New tokens in `src/ui/tokens.css`. Each measures at least 5.5 to 1 on `--bg`, `--surface`, `--surface-2` and `--surface-3` (measured for this plan; `tokens-contrast.test.ts` holds each at 3 to 1 or more on those four).

| Token | Value |
|---|---|
| `--frame-sky` | `#5AA7E0` |
| `--frame-mint` | `#5FC7A6` |
| `--frame-rose` | `#E58AA6` |
| `--frame-violet` | `#A48BE0` |
| `--frame-lime` | `#B5CC5A` |
| `--frame-silver` | `#C9CED6` |

| ID | Name | Look | Colours | Price |
|---|---|---|---|---|
| `ring-sky` | Sky ring | One solid ring | sky | 30 |
| `ring-mint` | Mint ring | One solid ring | mint | 30 |
| `ring-rose` | Rose ring | One solid ring | rose | 30 |
| `ring-violet` | Violet ring | One solid ring | violet | 30 |
| `double-silver` | Silver double ring | Two thin rings | silver | 60 |
| `dash-lime` | Lime dashed ring | Twelve dashes | lime | 60 |
| `split-sky-rose` | Sky and rose ring | Two halves, a hard edge between them | sky, rose | 120 |
| `split-mint-violet` | Mint and violet ring | Two halves, a hard edge between them | mint, violet | 120 |

The Python course carries 280 XP over 21 lessons (10, 15 or 20 a lesson). So the first frame comes after two or three lessons, and the whole catalog costs 480, more than one course gives. Names, colours and prices are the owner's to change (O-2).

### 3.3 The look

- `Avatar` gains `frame?: FrameId` and the sizes `row` (40 px) and `shop` (56 px).
- The ring sits outside the picture, with a gap that shows the surface behind it. The picture keeps its size. Ring and gap, by avatar size: 28 px → 2 and 2; 40 px → 2 and 2; 56 px → 3 and 3; 96 px → 4 and 4. As tokens.
- `src/ui/frame.css`, selected by a `data-frame` attribute. An ID the code does not know draws no ring.
- No animation. Under forced colours the ring is `CanvasText`. The focus ring is still drawn outside it, on the link.
- The frame has no text alternative where the learner's name is beside the avatar. In the shop the card names it.
- Where it shows: the header, the profile, every leaderboard row, the join dialog, the admin table.
- `src/domain/frames.ts`, pure, with unit tests: the `FrameId` list; `xpToSpend(earned, purchases)`; `frameOffer(toSpend, item, owned, worn)`, which answers wearing, owned, can buy, or short by n.
- A test fails when an active catalog row has no look, or no name in either message catalog.

### 3.4 The shop, on the profile

- The numbers panel gains a fourth number, `profile.xpToSpend`. Below 768 px the four sit two to a row.
- A new section, `profile.frames.heading`, between the numbers panel and the courses, with one line, `profile.frames.intro`.
- A grid of cards, two columns below 768 px and four from 768 px. Each card: the learner's own picture or initial at 56 px inside the frame, the frame's name, its price, and one state:

| State | The card shows |
|---|---|
| Wearing | The word from `frames.wearing` with the pass icon, and a quiet `frames.takeOff`. |
| Owned | A secondary button, `frames.wear`. |
| Can buy | A secondary button, `frames.buy`. It opens a `ConfirmDialog`: `frames.buyTitle`, `frames.buyBody` with the XP that will be left. Buying wears the frame. |
| Short | `frames.need` with the missing XP, in `--text-dim`. No button. |

- Results in a live region: bought and wearing, wearing, taken off, could not save (nothing changed), not enough XP (the balance changed somewhere else), the sign-in has ended. After each, the numbers, the cards and the header's avatar are right without a reload.
- No primary button in this section. A new account sees the section with every card short.
- Server actions `buyFrame` and `wearFrame` in `src/features/profile/server`, behind the action wrapper, with the existing action counter at 30 an hour per learner.
- The leaderboard's lede gains its second sentence (`leaderboard.ledeSpend`).

### 3.5 Legal text and decision record

- Privacy, one new item: "The frames you bought with XP, and the one you wear. A frame you wear shows on the leaderboard if you joined it." The leaderboard item of section 2.8 gains "your frame". The owner approves (O-1).
- One decision record: XP is earned once and spent separately.

## 4. Threats

New rows in `06-security-privacy.md` section 4, each with the next free ID and the test that covers it:

| Threat | Control |
|---|---|
| An insulting or unsuitable name or picture is shown to everyone. | Joining is the learner's own step and shows exactly what becomes public. The owner removes a learner in one action, which takes the name and picture out of every public place. Names are drawn as text in a `bdi` (T-07). |
| The picture of a learner who has not joined, or who was removed, is read through the new policy or the new address. | The policy and the route both read "listed" from the one definition. Policy tests, a route test, and an e2e 404. |
| A learner spends more XP than they earned, or wears a frame they do not own. | Only the two functions write purchases and the worn frame. The purchase locks the learner's total. Tests of section 3.1. |
| A learner forges completions to climb (T-10, now seen by others). | Accepted. Bounded by the XP of the published lessons. The owner's removal. Add it to section 6, residual risks. |
| The open function or the pictures are used to exhaust a free-tier limit (T-25). | 50 rows at most, cached 60 seconds on the server. Pictures cached by the host for an hour. The firewall rule covers both addresses. |

Accepted exposure: a direct call to `public.leaderboard()` with the site's public key returns the user ID of each of the first 50 listed learners. An ID is an identifier, not a credential, and every table denies by default. No page sends it to a browser. Record it in section 6.

## 5. States to build and capture

English and Arabic, at 375, 768 and 1280, into `docs/reports/screens/WP-15.x/`. Add what is needed to the development galleries under `src/app/dev/`.

- 15.2: every state of sections 2.3 and 2.4; both dialogs; the header with the new link at 320, 375 and 1280, signed in and out; the admin section with rows, with none, and with a removed learner; the profile line.
- 15.3: the shop with every card state; the dialog; each of the eight frames at 28, 40, 56 and 96 px on a picture and on an initial; the leaderboard with framed rows; the header with a frame; the profile's four numbers.

Look at every capture. Run axe on each state. At 320 px no page scrolls sideways. Every control is at least 44 by 44 px.

## 6. Tests that must change, and how

Change a test only where this file changes the behaviour it describes, and say which lines of this file justify each change. Do not delete a test whose behaviour still exists.

- New: the database tests of sections 1.2 and 3.1; the domain tests of 1.3 and 3.3; the picture route and its proxy test; `tokens-contrast.test.ts` for the frame tokens.
- `src/app/indexing.test.ts`: `/leaderboard` is excluded, in both languages. `sitemap.test.ts`: it is absent.
- `src/app/layout.test.tsx`, `shell.test.tsx` and the catalog tests that read the header: two links.
- `avatar.test.tsx`: the new sizes, each frame, an unknown ID.
- `legal.test.ts`: the new sentences.
- `src/messages`: both catalogs keep the same keys, and `arabic-style.test.ts` passes on the new strings.
- e2e: a journey in which a guest sees the seeded list and the sign-in prompt, a learner joins and sees their own row at once, sets a picture that a second, signed-out browser can load once the learner is in the list, leaves, and the picture's address then answers 404 on a fresh request; a journey in which a learner without enough XP sees "short", earns XP, buys, wears, takes off, and their place and XP earned do not change; the owner removes a learner and allows them again. No raised timeout and no sleep to wait out the 60-second cache: seed listed learners, and say in the description how each check sees fresh data.
- J-10: the new tables are in its list, and a deleted learner is gone from the leaderboard.
- Find every journey that reads the header or the profile's numbers with a search before changing any.

## 7. New messages

Arabic is a first pass that the owner corrects (O-3).

| Key | English | Arabic |
|---|---|---|
| `shell.leaderboardLink` | Leaderboard | المتصدرون |
| `leaderboard.title` | Leaderboard | لوحة المتصدرين |
| `leaderboard.description` | The learners with the most XP on Heap Academy. | أكثر المتعلمين جمعًا لنقاط XP في Heap Academy. |
| `leaderboard.heading` | Leaderboard | لوحة المتصدرين |
| `leaderboard.lede` | Learners in order of the XP they earned. With the same XP, whoever got there first comes first. | المتعلمون مرتبون حسب نقاط XP التي جمعوها. وإذا تساوت النقاط يتقدم من وصل إليها أولًا. |
| `leaderboard.ledeSpend` | Spending XP on frames does not change your place. | شراء الإطارات بنقاط XP لا يغيّر ترتيبك. |
| `leaderboard.place` | Place {place, number} | المركز {place, number, latn} |
| `leaderboard.xp` | {xp, number} XP | {xp, number, latn} XP |
| `leaderboard.you` | You | أنت |
| `leaderboard.yourPlace` | Your place | مركزك |
| `leaderboard.empty` | Nobody has joined the leaderboard yet. | لم ينضم أحد إلى اللوحة بعد. |
| `leaderboard.loadFailed` | We could not load the leaderboard. Try again. | لم نتمكن من عرض اللوحة. حاول مرة أخرى. |
| `leaderboard.guest` | Sign in to join the leaderboard. | سجّل الدخول لتنضم إلى اللوحة. |
| `leaderboard.join.action` | Join the leaderboard | انضم إلى اللوحة |
| `leaderboard.join.title` | Join the leaderboard? | تنضم إلى اللوحة؟ |
| `leaderboard.join.body` | Everyone who opens the leaderboard will see your name, your picture and your XP. You can leave at any time. | كل من يفتح اللوحة سيرى اسمك وصورتك ونقاط XP. وتستطيع الخروج منها متى شئت. |
| `leaderboard.join.edit` | Change your name or picture first | غيّر اسمك أو صورتك أولًا |
| `leaderboard.join.needXp` | You joined. Complete a lesson to appear on the leaderboard. | انضممت. أكمل درسًا ليظهر اسمك في اللوحة. |
| `leaderboard.joined` | You are on the leaderboard as {name}, in place {place, number}. | أنت في اللوحة باسم {name}، في المركز {place, number, latn}. |
| `leaderboard.leave.action` | Leave the leaderboard | اخرج من اللوحة |
| `leaderboard.leave.title` | Leave the leaderboard? | تخرج من اللوحة؟ |
| `leaderboard.leave.body` | Your name and picture stop showing within a minute. Your XP stays yours. | يختفي اسمك وصورتك خلال دقيقة. ونقاط XP تبقى لك. |
| `leaderboard.left` | You left the leaderboard. | خرجت من اللوحة. |
| `leaderboard.blocked` | You were removed from the leaderboard. If you think this is a mistake, write to {email}. | أزلناك من اللوحة. إذا رأيت أن هذا خطأ فراسلنا على {email}. |
| `leaderboard.contact` | See a name or a picture that should not be here? Write to {email}. | رأيت اسمًا أو صورة لا تناسب؟ راسلنا على {email}. |
| `leaderboard.saveFailed` | We could not save that. Nothing changed. Try again. | لم نتمكن من الحفظ ولم يتغيّر شيء. حاول مرة أخرى. |
| `leaderboard.rateLimited` | Too many changes in one hour. Try again later. | تغييرات كثيرة في ساعة واحدة. حاول لاحقًا. |
| `leaderboard.signedOut` | Your sign-in has ended. Sign in again to continue. | انتهى تسجيل دخولك. سجّل الدخول من جديد لتكمل. |
| `profile.onLeaderboard` | Your name and picture show on the leaderboard. | اسمك وصورتك يظهران في لوحة المتصدرين. |
| `profile.xpToSpend` | XP to spend | نقاط XP المتاحة للشراء |
| `profile.frames.heading` | Frames | الإطارات |
| `profile.frames.intro` | Buy a frame with XP. It does not lower your XP earned or your place on the leaderboard. | اشتر إطارًا بنقاط XP. الشراء لا ينقص النقاط التي جمعتها ولا يغيّر ترتيبك في اللوحة. |
| `profile.frames.price` | {price, number} XP | {price, number, latn} XP |
| `profile.frames.buy` | Buy | اشتر |
| `profile.frames.wear` | Wear | استخدمه |
| `profile.frames.wearing` | Wearing | تستخدمه الآن |
| `profile.frames.takeOff` | Take off | أزله |
| `profile.frames.need` | {missing, number} more XP needed | تحتاج {missing, number, latn} XP أخرى |
| `profile.frames.buyTitle` | Buy {frame} for {price, number} XP? | تشتري {frame} مقابل {price, number, latn} XP؟ |
| `profile.frames.buyBody` | You will have {left, number} XP left to spend. A frame cannot be returned. | سيبقى لك {left, number, latn} XP للشراء. لا يمكن إرجاع الإطار. |
| `profile.frames.bought` | {frame} is yours, and you are wearing it. | {frame} صار لك وتستخدمه الآن. |
| `profile.frames.nowWearing` | You are wearing {frame}. | تستخدم الآن {frame}. |
| `profile.frames.tookOff` | You took your frame off. | أزلت الإطار. |
| `profile.frames.notEnough` | You do not have enough XP for this frame. | نقاط XP لا تكفي لهذا الإطار. |
| `profile.frames.saveFailed` | We could not save that. Nothing changed. Try again. | لم نتمكن من الحفظ ولم يتغيّر شيء. حاول مرة أخرى. |
| `profile.frames.name.ring-sky` | Sky ring | إطار سماوي |
| `profile.frames.name.ring-mint` | Mint ring | إطار نعناعي |
| `profile.frames.name.ring-rose` | Rose ring | إطار وردي |
| `profile.frames.name.ring-violet` | Violet ring | إطار بنفسجي |
| `profile.frames.name.double-silver` | Silver double ring | إطار فضي مزدوج |
| `profile.frames.name.dash-lime` | Lime dashed ring | إطار ليموني متقطع |
| `profile.frames.name.split-sky-rose` | Sky and rose ring | إطار سماوي ووردي |
| `profile.frames.name.split-mint-violet` | Mint and violet ring | إطار نعناعي وبنفسجي |

Key names may follow the catalogs' existing nesting where it differs. Between a number and `XP` the space is a no-break space in both catalogs, as `arabic-style.test.ts` requires. Each description lists every added, changed and removed string in a table (key, en, ar).

## 8. Work packages

### WP-15.1 Leaderboard data

Depends on: `main` at or after the merge of #49. Branch `wp/15.1-leaderboard-data` from `origin/main`. Time box: one day.

If this file is not on `main` yet, the first commit of the branch adds it and `docs/runbooks/agent-loops-15.sh`, copied unchanged from the `plan-15/` folder at the top of the owner's main checkout (section 11).

Section 1 in full, the first, third and fourth rows of section 4, its spec edits (section 9).

Done when: `pnpm test:db` passes with every case of section 1.2 (output pasted); the domain function has a unit test per case of section 1.3; a learner's XP on the profile equals their `xp_totals` row in a test; nothing a learner or a guest sees has changed (`git diff --stat` shows no component, page or message catalog change); `security-reviewer` has no open blocker; `pnpm verify` and `pnpm test:e2e` pass.

### WP-15.2 Leaderboard page

Depends on: 15.1. Branch `wp/15.2-leaderboard-page` from `wp/15.1-leaderboard-data`. Time box: one day.

Section 2 in full, its messages, the second and fifth rows of section 4, its spec edits, and its share of sections 5 and 6.

Done when: a guest sees the list and the sign-in prompt in both languages; a learner joins, sees their own row at once, and leaves; a signed-out browser loads a listed learner's picture and gets 404 for a learner who has not joined, who left, or who was removed; the picture's answer carries the headers of section 2.5 and no cookie (output pasted); the owner removes and allows a learner from the dashboard, and a learner gets not-found there; no response to a guest or a learner holds a user ID (the canary test, extended); `/leaderboard` is excluded from indexing and absent from the sitemap; the header holds at 320 px in both languages; the measured transfer size with 50 pictures is in the description; axe passes on every state; `pnpm verify`, `pnpm test:db` and `pnpm test:e2e` pass; the captures exist and were looked at.

### WP-15.3 Frames

Depends on: 15.2. Branch `wp/15.3-frames` from `wp/15.2-leaderboard-page`. Time box: one day and a half.

Section 3 in full, its messages, its spec edits, and its share of sections 5 and 6.

Done when: `pnpm test:db` passes with every case of section 3.1, the brief's rule among them (output pasted); a learner buys, wears and takes off a frame in both languages, and the header, the profile and their leaderboard row show it; their XP earned and their place are the same before and after (e2e); a learner who is short has no buy control, and a forged call is refused by the database; each frame token passes `tokens-contrast.test.ts`; every active catalog row has a look and two names (test); nothing in `src/runtime`, `src/grader` or the statechart changed (`git diff --stat` pasted); axe passes on every state; `pnpm verify`, `pnpm test:db` and `pnpm test:e2e` pass; the captures exist and were looked at.

## 9. Spec edits these packages make

Each pull request carries the `spec-change` note in its description and names the IDs. Where a new requirement is needed, take the next free ID in its family.

| Where | Change | Package |
|---|---|---|
| `00-charter.md` section 4 | Leaderboards leave the out-of-scope row. Badges, an AI tutor and native apps stay. Glossary: XP earned, XP to spend, frame, listed. | 15.1 |
| `02-architecture.md` sections 4, 8, 8.1, 8.2, 8.3 | The new feature; the new table, columns, functions, trigger and policy; XP earned is derived where it is shown and stored for ranking. | 15.1 |
| `06-security-privacy.md` sections 4, 6, 7.1 | The rows of section 4 here; the two accepted risks; the inventory: the display name and the picture are public for a learner who joined. | 15.1, 15.2 |
| `12-profile-picture-plan.md` section 1 | A listed learner's picture is public. | 15.1 |
| `01-requirements.md` | A new family for the leaderboard (page, join and leave, order, the owner's removal). FR-PRF-01: the joined line. | 15.2 |
| `03-experience.md` sections 3, 4, 5 | The header's second link; the leaderboard page; the admin section. | 15.2 |
| `DESIGN.md` | The `Avatar` sizes `row` and `shop`; the leaderboard row. | 15.2 |
| `02-architecture.md` section 8; `06-security-privacy.md` section 7.1 | The catalog, purchases, the worn frame, the two functions; purchases in the inventory. | 15.3 |
| `01-requirements.md` | A new family for frames (catalog, buy, wear, XP to spend). FR-PRG-04 gains: spending never lowers XP earned. FR-PRF-01: the fourth number and the shop. | 15.3 |
| `03-experience.md` section 5.5 | The shop on the profile. | 15.3 |
| `DESIGN.md` | The frame tokens with their measured ratios; the ring's sizes; the exception to "one accent"; "Never": a frame that moves, glows or fades between colours. | 15.3 |

## 10. What only the owner can do

| ID | Step |
|---|---|
| O-1 | Read and approve the privacy and terms sentences of sections 2.8 and 3.5. |
| O-2 | Confirm the eight frames of section 3.2: names, colours, prices. A change after the deploy is a new migration. |
| O-3 | Read the Arabic strings in each description's table and correct them. |
| O-4 | After the deploy: join with your own account, check your row and picture in a signed-out window, buy a frame, then remove and allow a test account from the dashboard. |
| O-5 | Approve each production deploy. The 15.1 and 15.3 deploys each run a migration, on staging first. |

No package may do any of these, set a secret, or run against staging or production.

## 11. Running unattended

The rules of `11-arabic-and-catalog-plan.md` section 7 and `13-lesson-declutter-plan.md` section 8 apply, with these branches. In addition:

- A dependency that is pushed but not merged counts as ready.
- The owner's main checkout (`~/heap-fix`) may be on an old branch with local changes. Leave it exactly as it is: no switch, no stash, no commit, no clean there. Each package works in its own Git worktree under `.claude/worktrees/` (`wp151`, `wp152`, `wp153`), set up the way the 14.x worktrees were.
- Until 15.1 is merged this file is not on `main`. A copy of it, and of the loop script, is in `~/heap-fix/plan-15/`, which Git does not track. WP-15.1 commits both from there as its first commit (`docs(spec): plan 15, leaderboard and frames`), to `docs/spec/15-leaderboard-and-frames-plan.md` and `docs/runbooks/agent-loops-15.sh`, unchanged. 15.2 and 15.3 then read this file from their own branch.
- Packages run one after the other. They share one local Supabase stack and one dev-server port, 15.1 and 15.3 both add a migration, and 15.2 and 15.3 both edit the message catalogs.
- Local checks need Node 24.
- The three owner decisions at the top of this file and every row of section 0 are settled. Do not reopen them. Anything else that would be a question: take the option you would recommend and record it under "Decisions taken without the owner".
- Nothing in section 10 is done by a package. List what is due under "Needs the owner".
- The legal sentences, the frame names, colours and prices, and every Arabic string are the plan's, not approved text: copy them as written and list them under "Needs the owner" to confirm.
- Write the descriptions to `docs/reports/pull-requests/wp/15.1-leaderboard-data.md`, `15.2-leaderboard-page.md` and `15.3-frames.md`.

Start, on the owner's Mac: `caffeinate -dims bash ~/heap-fix/plan-15/agent-loops-15.sh`

## 12. Out of scope

Weekly or monthly leaderboards; a leaderboard per course; friends or following; public profile pages; a learner's streak on the leaderboard; badges and certificates; cosmetics other than frames (name colours, banners, titles); an admin editor for the catalog; refunds, gifts and trades; buying XP or frames with money; a report button; automatic checks of names or pictures; server-side grading; ranking guests.
