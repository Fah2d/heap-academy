import { pictureKey } from "@/content/picture-key";
import { pictureAddress } from "@/features/leaderboard";
import { createSessionClient } from "@/infrastructure/db/session-client";
import { readLearnerCounts } from "../server/courses";
import { requireAdminStage } from "../server/gate";
import { learnerKey } from "../server/learner-key";
import { adminLeaderboard, type AdminLeaderboard } from "../server/leaderboard";
import { setLeaderboardBlock } from "../server/leaderboard-actions";
import { type AdminLeaderboardView, LeaderboardAdmin } from "./leaderboard-admin";
import { LearnersView } from "./learners-view";

/**
 * `/admin/learners` (docs/spec/10-redesign-plan.md section 5.3; FR-ADM-13):
 * the guard first, then the counts and the leaderboard from the database's
 * admin-only functions, read through the admin's own session
 * (docs/spec/15-leaderboard-and-frames-plan.md section 2.7).
 */
export async function LearnersPage() {
  await requireAdminStage("allow");
  const db = await createSessionClient("read-only");
  const [counts, leaderboard] = await Promise.all([readLearnerCounts(db), adminLeaderboard(db)]);
  return (
    <LearnersView
      result={counts}
      leaderboard={
        <LeaderboardAdmin view={adminView(leaderboard)} setBlock={setLeaderboardBlock} />
      }
    />
  );
}

/**
 * The owner's table, with each learner named by their key, never their user
 * ID: a listed learner's picture from the public address,
 * which answers while they are in the cached first 50 (the initial shows
 * otherwise); a removed learner's never.
 */
function adminView(leaderboard: AdminLeaderboard): AdminLeaderboardView {
  if (!leaderboard.ok) return { ok: false };
  return {
    ok: true,
    listed: leaderboard.listed.map((learner) => ({
      key: learnerKey(learner.userId),
      name: learner.displayName,
      xp: learner.xp,
      place: learner.place,
      picture:
        learner.picturePath === null ? undefined : pictureAddress(pictureKey(learner.picturePath)),
    })),
    removed: leaderboard.removed.map((learner) => ({
      key: learnerKey(learner.userId),
      name: learner.displayName,
      xp: learner.xp,
      picture: undefined,
    })),
  };
}
