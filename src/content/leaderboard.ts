import "server-only";
import { updateTag } from "next/cache";
import { z } from "zod";
import { parseUserId, type UserId } from "@/domain/auth/identity";
import { LEADERBOARD_SIZE, type LeaderboardRow } from "@/domain/leaderboard";
import type { PublicClient } from "@/infrastructure/db/public-client";
import { log } from "@/infrastructure/logging/logger";
import { contentLogRoute } from "@/infrastructure/logging/route";
import { cachedReader, type ContentResult } from "./published";

// The public leaderboard (docs/spec/15-leaderboard-and-frames-plan.md sections
// 0 and 1.3; ADR-0036): the first 50 listed learners, read through
// `public.leaderboard()` with the session-less client and kept in the data
// cache under its own tag for at most a minute (CONTENT_REVALIDATE_SECONDS).
// A learner's own join or leave does not expire it: they see their own row
// from their fresh standing (src/domain/leaderboard.ts), everyone else
// within the minute. The owner's removal expires it at once.
//
// Each row keeps the learner's user ID and picture path for the server: the
// page finds the viewer's row by the ID and serves pictures by the path.
// Neither may be sent to a browser.

/** The tag the cached list is kept under. */
export const LEADERBOARD_TAG = "leaderboard";

const leaderboardRow = z
  .object({
    place: z.number().int().min(1).max(LEADERBOARD_SIZE),
    user_id: z.string().transform((value, context): UserId => {
      const id = parseUserId(value);
      if (id === undefined) {
        context.addIssue({ code: "custom", message: "not a user ID" });
        return z.NEVER;
      }
      return id;
    }),
    display_name: z.string().min(1).max(40),
    xp: z.number().int().positive(),
    picture_path: z.string().nullable(),
  })
  // The database holds a picture path to the learner's own folder; a path
  // that is not exactly that is never served.
  .refine(
    (row) =>
      row.picture_path === null ||
      new RegExp(`^${row.user_id}/[0-9a-f]{32}\\.webp$`).test(row.picture_path),
  );

/** The first 50 listed learners in order, or a throw when the read fails. */
export async function readLeaderboard(db: PublicClient): Promise<LeaderboardRow[]> {
  const { data, error } = await db.rpc("leaderboard");
  if (error !== null) throw new Error(`leaderboard: ${error.code}`);
  const rows = z.array(leaderboardRow).max(LEADERBOARD_SIZE).parse(data);
  return rows
    .map((row) => ({
      place: row.place,
      userId: row.user_id,
      displayName: row.display_name,
      xp: row.xp,
      picturePath: row.picture_path,
    }))
    .sort((a, b) => a.place - b.place);
}

// Version 1 of the answer's shape (see the note on key parts in published.ts).
const cachedLeaderboard = cachedReader("leaderboard-1", readLeaderboard, [LEADERBOARD_TAG]);

/**
 * The cached first 50. A failed read is not kept: the page gets a failure
 * it can show, and the server logs it.
 */
export async function publicLeaderboard(): Promise<ContentResult<LeaderboardRow[]>> {
  try {
    return { ok: true, value: await cachedLeaderboard() };
  } catch {
    log({
      level: "error",
      requestId: "none",
      route: contentLogRoute("leaderboard"),
      outcome: "content-read-failed",
    });
    return { ok: false };
  }
}

/**
 * Expires the cached list, so the next view reads the database: the owner's
 * removal or allowing again shows at once (section 0, Freshness). Server
 * actions only, as for contentChanged().
 */
export function leaderboardChanged(): void {
  updateTag(LEADERBOARD_TAG);
}
