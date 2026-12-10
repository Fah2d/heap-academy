import "server-only";
import { listedPicture } from "@/content";
import { pictureResponse } from "./picture-response";

/**
 * `GET /api/leaderboard/picture/<name>`, with no session: the cached list and
 * Storage are read with the session-less client, and proxy.ts does no session
 * work and sets no cookie for this address, so the host's cache can keep it.
 */
export function handleLeaderboardPicture(key: string, address: string): Promise<Response> {
  return pictureResponse(key, address, { picture: listedPicture });
}
