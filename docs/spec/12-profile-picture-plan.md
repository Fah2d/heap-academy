# 12 Profile names and pictures

Owner's brief (2026-12-06): learners can customize their profile with a name and a profile picture.

The display name already exists and can be edited on the profile page (FR-PRF-02, `src/features/profile/components/display-name.tsx`). This plan makes the name easy to find and adds a picture. It is the source for WP-12.1. Everything in `05-engineering-handbook.md` holds except where section 6 replaces it. Arabic strings follow `11-arabic-and-catalog-plan.md` section 2.

Owner decision for `CLAUDE.md` rule 6: a picture a learner uploads is their own content, not a brand asset. The default picture is the learner's initial on a plain circle, not an illustration.

## 1. Who sees a picture

Only its owner. There are no public profiles, so a picture appears only in the signed-in learner's own header and profile page. This keeps a young audience's photos private and needs no moderation tool. If public profiles come later, visibility and moderation are a new decision.

> **Amended by the owner on 2026-12-09 (ADR-0038, `15-leaderboard-and-frames-plan.md` sections 0 and 1.1):** the current picture of a listed learner, one who joined the leaderboard, was not removed by the owner, and has XP, is public: anyone who opens the leaderboard sees it. Every other picture, and every older object in a listed learner's folder, stays seen only by its owner. The owner can remove a learner from the leaderboard, which takes the picture out of every public place.

## 2. Storage

- One private Supabase Storage bucket, `avatars`, created by a migration (`insert into storage.buckets ... on conflict do nothing`) with `public = false`, `file_size_limit = 262144` (256 KB), `allowed_mime_types = '{image/webp}'`.
- Object path: `<user_id>/<random 16-byte hex>.webp`. A new upload gets a new name, so no cache serves an old picture.
- Policies on `storage.objects` for this bucket: a signed-in user may select, insert, and delete only objects whose first folder is their own `auth.uid()`; nobody else, including anonymous clients, may do anything. No update policy: replacing means insert the new object, then delete the old.
- `profiles.avatar_path text null`, with a check that it starts with the row's own `user_id` and a `/`, and ends in `.webp`. Grant update on the column to `authenticated` with the existing own-row policy.
- pgTAP tests: user A cannot read, write, or delete under user B's folder; an anonymous client can read nothing; `avatar_path` pointing at another user's folder is refused.

## 3. Upload, replace, remove

- In the browser: the learner picks a file (`accept="image/png,image/jpeg,image/webp"`), up to 10 MB before processing. A square crop (centered, with a simple drag to reposition, keyboard arrows too) is drawn to a 256×256 canvas and exported as WebP at quality 0.85. Re-encoding through the canvas strips every metadata block, including a photo's GPS location.
- Server action `updateAvatar` (the existing wrapper): receives the WebP as `FormData`, checks it is at most 256 KB, starts with the WebP magic bytes (`RIFF....WEBP`), and decodes to 256×256 (read the VP8/VP8L/VP8X header; no image library needed). It uploads with the caller's own session client, sets `avatar_path`, then deletes the previous object. Any failure leaves the old picture in place.
- Server action `removeAvatar`: deletes the object and sets `avatar_path` to null.
- Rate limit: both actions use the existing action counter (`ACTION_COUNTER_KEY` pattern), 10 changes per hour per user.
- Account deletion (`delete-account.ts`) also deletes every object in the user's folder. Add this to its test.

## 4. Showing it

- Route handler `GET /api/avatar`: for the signed-in caller only, streams their current picture from storage with their own session; `Content-Type: image/webp`, `Cache-Control: private, max-age=3600`, `X-Content-Type-Options: nosniff`. No picture or not signed in: 404. Pages request `/api/avatar?v=<object name>` so a new picture shows at once. The content security policy stays as it is (`img-src 'self' data:`).
- `Avatar` primitive in `src/ui`: a circle at 28 px (header) or 96 px (profile), the picture, or the first letter of the display name (first grapheme, so Arabic names work) in `--text` on `--surface-3`. `alt` is empty in the header next to the visible name, and the display name on the profile page.
- Header, signed in: the avatar and the display name form the Profile link (name hidden under 640 px, link keeps an accessible name).
- Profile page: the picture at 96 px with "Change picture" and "Remove picture" (Remove only when one exists, behind the existing `ConfirmDialog`); the display name editor right beside it, so name and picture are edited in one place. States: uploading, saved, too large, not an image, failed (old picture kept).

## 5. Names

- Keep the current rules (1 to 40 characters, trimmed). Also refuse bidirectional control characters (U+202A–U+202E, U+2066–U+2069) and other control characters, so a name cannot reverse the text around it. Arabic and Latin names stay allowed. Add the cases to `src/domain/display-name` tests.
- Privacy page: add one line on the picture: stored privately, seen only by you, removed when you remove it or delete your account. Update its date and the test that quotes it.

## 6. Running unattended

Package WP-12.1, branch `wp/12.1-profile-picture` from `docs/plan-12`. The rules of `11-arabic-and-catalog-plan.md` section 7 apply, with this branch. One migration, dated after the latest. Write the description to `docs/reports/pull-requests/wp/12.1-profile-picture.md`.

Done when: a learner can set, replace, and remove a picture and change their name from the profile page in both languages; the header shows the picture or initial; another user and an anonymous client cannot read or change it (pgTAP); deleting the account removes the files (test); e2e covers upload, replace, remove, and the 404 for others; screenshots of the profile and header at 1280 and 375 in both languages; `pnpm verify`, `pnpm test:db`, `pnpm test:e2e` pass.
