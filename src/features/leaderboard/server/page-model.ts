import "server-only";
import { pictureKey } from "@/content/picture-key";
import { avatarSource } from "@/domain/avatar";
import type { UserId } from "@/domain/auth/identity";
import type { FrameId } from "@/domain/frames";
import {
  isListed,
  type LeaderboardRow,
  type Standing,
  type ViewerRow,
  viewerList,
} from "@/domain/leaderboard";
import { pictureAddress } from "../paths";
import type { LeaderboardModel, PanelState, ShownRow } from "../types";

// The leaderboard one viewer sees (docs/spec/15-leaderboard-and-frames-plan.md
// sections 0, 2.3 and 2.4): the cached first 50 with the viewer's own fresh
// row put in (src/domain/leaderboard.ts), and the join panel for who they
// are. The user IDs and picture paths stay here: a row leaves with a name, a
// place, XP and a picture address keyed by a digest of the picture's path.

export type ModelPorts = {
  /** The cached first 50, or a failure. */
  list: () => Promise<{ ok: true; value: LeaderboardRow[] } | { ok: false }>;
};

export type SignedInViewer = {
  userId: UserId;
  /** The viewer's own fresh standing, or null when it cannot be read. */
  standing: Standing | null;
  /** The viewer's own name and picture, or null when they cannot be read. */
  identity: { displayName: string; avatarPath: string | null; frame: FrameId | null } | null;
};

export type ModelLinks = {
  /** Sign in, and come back to the leaderboard (FR-AUTH-04). */
  signIn: string;
  profile: string;
};

/** A row for the browser: the viewer's picture from their own route, everyone else's by its name. */
function shown(row: ViewerRow): ShownRow {
  let picture: string | undefined;
  if (row.picturePath !== null) {
    picture = row.isViewer
      ? avatarSource(row.picturePath)
      : pictureAddress(pictureKey(row.picturePath));
  }
  return {
    place: row.place,
    name: row.displayName,
    xp: row.xp,
    picture,
    frame: row.frame,
    isViewer: row.isViewer,
  };
}

function panelFor(viewer: SignedInViewer | null, links: ModelLinks): PanelState {
  if (viewer === null) return { kind: "guest", signInHref: links.signIn };
  const { standing, identity } = viewer;
  if (standing === null || identity === null) return { kind: "unavailable" };
  if (standing.blocked) return { kind: "blocked" };
  if (!standing.onLeaderboard) {
    return {
      kind: "not-joined",
      name: identity.displayName,
      picture: avatarSource(identity.avatarPath),
      frame: identity.frame,
      profileHref: links.profile,
    };
  }
  if (isListed(standing)) {
    return { kind: "listed", name: identity.displayName, place: standing.place };
  }
  if (!standing.nameShown) return { kind: "name-hidden", profileHref: links.profile };
  return { kind: "need-xp" };
}

export async function leaderboardModel(
  ports: ModelPorts,
  viewer: SignedInViewer | null,
  links: ModelLinks,
): Promise<LeaderboardModel> {
  const cached = await ports.list();
  const panel = panelFor(viewer, links);
  if (!cached.ok) return { list: { ok: false }, panel };
  // A viewer whose standing could not be read sees the shared list as a
  // guest does: their own row, if cached, is shown but not marked.
  const fresh =
    viewer !== null && viewer.standing !== null && viewer.identity !== null
      ? {
          userId: viewer.userId,
          displayName: viewer.identity.displayName,
          picturePath: viewer.identity.avatarPath,
          frame: viewer.identity.frame,
          standing: viewer.standing,
        }
      : null;
  const list = viewerList(cached.value, fresh);
  return {
    list: {
      ok: true,
      rows: list.rows.map((row) => shown(row)),
      own: list.own === null ? null : shown(list.own),
    },
    panel,
  };
}
