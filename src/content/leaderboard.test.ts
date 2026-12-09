import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, type FakeDb } from "../../scripts/testing/fake-db";

// The public leaderboard read (docs/spec/15-leaderboard-and-frames-plan.md
// section 1.3): the session-less client, the data cache under its own tag for
// a minute, a schema on every row, and a failure that is never kept.

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  db: null as unknown as FakeDb,
  cacheOptions: [] as unknown[],
  cacheKeys: [] as unknown[],
  updated: [] as string[],
}));

vi.mock("next/cache", () => ({
  unstable_cache: (read: (...args: unknown[]) => unknown, keys: unknown, options: unknown) => {
    state.cacheOptions.push(options);
    state.cacheKeys.push(keys);
    return read;
  },
  updateTag: (tag: string) => state.updated.push(tag),
}));
vi.mock("@/infrastructure/db/public-client", () => ({
  createPublicClient: () => state.db,
  publicDatabaseAddress: () => "http://127.0.0.1:54321",
}));
const logged = vi.hoisted(() => [] as unknown[]);
vi.mock("@/infrastructure/logging/logger", () => ({ log: (entry: unknown) => logged.push(entry) }));

const content = await import("./index");

const A = "00000000-0000-4000-8000-000000002001";
const B = "00000000-0000-4000-8000-000000002002";

const row = (place: number, userId: string, picture: string | null = null) => ({
  place,
  user_id: userId,
  display_name: `Learner ${place}`,
  xp: 100 - place,
  picture_path: picture,
});

beforeEach(() => {
  state.db = fakeDb();
  state.updated.length = 0;
  logged.length = 0;
});

describe("publicLeaderboard [T-25, T-08]", () => {
  it("[T-25] is cached under the leaderboard tag for a minute, keyed by the database", () => {
    const index = state.cacheKeys.findIndex(
      (keys) => Array.isArray(keys) && keys[0] === "leaderboard-1",
    );
    expect(index).toBeGreaterThanOrEqual(0);
    expect(state.cacheOptions[index]).toEqual({ tags: ["leaderboard"], revalidate: 60 });
  });

  it("[T-08] reads public.leaderboard() and gives the rows in place order", async () => {
    state.db.answer({
      data: [row(2, B), row(1, A, `${A}/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp`)],
    });
    const result = await content.publicLeaderboard();
    expect(state.db.calls.map((call) => call.target)).toEqual(["rpc:leaderboard"]);
    expect(result).toEqual({
      ok: true,
      value: [
        {
          place: 1,
          userId: A,
          displayName: "Learner 1",
          xp: 99,
          picturePath: `${A}/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp`,
        },
        { place: 2, userId: B, displayName: "Learner 2", xp: 98, picturePath: null },
      ],
    });
  });

  it("[T-08] refuses an answer whose picture path is in another learner's folder", async () => {
    state.db.answer({ data: [row(1, A, `${B}/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp`)] });
    expect(await content.publicLeaderboard()).toEqual({ ok: false });
  });

  it("[T-25] refuses an answer of more than 50 rows", async () => {
    state.db.answer({
      data: Array.from({ length: 51 }, (_, index) => ({ ...row(1, A), place: (index % 50) + 1 })),
    });
    expect(await content.publicLeaderboard()).toEqual({ ok: false });
  });

  it("[NFR-PRIV-03] reports a failed read as a failure and logs it without detail", async () => {
    state.db.answer({ error: { code: "PGRST000", message: "down" } });
    expect(await content.publicLeaderboard()).toEqual({ ok: false });
    expect(logged).toEqual([
      {
        level: "error",
        requestId: "none",
        route: "GET /content/leaderboard",
        outcome: "content-read-failed",
      },
    ]);
  });

  it("[T-26] leaderboardChanged expires the leaderboard tag only", () => {
    content.leaderboardChanged();
    expect(state.updated).toEqual(["leaderboard"]);
  });
});
