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
// plan.md section 1.3). Each is counted twice: per address and minute by the
// wrapper, like every action, and per learner and hour (ten, both together)
// by the use case, through the database's own counter.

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
