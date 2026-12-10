import "server-only";
import { updateTag } from "next/cache";
import { z } from "zod";
import { parseUserId, type UserId } from "@/domain/auth/identity";
import { AVATAR_SIZE, MAX_AVATAR_BYTES, readWebpSize } from "@/domain/avatar";
import { parseFrameId } from "@/domain/frames";
import { LEADERBOARD_SIZE, type LeaderboardRow } from "@/domain/leaderboard";
import {
  createPublicClient,
  type PublicClient,
  publicDatabaseAddress,
} from "@/infrastructure/db/public-client";
import { log } from "@/infrastructure/logging/logger";
import { contentLogRoute } from "@/infrastructure/logging/route";
import { pictureKey } from "./picture-key";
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
    // An ID the code does not know draws nothing, so it becomes none here.
    frame: z.string().nullable().transform(parseFrameId),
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
      frame: row.frame,
    }))
    .sort((a, b) => a.place - b.place);
}

// Version 2 of the answer's shape, with the worn frame (see the note on key
// parts in published.ts).
const cachedLeaderboard = cachedReader("leaderboard-2", readLeaderboard, [LEADERBOARD_TAG]);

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

// ---------------------------------------------------------------------------
// The pictures of listed learners (docs/spec/15-leaderboard-and-frames-plan.md
// section 2.5; ADR-0038): `GET /api/leaderboard/picture/<key>` serves the
// picture whose key is `key`, only when it is the current picture of a
// learner in the cached first 50. Storage is read with the session-less
// client, so its policy, which reads "listed" from the one definition,
// decides again.
//
// The key is a digest of the picture's whole path, not its object name: an
// object name is unique only inside one learner's folder, and a learner picks
// their own, so a learner listed above another could store a picture under the
// other's name and have it served at the other's address (WP-15.2 security
// review 1, BLOCKER). A digest of the path names exactly one object, carries
// no user ID, and changes with every new picture.

/** The private bucket of profile pictures (supabase/migrations/20261206090000_avatars.sql). */
const AVATAR_BUCKET = "avatars";

/** A picture's key: 32 lower-case hexadecimal characters. */
const PICTURE_KEY = /^[0-9a-f]{32}$/;

/** Reads one object with the session-less client, or null. */
async function downloadPicture(db: PublicClient, path: string): Promise<Uint8Array | null> {
  const { data, error } = await db.storage.from(AVATAR_BUCKET).download(path);
  if (error !== null) return null;
  return new Uint8Array(await data.arrayBuffer());
}

/**
 * The picture whose key is `key`, when it is the current picture of a learner
 * in the cached first 50 and Storage gives it to anyone; otherwise null. Only a
 * still 256 by 256 WebP of at most 256 KB is given back: the bucket takes any
 * bytes declared as WebP, and these are sent to everyone.
 */
export async function listedPicture(key: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!PICTURE_KEY.test(key)) return null;
  const list = await publicLeaderboard();
  if (!list.ok) return null;
  const path = list.value.find(
    (row) => row.picturePath !== null && pictureKey(row.picturePath) === key,
  )?.picturePath;
  if (path === undefined || path === null) return null;
  const bytes = await downloadPicture(createPublicClient(publicDatabaseAddress()), path);
  if (bytes === null || bytes.length > MAX_AVATAR_BYTES) return null;
  const size = readWebpSize(bytes);
  if (size?.width !== AVATAR_SIZE || size.height !== AVATAR_SIZE) return null;
  return new Uint8Array(bytes);
}
