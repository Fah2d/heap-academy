import "server-only";
import { z } from "zod";
import type { UseCaseResult } from "@/infrastructure/actions/define-action";
import type { LeaderboardStore } from "@/infrastructure/db/leaderboard-store";

// `joinLeaderboard` and `leaveLeaderboard` (docs/spec/15-leaderboard-and-
// frames-plan.md sections 1.3 and 2.4; ADR-0036). The learner's own step:
// it sets `on_leaderboard` on their own row, through their own session, so
// the profile's own-row policy decides. Each is counted against ten joins
// and leaves an hour per learner, in the database, before it writes.
//
// Neither expires the cached list. The learner sees their own row at once
// from their fresh standing; everyone else within a minute (section 0,
// Freshness). Only the owner's removal expires it.

export const membershipInput = z.strictObject({});
export const MAX_MEMBERSHIP_BYTES = 16;

export type MembershipFailure = "rate_limited" | "unavailable";

export type MembershipPorts = Pick<LeaderboardStore, "setJoined" | "countChange">;

async function setMembership(
  userId: string,
  joined: boolean,
  store: MembershipPorts,
): Promise<UseCaseResult<null, MembershipFailure>> {
  const counted = await store.countChange();
  if (counted === "refused") return { ok: false, error: "rate_limited" };
  if (counted === "unavailable") return { ok: false, error: "unavailable" };
  if ((await store.setJoined(userId, joined)) === "unavailable") {
    return { ok: false, error: "unavailable" };
  }
  return { ok: true, value: null };
}

/** Joins the leaderboard: listed once the learner has XP and the owner has not removed them. */
export function joinLeaderboard(userId: string, store: MembershipPorts) {
  return setMembership(userId, true, store);
}

/** Leaves the leaderboard. XP earned stays as it is. */
export function leaveLeaderboard(userId: string, store: MembershipPorts) {
  return setMembership(userId, false, store);
}
