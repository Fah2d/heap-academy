import { beforeEach, describe, expect, it, vi } from "vitest";
import { encodeLosslessWebp } from "@/domain/avatar";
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

// docs/spec/15-leaderboard-and-frames-plan.md section 2.5.
describe("listedPicture [FR-LDB-05, T-26]", () => {
  const NAME = "0123456789abcdef0123456789abcdef";
  const OTHER = "fedcba9876543210fedcba9876543210";
  const picture = encodeLosslessWebp(new Uint8Array(256 * 256 * 4).fill(200), 256, 256);

  /** The cached list's answer, and Storage's answer to a download. */
  function stack(rows: unknown[], stored: Uint8Array | null) {
    const downloads: string[] = [];
    state.db = Object.assign(fakeDb(), {
      storage: {
        from: (bucket: string) => ({
          download: (path: string) => {
            downloads.push(`${bucket}/${path}`);
            return Promise.resolve(
              stored === null
                ? { data: null, error: { message: "Object not found" } }
                : { data: new Blob([new Uint8Array(stored)]), error: null },
            );
          },
        }),
      },
    });
    state.db.answer({ data: rows });
    return downloads;
  }

  it("[FR-LDB-05] gives the current picture of a learner in the first 50, read from the bucket", async () => {
    const downloads = stack([row(1, A, `${A}/${NAME}.webp`)], picture);
    expect(await content.listedPicture(NAME)).toEqual(new Uint8Array(picture));
    expect(downloads).toEqual([`avatars/${A}/${NAME}.webp`]);
  });

  it("[T-26] gives nothing for a name no listed learner's picture has, and asks Storage nothing", async () => {
    const downloads = stack([row(1, A, `${A}/${NAME}.webp`), row(2, B)], picture);
    expect(await content.listedPicture(OTHER)).toBeNull();
    expect(downloads).toEqual([]);
  });

  it.each([
    ["upper case", NAME.toUpperCase()],
    ["too short", NAME.slice(1)],
    ["a path", `${A}/${NAME}`],
    ["with the extension", `${NAME}.webp`],
    ["a user ID", A],
  ])("[T-26] refuses a name that is not 32 hexadecimal characters: %s", async (_, name) => {
    const downloads = stack([row(1, A, `${A}/${NAME}.webp`)], picture);
    expect(await content.listedPicture(name)).toBeNull();
    expect(downloads).toEqual([]);
  });

  it("[T-26] gives nothing when Storage refuses, as it does for a learner no longer listed", async () => {
    stack([row(1, A, `${A}/${NAME}.webp`)], null);
    expect(await content.listedPicture(NAME)).toBeNull();
  });

  it("[T-26] gives nothing when the list cannot be read", async () => {
    state.db = fakeDb();
    state.db.answer({ error: { code: "PGRST000", message: "down" } });
    expect(await content.listedPicture(NAME)).toBeNull();
  });

  it.each([
    ["bytes that are not a WebP", new TextEncoder().encode("<svg onload=alert(1)>")],
    ["a WebP of another size", encodeLosslessWebp(new Uint8Array(4 * 4 * 4), 4, 4)],
    ["more than 256 KB", new Uint8Array(262_145)],
  ])("[T-26] gives nothing for %s, though Storage holds it", async (_, stored) => {
    stack([row(1, A, `${A}/${NAME}.webp`)], stored);
    expect(await content.listedPicture(NAME)).toBeNull();
  });
});
