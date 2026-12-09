import "server-only";
import { z } from "zod";
import { parseUserId, type UserId } from "@/domain/auth/identity";
import { type FrameId, parseFrameId } from "@/domain/frames";
import type { SessionClient } from "@/infrastructure/db/session-client";

// The owner's view of the leaderboard (docs/spec/15-leaderboard-and-frames-
// plan.md sections 1.3 and 2.7; ADR-0036, T-26): the first 50 listed learners
// and every removed learner, read through `public.admin_leaderboard()` with
// the admin's own session. The function answers only an admin at aal2, so
// the database decides who may read it; the page's guard runs first.

export type AdminLeaderboardRow = {
  userId: UserId;
  displayName: string;
  picturePath: string | null;
  xp: number;
  /** The frame the learner wears, or null: an ID the code does not know is null. */
  frame: FrameId | null;
};

export type AdminLeaderboard =
  | {
      ok: true;
      /** In order, each with its place. */
      listed: (AdminLeaderboardRow & { place: number })[];
      /** Removed by the owner, by name. */
      removed: AdminLeaderboardRow[];
    }
  | { ok: false };

const rows = z.array(
  z.object({
    user_id: z.string(),
    display_name: z.string(),
    picture_path: z.string().nullable(),
    xp: z.number().int().nonnegative(),
    place: z.number().int().positive().nullable(),
    blocked: z.boolean(),
    frame: z.string().nullable().transform(parseFrameId),
  }),
);

export async function adminLeaderboard(db: Pick<SessionClient, "rpc">): Promise<AdminLeaderboard> {
  const { data, error } = await db.rpc("admin_leaderboard");
  if (error !== null) return { ok: false };
  const parsed = rows.safeParse(data);
  if (!parsed.success) return { ok: false };
  const listed: (AdminLeaderboardRow & { place: number })[] = [];
  const removed: AdminLeaderboardRow[] = [];
  for (const row of parsed.data) {
    const userId = parseUserId(row.user_id);
    if (userId === undefined) return { ok: false };
    const entry = {
      userId,
      displayName: row.display_name,
      picturePath: row.picture_path,
      xp: row.xp,
      frame: row.frame,
    };
    if (row.blocked) removed.push(entry);
    else if (row.place !== null) listed.push({ ...entry, place: row.place });
    else return { ok: false };
  }
  return { ok: true, listed, removed };
}
