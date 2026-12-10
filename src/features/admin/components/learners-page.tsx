import { publicLeaderboard } from "@/content";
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
  const [counts, leaderboard, shown] = await Promise.all([
    readLearnerCounts(db),
    adminLeaderboard(db),
    publicLeaderboard(),
  ]);
  // The pictures the public address serves now: those of the cached first 50.
  const served = new Set(
    shown.ok
      ? shown.value.flatMap((row) => (row.picturePath === null ? [] : [row.picturePath]))
      : [],
  );
  return (
    <LearnersView
      result={counts}
      leaderboard={
        <LeaderboardAdmin view={adminView(leaderboard, served)} setBlock={setLeaderboardBlock} />
      }
    />
  );
}

/**
 * The owner's table, with each learner named by their key, never their user
 * ID. A listed learner's picture is drawn exactly when the public address
 * serves it, that is when it is in the cached first 50: what the owner sees is
 * what everyone sees. A learner who joined less than a minute ago shows the
 * initial here as on the public page (WP-15.2 design review 1). A removed
 * learner's picture, never.
 */
function adminView(
  leaderboard: AdminLeaderboard,
  served: ReadonlySet<string>,
): AdminLeaderboardView {
  if (!leaderboard.ok) return { ok: false };
  return {
    ok: true,
    listed: leaderboard.listed.map((learner) => ({
      key: learnerKey(learner.userId),
      name: learner.displayName,
      xp: learner.xp,
      place: learner.place,
      picture:
        learner.picturePath === null || !served.has(learner.picturePath)
          ? undefined
          : pictureAddress(pictureKey(learner.picturePath)),
      frame: learner.frame,
    })),
    removed: leaderboard.removed.map((learner) => ({
      key: learnerKey(learner.userId),
      name: learner.displayName,
      xp: learner.xp,
      picture: undefined,
      // The initial only, as everywhere a removed learner is named (plan section 2.7).
      frame: null,
    })),
  };
}
