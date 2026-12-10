import { describe, expect, it } from "vitest";
import type { UserId } from "./auth/identity";
import {
  isListed,
  LEADERBOARD_SIZE,
  type LeaderboardRow,
  type Standing,
  type Viewer,
  viewerList,
} from "./leaderboard";

// docs/spec/15-leaderboard-and-frames-plan.md section 1.3: the list one
// viewer sees, from the cached first 50 and the viewer's own fresh standing.

const row = (n: number, xp = 1000 - n): LeaderboardRow => ({
  place: n,
  userId: `user-${n}` as UserId,
  displayName: `Learner ${n}`,
  xp,
  picturePath: null,
  frame: null,
});

const rows = (count: number): LeaderboardRow[] =>
  Array.from({ length: count }, (_, index) => row(index + 1));

const standing = (overrides: Partial<Standing> = {}): Standing => ({
  onLeaderboard: true,
  blocked: false,
  xp: 0,
  place: null,
  nameShown: true,
  ...overrides,
});

const viewer = (overrides: Partial<Standing> = {}): Viewer => ({
  userId: "viewer" as UserId,
  displayName: "Viewer",
  picturePath: "viewer/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp",
  frame: "ring-sky",
  standing: standing(overrides),
});

const names = (list: readonly LeaderboardRow[]) => list.map((entry) => entry.displayName);
const places = (list: readonly LeaderboardRow[]) => list.map((entry) => entry.place);

describe("viewerList [T-08, T-10, T-26]", () => {
  it("[T-08] gives a guest the cached list as it is, with no own row", () => {
    const cached = rows(3);
    const list = viewerList(cached, null);
    expect(list.rows).toEqual(cached.map((entry) => ({ ...entry, isViewer: false })));
    expect(list.own).toBeNull();
  });

  it("[T-08] gives a learner who has not joined the cached list, with nobody marked as them", () => {
    const list = viewerList(rows(3), viewer({ onLeaderboard: false, xp: 40 }));
    expect(names(list.rows)).toEqual(["Learner 1", "Learner 2", "Learner 3"]);
    expect(list.rows.some((entry) => entry.isViewer)).toBe(false);
    expect(list.own).toBeNull();
  });

  it("[T-10] puts a learner who just joined, not yet in the cache, at their fresh place", () => {
    const list = viewerList(rows(3), viewer({ xp: 999, place: 2 }));
    expect(names(list.rows)).toEqual(["Learner 1", "Viewer", "Learner 2", "Learner 3"]);
    expect(places(list.rows)).toEqual([1, 2, 3, 4]);
    expect(list.rows[1]).toEqual({
      place: 2,
      userId: "viewer",
      displayName: "Viewer",
      xp: 999,
      picturePath: "viewer/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp",
      frame: "ring-sky",
      isViewer: true,
    });
    expect(list.own).toBeNull();
  });

  it("[FR-FRM-03] shows the viewer's own frame fresh, not the one the cache holds", () => {
    const cached = [row(1), { ...row(2), userId: "viewer" as UserId, frame: null }];
    const list = viewerList(cached, viewer({ xp: 998, place: 2 }));
    expect(list.rows[1]).toMatchObject({ isViewer: true, frame: "ring-sky" });
  });

  it("[T-08] takes out a learner who left and is still in the cache", () => {
    const cached = [
      row(1),
      { ...row(2), userId: "viewer" as UserId, displayName: "Old name" },
      row(3),
    ];
    const list = viewerList(cached, viewer({ onLeaderboard: false, xp: 998 }));
    expect(names(list.rows)).toEqual(["Learner 1", "Learner 3"]);
    expect(places(list.rows)).toEqual([1, 2]);
    expect(list.own).toBeNull();
  });

  it("[T-10] moves a learner who climbed to their fresh place, with their fresh name and XP", () => {
    const cached = [
      row(1),
      row(2),
      { ...row(3), userId: "viewer" as UserId, displayName: "Old name" },
    ];
    const list = viewerList(cached, viewer({ xp: 1500, place: 1 }));
    expect(names(list.rows)).toEqual(["Viewer", "Learner 1", "Learner 2"]);
    expect(places(list.rows)).toEqual([1, 2, 3]);
    expect(list.rows[0]?.xp).toBe(1500);
    expect(list.rows.filter((entry) => entry.isViewer)).toHaveLength(1);
  });

  it("[T-10] places a fresh place past the end of a short list at its end", () => {
    const list = viewerList(rows(2), viewer({ xp: 5, place: 9 }));
    expect(names(list.rows)).toEqual(["Learner 1", "Learner 2", "Viewer"]);
    expect(places(list.rows)).toEqual([1, 2, 3]);
  });

  it("[T-25] keeps the list at 50 when the viewer joins inside a full one", () => {
    const list = viewerList(rows(LEADERBOARD_SIZE), viewer({ xp: 990, place: 10 }));
    expect(list.rows).toHaveLength(LEADERBOARD_SIZE);
    expect(list.rows[9]?.isViewer).toBe(true);
    expect(places(list.rows)).toEqual(Array.from({ length: LEADERBOARD_SIZE }, (_, i) => i + 1));
    expect(names(list.rows).at(-1)).toBe("Learner 49");
    expect(list.own).toBeNull();
  });

  it("[T-10] keeps a learner at place 50 exactly in the list, not apart", () => {
    const list = viewerList(rows(LEADERBOARD_SIZE), viewer({ xp: 1, place: LEADERBOARD_SIZE }));
    expect(list.rows).toHaveLength(LEADERBOARD_SIZE);
    expect(list.rows.at(-1)?.isViewer).toBe(true);
    expect(list.rows.at(-1)?.place).toBe(LEADERBOARD_SIZE);
    expect(list.own).toBeNull();
  });

  it("[T-10] gives a learner at place 51 their own row apart", () => {
    const list = viewerList(rows(LEADERBOARD_SIZE), viewer({ xp: 1, place: LEADERBOARD_SIZE + 1 }));
    expect(list.rows.some((entry) => entry.isViewer)).toBe(false);
    expect(list.own?.place).toBe(LEADERBOARD_SIZE + 1);
  });

  it("[T-10] gives a learner outside the first 50 their own row apart, with its real place", () => {
    const list = viewerList(rows(LEADERBOARD_SIZE), viewer({ xp: 3, place: 73 }));
    expect(list.rows).toHaveLength(LEADERBOARD_SIZE);
    expect(list.rows.some((entry) => entry.isViewer)).toBe(false);
    expect(list.own).toEqual({
      place: 73,
      userId: "viewer",
      displayName: "Viewer",
      xp: 3,
      picturePath: "viewer/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp",
      frame: "ring-sky",
      isViewer: true,
    });
  });

  it("[T-10] takes out a viewer the cache still holds when they dropped out of the first 50", () => {
    const cached = [...rows(49), { ...row(50), userId: "viewer" as UserId }];
    const list = viewerList(cached, viewer({ xp: 3, place: 51 }));
    expect(list.rows).toHaveLength(49);
    expect(list.own?.place).toBe(51);
  });

  it("[T-26] takes out a removed learner, whatever their standing's place says", () => {
    const cached = [row(1), { ...row(2), userId: "viewer" as UserId }, row(3)];
    const list = viewerList(cached, viewer({ blocked: true, xp: 998, place: 2 }));
    expect(names(list.rows)).toEqual(["Learner 1", "Learner 3"]);
    expect(list.rows.some((entry) => entry.isViewer)).toBe(false);
    expect(list.own).toBeNull();
  });

  it("[T-08] shows a learner who joined with no XP nowhere yet", () => {
    const list = viewerList(rows(2), viewer({ xp: 0, place: null }));
    expect(names(list.rows)).toEqual(["Learner 1", "Learner 2"]);
    expect(list.own).toBeNull();
  });

  it("[T-25] cuts a cached list longer than 50 to 50", () => {
    expect(viewerList(rows(LEADERBOARD_SIZE + 3), null).rows).toHaveLength(LEADERBOARD_SIZE);
  });
});

describe("isListed [T-26]", () => {
  it.each([
    ["listed", standing({ xp: 10, place: 4 }), true],
    ["not joined", standing({ onLeaderboard: false, xp: 10, place: 4 }), false],
    ["removed", standing({ blocked: true, xp: 10, place: 4 }), false],
    ["no XP", standing({ xp: 0, place: null }), false],
    ["no place", standing({ xp: 10, place: null }), false],
    ["a name that cannot be shown", standing({ xp: 10, place: 4, nameShown: false }), false],
  ])("%s", (_name, given, expected) => {
    expect(isListed(given)).toBe(expected);
  });
});
