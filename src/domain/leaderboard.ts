// The leaderboard one viewer sees (docs/spec/15-leaderboard-and-frames-plan.md
// sections 0 and 1.3; ADR-0036). The first 50 listed learners are cached for
// a minute and shared by every visitor; the viewer's own standing is read
// fresh from their session. So a learner sees their own join, leave, name,
// picture and place at once, and everyone else within a minute.

import type { UserId } from "./auth/identity";
import type { FrameId } from "./frames";

/** How many listed learners the leaderboard shows. */
export const LEADERBOARD_SIZE = 50;

/** One listed learner, as `public.leaderboard()` gives them. Server only: `userId` never reaches a browser. */
export type LeaderboardRow = {
  place: number;
  userId: UserId;
  displayName: string;
  xp: number;
  /** The learner's current picture in the `avatars` bucket, or null. */
  picturePath: string | null;
  /** The frame the learner wears, or null: an ID the code does not know is null. */
  frame: FrameId | null;
};

/** The caller's own standing, as `public.leaderboard_standing()` gives it. */
export type Standing = {
  onLeaderboard: boolean;
  /** Removed from the leaderboard by the owner. */
  blocked: boolean;
  /** XP earned. */
  xp: number;
  /** Among every listed learner, or null when not listed. */
  place: number | null;
  /**
   * Whether the display name can be shown to everyone: false for a name with
   * a control character, a character that reorders text, or nothing that
   * draws, which keeps the learner off the list.
   */
  nameShown: boolean;
};

/** A signed-in viewer: who they are now, and their fresh standing. */
export type Viewer = {
  userId: UserId;
  displayName: string;
  picturePath: string | null;
  frame: FrameId | null;
  standing: Standing;
};

export type ViewerRow = LeaderboardRow & { isViewer: boolean };

export type ViewerList = {
  /** At most 50 rows, numbered from 1. */
  rows: ViewerRow[];
  /** The viewer's own row when they are listed outside the first 50, with its real place. */
  own: ViewerRow | null;
};

/**
 * Listed: joined, not removed, with XP, a name that can be shown, and a place. The database decides
 * this in one place; this repeats it, so a standing that contradicts itself
 * shows nobody.
 */
export function isListed(standing: Standing): standing is Standing & { place: number } {
  return (
    standing.onLeaderboard &&
    !standing.blocked &&
    standing.nameShown &&
    standing.xp > 0 &&
    standing.place !== null
  );
}

/**
 * The list one viewer sees: the viewer's cached row taken out; their fresh
 * row put at their fresh place when that is 50 or less; the rows numbered 1
 * to n and cut to 50; and, when they are listed outside the 50, their row
 * apart with its real place. A guest (`null`) gets the cached list.
 */
export function viewerList(cached: readonly LeaderboardRow[], viewer: Viewer | null): ViewerList {
  const others: ViewerRow[] = cached
    .filter((entry) => viewer === null || entry.userId !== viewer.userId)
    .map((entry) => ({ ...entry, isViewer: false }));

  let own: ViewerRow | null = null;
  if (viewer !== null && isListed(viewer.standing)) {
    const mine: ViewerRow = {
      place: viewer.standing.place,
      userId: viewer.userId,
      displayName: viewer.displayName,
      xp: viewer.standing.xp,
      picturePath: viewer.picturePath,
      frame: viewer.frame,
      isViewer: true,
    };
    if (mine.place <= LEADERBOARD_SIZE) {
      others.splice(Math.min(mine.place - 1, others.length), 0, mine);
    } else {
      own = mine;
    }
  }

  return {
    rows: others.slice(0, LEADERBOARD_SIZE).map((entry, index) => ({ ...entry, place: index + 1 })),
    own,
  };
}
