# ADR-0038: A listed learner's picture is public

- Status: Accepted (owner, 2026-12-09, `docs/spec/15-leaderboard-and-frames-plan.md` owner decision 2 and section 0, "Pictures"). Recorded in WP-15.1. Amends `12-profile-picture-plan.md` section 1.
- Decision due: WP-15.1
- Date proposed: 2026-12-09
- Decider: the owner
- Relates to: FR-PRF-02, T-08, T-26, NFR-SEC-06; ADR-0036

## Context

The profile picture plan kept a picture visible to its owner only: the `avatars` bucket is private and every policy names the caller's own folder. The owner decided that a leaderboard row shows the learner's real picture. Anonymous visitors cannot read `profiles`, so a policy that looks up whether a picture belongs to a listed learner needs a function with the owner's rights; anonymous has no access to the `private` schema (NFR-SEC-06), and Supabase's guidance is never to put such a function in a schema the Data API exposes.

## Decision

- The bucket stays private. One select policy on `storage.objects`, to `anon` and `authenticated`, allows an object in `avatars` exactly when it is the current `avatar_path` of a listed learner (ADR-0036) **and** the request is Storage's authenticated download (`storage.operation()` is `storage.object.get_authenticated`). An older object in the same folder, and every object of a learner who has not joined, who left, or who was removed, stays private.
- Signing a URL for someone else's picture is refused. Storage serves a signed URL later without checking any policy, so a URL minted while the learner is listed would outlive their leaving or the owner's removal. Listing is refused, because it would name every listed learner's folder, which is their user ID. A query that sets no Storage operation, such as one through the Data API, is refused.
- The check is `listing.is_listed_picture(name)`, which matches the object's folder against the primary key of `profiles` before the path, security definer, `search_path = ''`, in its own schema `listing`. The Data API does not expose `listing`, and `anon` and `authenticated` have usage on it and execute on this one function. It reads `private.listed_learners`, never `storage.objects`, so it cannot recurse into the bucket's policies.
- Leaving or being removed takes the picture out of the policy at once. A copy can stay in a browser's or the host's cache for up to an hour (WP-15.2 serves it with that cache life).
- Anyone who has a listed learner's picture path (from a direct call to `public.leaderboard()`) can download the picture from Storage directly, outside the app's address, its one-hour cache and its firewall rule. Proposed as an accepted exposure in `06-security-privacy.md` section 6; it waits for the owner's acceptance. Whether Supabase's own CDN keeps such a download for up to an hour after a removal is not verified.

## Consequences

- Gain: the leaderboard can show real pictures without a second copy of each one.
- Cost: a joined learner's picture is public; the privacy text changes in WP-15.2 and needs the owner's approval.
- Cost: one more schema to know about.
- Cost: the policy depends on the operation names Storage sets. A Storage version that renamed `storage.object.get_authenticated` would refuse every public read, and the pictures would not show (it fails closed). Checked on the local stack's Storage (`storage-api` v1.96.0), not on the hosted project.

## Alternatives considered

- **Put the check in `public`.** Lost: Supabase's guidance is never to put a security definer helper in an exposed schema, and it would be one more open RPC.
- **Grant `anon` usage on `private`.** Lost: breaks NFR-SEC-06, and every future function there would have to be checked against `anon`.
- **Copy listed pictures to a public bucket.** Lost: two copies to keep in step, and a removal would have to delete the copy before it stops showing.

## Evidence

Supabase Storage access control and database functions documentation, read 2026-12-09: policies on `storage.objects` govern downloads in private buckets; security definer helpers belong outside exposed schemas. The policy tests in `20_leaderboard.test.sql`, which set each Storage operation in turn, and the local Storage check in the WP-15.1 description (listed: 200; not joined, removed, left: 400).

## Revisit when

Public profile pages, or a second place where pictures are shown to people other than their owner.
