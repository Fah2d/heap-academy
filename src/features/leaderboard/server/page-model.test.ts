import type { FrameId } from "@/domain/frames";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { parseUserId, type UserId } from "@/domain/auth/identity";
import type { LeaderboardRow, Standing } from "@/domain/leaderboard";
import { leaderboardModel, type SignedInViewer } from "./page-model";

// The leaderboard one viewer sees (docs/spec/15-leaderboard-and-frames-plan.md
// sections 0, 2.3, 2.4 and 2.5): the panel for each kind of viewer, the
// viewer's own fresh row, and nothing in the result that names a user.

vi.mock("server-only", () => ({}));

const id = (n: number): UserId => {
  const parsed = parseUserId(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`);
  if (parsed === undefined) throw new Error("not a user ID");
  return parsed;
};
const name = (n: number) => n.toString(16).padStart(32, "0");
/** The public address of learner n's picture: a digest of the whole path. */
const publicPicture = (n: number) =>
  `/api/leaderboard/picture/${createHash("sha256")
    .update(`${id(n)}/${name(n)}.webp`)
    .digest("hex")
    .slice(0, 32)}`;
const VIEWER = id(900);
const LINKS = { signIn: "/sign-in?returnTo=%2Fleaderboard", profile: "/profile" };

const row = (place: number, picture = true, frame: FrameId | null = null): LeaderboardRow => ({
  place,
  userId: id(place),
  displayName: `Learner ${place}`,
  xp: 1000 - place,
  picturePath: picture ? `${id(place)}/${name(place)}.webp` : null,
  frame,
});
const fifty = Array.from({ length: 50 }, (_, index) => row(index + 1));
const list = (rows: LeaderboardRow[]) => () => Promise.resolve({ ok: true as const, value: rows });

const standing = (over: Partial<Standing> = {}): Standing => ({
  onLeaderboard: true,
  blocked: false,
  xp: 500,
  place: 2,
  nameShown: true,
  ...over,
});
const viewer = (
  over: Partial<Standing> | null = {},
  avatarPath: string | null = `${VIEWER}/${name(900)}.webp`,
): SignedInViewer => ({
  userId: VIEWER,
  standing: over === null ? null : standing(over),
  identity: { displayName: "Sam", avatarPath, frame: "double-silver" },
});

describe("[FR-LDB-01] the list", () => {
  it("[FR-LDB-01] [T-28] a guest sees the cached list, each picture by its path's key", async () => {
    const model = await leaderboardModel({ list: list([row(1), row(2, false)]) }, null, LINKS);
    expect(model.list).toEqual({
      ok: true,
      rows: [
        {
          place: 1,
          name: "Learner 1",
          xp: 999,
          picture: publicPicture(1),
          frame: null,
          isViewer: false,
        },
        {
          place: 2,
          name: "Learner 2",
          xp: 998,
          picture: undefined,
          frame: null,
          isViewer: false,
        },
      ],
      own: null,
    });
  });

  it("[FR-FRM-03] each row carries the frame its learner wears, and the viewer's is their fresh one", async () => {
    const model = await leaderboardModel(
      { list: list([row(1, true, "dash-lime"), row(2), row(3, false, "ring-rose")]) },
      viewer({ place: 2 }),
      LINKS,
    );
    if (!model.list.ok) throw new Error("no list");
    expect(model.list.rows.map((entry) => entry.frame)).toEqual([
      "dash-lime",
      "double-silver",
      null,
      "ring-rose",
    ]);
  });

  it("[FR-FRM-03] the join panel shows the viewer's frame, as everyone will see it", async () => {
    const model = await leaderboardModel(
      { list: list([row(1)]) },
      viewer({ onLeaderboard: false, place: null }),
      LINKS,
    );
    expect(model.panel).toMatchObject({ kind: "not-joined", frame: "double-silver" });
  });

  it("[FR-LDB-02] a learner who just joined is in the list at their fresh place, with their own picture route", async () => {
    const model = await leaderboardModel(
      { list: list([row(1), row(2)]) },
      viewer({ place: 2 }),
      LINKS,
    );
    if (!model.list.ok) throw new Error("no list");
    expect(model.list.rows.map((entry) => [entry.place, entry.name, entry.isViewer])).toEqual([
      [1, "Learner 1", false],
      [2, "Sam", true],
      [3, "Learner 2", false],
    ]);
    expect(model.list.rows[1]?.picture).toBe(`/api/avatar?v=${name(900)}`);
  });

  it("[FR-LDB-01] a learner outside the 50 sees the 50, and their own row apart with its real place", async () => {
    const model = await leaderboardModel(
      { list: list(fifty) },
      viewer({ place: 73, xp: 10 }),
      LINKS,
    );
    if (!model.list.ok) throw new Error("no list");
    expect(model.list.rows).toHaveLength(50);
    expect(model.list.rows.some((entry) => entry.isViewer)).toBe(false);
    expect(model.list.own).toEqual({
      place: 73,
      name: "Sam",
      xp: 10,
      picture: `/api/avatar?v=${name(900)}`,
      frame: "double-silver",
      isViewer: true,
    });
  });

  it("[FR-LDB-02] a learner who left is not in the list, though the cache still has them", async () => {
    const cached = [row(1), { ...row(2), userId: VIEWER, displayName: "Sam" }, row(3)];
    const model = await leaderboardModel(
      { list: list(cached) },
      viewer({ onLeaderboard: false, place: null }),
      LINKS,
    );
    if (!model.list.ok) throw new Error("no list");
    expect(model.list.rows.map((entry) => entry.name)).toEqual(["Learner 1", "Learner 3"]);
  });

  it("[FR-LDB-01] could not load: the list fails, and the panel is still drawn", async () => {
    const model = await leaderboardModel(
      { list: () => Promise.resolve({ ok: false }) },
      null,
      LINKS,
    );
    expect(model).toEqual({
      list: { ok: false },
      panel: { kind: "guest", signInHref: LINKS.signIn },
    });
  });

  it("[FR-LDB-01] a viewer whose standing cannot be read sees the shared list, with nothing marked as theirs", async () => {
    const cached = [row(1), { ...row(2), userId: VIEWER, displayName: "Sam" }];
    const model = await leaderboardModel({ list: list(cached) }, viewer(null), LINKS);
    if (!model.list.ok) throw new Error("no list");
    expect(model.list.rows.map((entry) => [entry.name, entry.isViewer])).toEqual([
      ["Learner 1", false],
      ["Sam", false],
    ]);
    expect(model.panel).toEqual({ kind: "unavailable" });
  });
});

describe("[FR-LDB-02] the join panel", () => {
  it.each([
    ["a guest", null, { kind: "guest", signInHref: LINKS.signIn }],
    [
      "a learner who has not joined",
      viewer({ onLeaderboard: false, place: null }),
      {
        kind: "not-joined",
        name: "Sam",
        picture: `/api/avatar?v=${name(900)}`,
        frame: "double-silver",
        profileHref: "/profile",
      },
    ],
    ["a learner who joined with no XP", viewer({ xp: 0, place: null }), { kind: "need-xp" }],
    [
      "a learner whose name cannot be shown",
      viewer({ nameShown: false, place: null }),
      { kind: "name-hidden", profileHref: "/profile" },
    ],
    ["a listed learner", viewer({ place: 7 }), { kind: "listed", name: "Sam", place: 7 }],
    ["a removed learner", viewer({ blocked: true, place: null }), { kind: "blocked" }],
    [
      "a removed learner who has not joined",
      viewer({ blocked: true, onLeaderboard: false, place: null }),
      { kind: "blocked" },
    ],
    ["a learner whose standing cannot be read", viewer(null), { kind: "unavailable" }],
  ])("%s", async (_, who, panel) => {
    const model = await leaderboardModel({ list: list([row(1)]) }, who, LINKS);
    expect(model.panel).toEqual(panel);
  });

  it("[FR-LDB-02] a learner with no picture is offered the initial", async () => {
    const model = await leaderboardModel(
      { list: list([]) },
      viewer({ onLeaderboard: false, place: null }, null),
      LINKS,
    );
    expect(model.panel).toMatchObject({ kind: "not-joined", picture: undefined });
  });
});

describe("[T-26] what reaches a browser", () => {
  it("[T-26] holds no user ID and no picture path, for a guest, a listed viewer and one outside the 50", async () => {
    for (const who of [null, viewer({ place: 3 }), viewer({ place: 80, xp: 1 })]) {
      const text = JSON.stringify(await leaderboardModel({ list: list(fifty) }, who, LINKS));
      expect(text).not.toMatch(/00000000-0000-4000-8000-/);
      expect(text).not.toContain(".webp");
    }
  });
});
