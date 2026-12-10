import "server-only";
import { createHash } from "node:crypto";

/**
 * How the owner's leaderboard table names a learner to the browser: the
 * SHA-256 of their user ID, so no page sends a user ID
 * (docs/spec/15-leaderboard-and-frames-plan.md section 0, User IDs; WP-15.2
 * code review 1). A version 4 UUID has 122 random bits, so the key cannot be
 * turned back into the ID; the action finds the learner by it again among
 * the rows the database gives the admin.
 */
export function learnerKey(userId: string): string {
  return createHash("sha256").update(userId).digest("hex");
}
