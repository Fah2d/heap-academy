import { getLocale } from "next-intl/server";
import { publicLeaderboard } from "@/content";
import { pageIdentity } from "@/infrastructure/auth/page-identity";
import { supabaseLeaderboardStore } from "@/infrastructure/db/leaderboard-store";
import { supabaseProfileStore } from "@/infrastructure/db/profile-store";
import { createSessionClient } from "@/infrastructure/db/session-client";
import { localizedPath } from "@/messages/routing";
import { LEADERBOARD_PATH } from "../paths";
import { joinLeaderboard, leaveLeaderboard } from "../server/actions";
import { leaderboardModel, type SignedInViewer } from "../server/page-model";
import { LeaderboardView } from "./leaderboard-view";
import { MembershipPanel } from "./membership-panel";

const PROFILE_PATH = "/profile";

/**
 * `/leaderboard` (docs/spec/15-leaderboard-and-frames-plan.md section 2):
 * anyone may open it. The list is the cached first 50, read with no session;
 * a signed-in viewer's own standing, name and picture are read fresh with
 * their own session, so their own join or leave shows at once.
 */
export async function LeaderboardPage() {
  const locale = await getLocale();
  const identity = await pageIdentity();
  let viewer: SignedInViewer | null = null;
  if (identity !== null) {
    const db = await createSessionClient("read-only");
    const [standing, profile] = await Promise.all([
      supabaseLeaderboardStore(db).standing(),
      supabaseProfileStore(db).readIdentity(identity.userId),
    ]);
    viewer = { userId: identity.userId, standing, identity: profile };
  }
  const returnTo = encodeURIComponent(localizedPath(locale, LEADERBOARD_PATH));
  const signIn = localizedPath(locale, `/sign-in?returnTo=${returnTo}`);
  const model = await leaderboardModel({ list: publicLeaderboard }, viewer, {
    signIn,
    profile: localizedPath(locale, PROFILE_PATH),
  });
  return (
    <LeaderboardView
      list={model.list}
      panel={
        <MembershipPanel
          state={model.panel}
          actions={{ join: joinLeaderboard, leave: leaveLeaderboard }}
          signInHref={signIn}
        />
      }
    />
  );
}
