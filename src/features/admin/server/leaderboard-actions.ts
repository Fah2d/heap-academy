"use server";

import "server-only";
import { z } from "zod";
import { leaderboardChanged } from "@/content";
import type { UseCaseResult } from "@/infrastructure/actions/define-action";
import { defineAction } from "@/infrastructure/actions/server-action";

// `setLeaderboardBlock` (docs/spec/15-leaderboard-and-frames-plan.md sections
// 0 and 1.3; ADR-0036, T-26): the owner removes a learner from the
// leaderboard, or allows them again. Admin only: the wrapper answers anyone
// else as for a missing action, and `public.set_leaderboard_block()` refuses
// anyone but an admin at aal2 again. A change expires the cached list, so the
// learner's name and picture leave every public place at once.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const setLeaderboardBlockInput = z.strictObject({
  target: z.string().regex(UUID),
  blocked: z.boolean(),
});
const MAX_BLOCK_BYTES = 128;

export const setLeaderboardBlock = defineAction({
  name: "set-leaderboard-block",
  access: "admin",
  input: setLeaderboardBlockInput,
  maxBytes: MAX_BLOCK_BYTES,
  run: async (input, { services }): Promise<UseCaseResult<null, "unavailable" | "not_found">> => {
    const { data, error } = await services.db.rpc("set_leaderboard_block", {
      target: input.target,
      blocked: input.blocked,
    });
    if (error !== null || typeof data !== "boolean") return { ok: false, error: "unavailable" };
    // False: no such learner. Nothing changed, so the cache stays.
    if (!data) return { ok: false, error: "not_found" };
    leaderboardChanged();
    return { ok: true, value: null };
  },
});
