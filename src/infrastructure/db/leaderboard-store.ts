import "server-only";
import { z } from "zod";
import type { UserId } from "@/domain/auth/identity";
import type { Standing } from "@/domain/leaderboard";
import type { CountResult } from "@/infrastructure/actions/action-counter";
import type { SessionClient } from "./session-client";

// The caller's own place on the leaderboard, and joining and leaving it
// (docs/spec/15-leaderboard-and-frames-plan.md section 1.3; ADR-0036). Every
// call runs with the caller's own session: `leaderboard_standing()` answers
// for the session's user only, and the profile's own-row policy limits the
// join to the caller's row.

export type LeaderboardStore = {
  /** The caller's fresh standing, or null when the database cannot give it. */
  standing: () => Promise<Standing | null>;
  /** Joins (true) or leaves (false) on the caller's own row. */
  setJoined: (userId: UserId, joined: boolean) => Promise<"saved" | "unavailable">;
  /** Counts one join against ten an hour for the caller. */
  countChange: () => Promise<CountResult>;
};

type Db = Pick<SessionClient, "from" | "rpc">;

const standingRows = z
  .array(
    z.object({
      on_leaderboard: z.boolean(),
      blocked: z.boolean(),
      xp: z.number().int().nonnegative(),
      place: z.number().int().positive().nullable(),
      name_shown: z.boolean(),
    }),
  )
  .length(1);

export function supabaseLeaderboardStore(db: Db): LeaderboardStore {
  return {
    async standing() {
      // A page waits for this read, so one attempt, as for the profile's reads.
      const { data, error } = await db.rpc("leaderboard_standing").retry(false);
      if (error !== null) return null;
      const rows = standingRows.safeParse(data);
      if (!rows.success) return null;
      const [row] = rows.data;
      if (row === undefined) return null;
      return {
        onLeaderboard: row.on_leaderboard,
        blocked: row.blocked,
        xp: row.xp,
        place: row.place,
        nameShown: row.name_shown,
      };
    },

    async setJoined(userId, joined) {
      const { data, error } = await db
        .from("profiles")
        .update({ on_leaderboard: joined })
        .eq("user_id", userId)
        .select("user_id");
      // No row back means the update reached no row: the caller's own is missing.
      return error === null && data !== null && data.length === 1 ? "saved" : "unavailable";
    },

    async countChange() {
      const { data, error } = await db.rpc("count_leaderboard_change");
      if (error !== null || typeof data !== "boolean") return "unavailable";
      return data ? "allowed" : "refused";
    },
  };
}
