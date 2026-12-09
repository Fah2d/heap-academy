import "server-only";
import { createHash } from "node:crypto";

/**
 * The address key of a listed learner's stored picture
 * (`/api/leaderboard/picture/<key>`): the first 128 bits of SHA-256 of its
 * whole path, `<user ID>/<object name>.webp`. It names exactly one object,
 * carries no user ID, and changes with every new picture. See
 * src/content/leaderboard.ts for why it is not the object's name.
 */
export function pictureKey(path: string): string {
  return createHash("sha256").update(path).digest("hex").slice(0, 32);
}
