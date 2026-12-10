// What the leaderboard's components draw (docs/spec/15-leaderboard-and-
// frames-plan.md sections 2.3 and 2.4). Nothing here holds a user ID or a
// picture path: these cross into the browser (section 0, User IDs).

/** One row as a browser sees it. */
export type ShownRow = {
  place: number;
  name: string;
  xp: number;
  /** The picture's address, or nothing for the initial. */
  picture: string | undefined;
  /** The frame the learner wears, or null. */
  frame: string | null;
  /** The viewer's own row. */
  isViewer: boolean;
};

export type ShownList =
  | {
      ok: true;
      /** At most 50, numbered from 1. */
      rows: ShownRow[];
      /** The viewer's own row when they are listed outside the 50, with its real place. */
      own: ShownRow | null;
    }
  | { ok: false };

/** What the join panel shows, by who is looking (section 2.4). */
export type PanelState =
  | { kind: "guest"; signInHref: string }
  | {
      kind: "not-joined";
      name: string;
      picture: string | undefined;
      frame: string | null;
      profileHref: string;
    }
  | { kind: "need-xp" }
  | { kind: "name-hidden"; profileHref: string }
  | { kind: "listed"; name: string; place: number }
  | { kind: "blocked" }
  | { kind: "unavailable" };

export type LeaderboardModel = { list: ShownList; panel: PanelState };
