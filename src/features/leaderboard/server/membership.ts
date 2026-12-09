import "server-only";
import { z } from "zod";
import type { UserId } from "@/domain/auth/identity";
import type { UseCaseResult } from "@/infrastructure/actions/define-action";
import type { LeaderboardStore } from "@/infrastructure/db/leaderboard-store";

// `joinLeaderboard` and `leaveLeaderboard` (docs/spec/15-leaderboard-and-
// frames-plan.md sections 1.3 and 2.4; ADR-0036). The learner's own step:
// it sets `on_leaderboard` on their own row, through their own session, so
// the profile's own-row policy decides. A join is counted against ten an
// hour per learner, in the database, before it writes. A leave is not: like
// signing out, taking one's own name and picture off the list must always
// work, and without joins there is nothing to cycle. The wrapper still counts
// both per address and minute.
//
// Neither expires the cached list. The learner sees their own row at once
// from their fresh standing; everyone else within a minute (section 0,
// Freshness). Only the owner's removal expires it.

export const membershipInput = z.strictObject({});
export const MAX_MEMBERSHIP_BYTES = 16;

export type MembershipFailure = "rate_limited" | "unavailable";

export type MembershipPorts = Pick<LeaderboardStore, "setJoined" | "countChange">;

async function save(
  userId: UserId,
  joined: boolean,
  store: Pick<MembershipPorts, "setJoined">,
): Promise<UseCaseResult<null, MembershipFailure>> {
  if ((await store.setJoined(userId, joined)) === "unavailable") {
    return { ok: false, error: "unavailable" };
  }
  return { ok: true, value: null };
}

/** Joins the leaderboard: listed once the learner has XP and the owner has not removed them. */
export async function joinLeaderboard(
  userId: UserId,
  store: MembershipPorts,
): Promise<UseCaseResult<null, MembershipFailure>> {
  const counted = await store.countChange();
  if (counted === "refused") return { ok: false, error: "rate_limited" };
  if (counted === "unavailable") return { ok: false, error: "unavailable" };
  return save(userId, true, store);
}

/** Leaves the leaderboard. XP earned stays as it is. Never limited per hour. */
export function leaveLeaderboard(
  userId: UserId,
  store: Pick<MembershipPorts, "setJoined">,
): Promise<UseCaseResult<null, MembershipFailure>> {
  return save(userId, false, store);
}
