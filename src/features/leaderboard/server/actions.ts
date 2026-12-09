"use server";

import "server-only";
import { defineAction } from "@/infrastructure/actions/server-action";
import {
  joinLeaderboard as joinLeaderboardUseCase,
  leaveLeaderboard as leaveLeaderboardUseCase,
  MAX_MEMBERSHIP_BYTES,
  membershipInput,
} from "./membership";

// The learner's two leaderboard actions (docs/spec/15-leaderboard-and-frames-
// plan.md section 1.3). Both are counted per address and minute by the
// wrapper, like every action; a join is also counted per learner and hour
// (ten) by the use case, through the database's own counter.

export const joinLeaderboard = defineAction({
  name: "join-leaderboard",
  access: "signed-in",
  input: membershipInput,
  maxBytes: MAX_MEMBERSHIP_BYTES,
  run: (_input, { caller, services }) =>
    joinLeaderboardUseCase(caller.userId, services.leaderboard),
});

export const leaveLeaderboard = defineAction({
  name: "leave-leaderboard",
  access: "signed-in",
  input: membershipInput,
  maxBytes: MAX_MEMBERSHIP_BYTES,
  run: (_input, { caller, services }) =>
    leaveLeaderboardUseCase(caller.userId, services.leaderboard),
});
