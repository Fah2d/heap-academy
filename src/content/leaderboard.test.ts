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
  frame: place === 1 ? "ring-sky" : null,
});

beforeEach(() => {
  state.db = fakeDb();
  state.updated.length = 0;
  logged.length = 0;
});

describe("publicLeaderboard [T-25, T-08]", () => {
  it("[T-25] is cached under the leaderboard tag for a minute, keyed by the database", () => {
    const index = state.cacheKeys.findIndex(
      (keys) => Array.isArray(keys) && keys[0] === "leaderboard-2",
    );
    expect(index).toBeGreaterThanOrEqual(0);
    expect(state.cacheOptions[index]).toEqual({ tags: ["leaderboard"], revalidate: 60 });
  });

  it("[FR-FRM-03] keeps a frame the code can draw, and makes one it does not know none", async () => {
    state.db.answer({ data: [row(1, A), { ...row(2, B), frame: "ring-gold" }] });
    const result = await content.publicLeaderboard();
    expect(result.ok && result.value.map((entry) => entry.frame)).toEqual(["ring-sky", null]);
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
          frame: "ring-sky",
        },
        {
          place: 2,
          userId: B,
          displayName: "Learner 2",
          xp: 98,
          picturePath: null,
          frame: null,
        },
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

// docs/spec/15-leaderboard-and-frames-plan.md section 2.5; T-28.
describe("listedPicture [FR-LDB-05, T-28]", () => {
  const NAME = "0123456789abcdef0123456789abcdef";
  const PATH_A = `${A}/${NAME}.webp`;
  const KEY_A = content.pictureKey(PATH_A);
  const picture = encodeLosslessWebp(new Uint8Array(256 * 256 * 4).fill(200), 256, 256);
  const other = encodeLosslessWebp(new Uint8Array(256 * 256 * 4).fill(40), 256, 256);

  /** The cached list's answer, and Storage's answers by path. */
  function stack(rows: unknown[], stored: Record<string, Uint8Array>) {
    const downloads: string[] = [];
    state.db = Object.assign(fakeDb(), {
      storage: {
        from: (bucket: string) => ({
          download: (path: string) => {
            downloads.push(`${bucket}/${path}`);
            const bytes = stored[path];
            return Promise.resolve(
              bytes === undefined
                ? { data: null, error: { message: "Object not found" } }
                : { data: new Blob([new Uint8Array(bytes)]), error: null },
            );
          },
        }),
      },
    });
    state.db.answer({ data: rows });
    return downloads;
  }

  it("[FR-LDB-05] a key is 32 hexadecimal characters that name the whole path, and no user", () => {
    expect(KEY_A).toMatch(/^[0-9a-f]{32}$/);
    expect(KEY_A).not.toContain(NAME);
    expect(content.pictureKey(`${B}/${NAME}.webp`)).not.toBe(KEY_A);
  });

  it("[FR-LDB-05] gives the current picture of a learner in the first 50, read from the bucket", async () => {
    const downloads = stack([row(1, A, PATH_A)], { [PATH_A]: picture });
    expect(await content.listedPicture(KEY_A)).toEqual(new Uint8Array(picture));
    expect(downloads).toEqual([`avatars/${PATH_A}`]);
  });

  it("[T-28] [T-26] two learners with the same object name each get their own picture at their own key", async () => {
    const PATH_B = `${B}/${NAME}.webp`;
    // A, listed above B, stored a picture under B's object name.
    stack([row(1, A, PATH_A), row(2, B, PATH_B)], { [PATH_A]: other, [PATH_B]: picture });
    // The data cache is a stand-in here, so each read asks the list again.
    state.db.answer({ data: [row(1, A, PATH_A), row(2, B, PATH_B)] });
    state.db.answer({ data: [row(1, A, PATH_A), row(2, B, PATH_B)] });
    expect(await content.listedPicture(content.pictureKey(PATH_B))).toEqual(
      new Uint8Array(picture),
    );
    expect(await content.listedPicture(KEY_A)).toEqual(new Uint8Array(other));
    expect(await content.listedPicture(NAME)).toBeNull();
  });

  it("[T-28] gives nothing for a key no listed learner's picture has, and asks Storage nothing", async () => {
    const downloads = stack([row(1, A, PATH_A), row(2, B)], { [PATH_A]: picture });
    expect(await content.listedPicture(content.pictureKey(`${B}/${NAME}.webp`))).toBeNull();
    expect(downloads).toEqual([]);
  });

  it.each([
    ["upper case", () => KEY_A.toUpperCase()],
    ["too short", () => KEY_A.slice(1)],
    ["a path", () => PATH_A],
    ["with an extension", () => `${KEY_A}.webp`],
    ["a user ID", () => A],
  ])("[T-28] refuses a key that is not 32 hexadecimal characters: %s", async (_, key) => {
    const downloads = stack([row(1, A, PATH_A)], { [PATH_A]: picture });
    expect(await content.listedPicture(key())).toBeNull();
    expect(downloads).toEqual([]);
  });

  it("[T-28] gives nothing when Storage refuses, as it does for a learner no longer listed", async () => {
    stack([row(1, A, PATH_A)], {});
    expect(await content.listedPicture(KEY_A)).toBeNull();
  });

  it("[T-28] gives nothing when the list cannot be read", async () => {
    state.db = fakeDb();
    state.db.answer({ error: { code: "PGRST000", message: "down" } });
    expect(await content.listedPicture(KEY_A)).toBeNull();
  });

  it.each([
    ["bytes that are not a WebP", new TextEncoder().encode("<svg onload=alert(1)>")],
    ["a WebP of another size", encodeLosslessWebp(new Uint8Array(4 * 4 * 4), 4, 4)],
    ["more than 256 KB", new Uint8Array(262_145)],
  ])("[T-28] gives nothing for %s, though Storage holds it", async (_, stored) => {
    stack([row(1, A, PATH_A)], { [PATH_A]: stored });
    expect(await content.listedPicture(KEY_A)).toBeNull();
  });
});
