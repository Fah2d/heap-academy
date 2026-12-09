"use server";

import "server-only";
import { z } from "zod";
import { leaderboardChanged } from "@/content";
import type { UseCaseResult } from "@/infrastructure/actions/define-action";
import { defineAction } from "@/infrastructure/actions/server-action";
import { adminLeaderboard } from "./leaderboard";
import { learnerKey } from "./learner-key";

// `setLeaderboardBlock` (docs/spec/15-leaderboard-and-frames-plan.md sections
// 0, 1.3 and 2.7; ADR-0036, T-26): the owner removes a learner from the
// leaderboard, or allows them again. Admin only: the wrapper answers anyone
// else as for a missing action, and `public.set_leaderboard_block()` refuses
// anyone but an admin at aal2 again. A change expires the cached list, so the
// learner's name and picture leave every public place at once.
//
// The learner is named by their key (./learner-key.ts), never by a user ID,
// so the dashboard's page sends no user ID to the browser. The key is found
// among the rows `admin_leaderboard()` gives the admin: the first 50 listed
// learners and every removed one, which are the rows the table shows.

const setLeaderboardBlockInput = z.strictObject({
  learner: z.string().regex(/^[0-9a-f]{64}$/),
  blocked: z.boolean(),
});
const MAX_BLOCK_BYTES = 128;

export const setLeaderboardBlock = defineAction({
  name: "set-leaderboard-block",
  access: "admin",
  input: setLeaderboardBlockInput,
  maxBytes: MAX_BLOCK_BYTES,
  run: async (input, { services }): Promise<UseCaseResult<null, "unavailable" | "not_found">> => {
    const board = await adminLeaderboard(services.db);
    if (!board.ok) return { ok: false, error: "unavailable" };
    const learner = [...board.listed, ...board.removed].find(
      (row) => learnerKey(row.userId) === input.learner,
    );
    if (learner === undefined) return { ok: false, error: "not_found" };
    const { data, error } = await services.db.rpc("set_leaderboard_block", {
      target: learner.userId,
      blocked: input.blocked,
    });
    if (error !== null || typeof data !== "boolean") return { ok: false, error: "unavailable" };
    // False: no such learner any more. Nothing changed, so the cache stays.
    if (!data) return { ok: false, error: "not_found" };
    leaderboardChanged();
    return { ok: true, value: null };
  },
});
