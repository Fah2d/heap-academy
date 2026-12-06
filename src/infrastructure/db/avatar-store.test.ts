import { describe, expect, it, vi } from "vitest";
import { supabaseAvatarStore } from "./avatar-store";

vi.mock("server-only", () => ({}));

const USER = "00000000-0000-4000-8000-000000000001";
const failed = { data: null, error: { message: "down" } };

function fakeDb(answers: {
  rpc?: { data: unknown; error: unknown };
  upload?: { data: unknown; error: unknown };
  download?: { data: unknown; error: unknown };
  list?: { data: unknown; error: unknown };
  remove?: { data: unknown; error: unknown };
}) {
  const calls: unknown[][] = [];
  const bucket = {
    upload: async (...args: unknown[]) => (calls.push(["upload", ...args]), answers.upload),
    download: async (...args: unknown[]) => (calls.push(["download", ...args]), answers.download),
    list: async (...args: unknown[]) => (calls.push(["list", ...args]), answers.list),
    remove: async (...args: unknown[]) => (calls.push(["remove", ...args]), answers.remove),
  };
  const db = {
    rpc: async (...args: unknown[]) => (calls.push(["rpc", ...args]), answers.rpc),
    storage: { from: (name: string) => (calls.push(["from", name]), bucket) },
  };
  return { db: db as never, calls };
}

describe("[FR-PRF-02] the picture store", () => {
  it.each([
    [true, "allowed"],
    [false, "refused"],
  ])("[T-14] reads the counter's answer %s as %s", async (data, result) => {
    const { db, calls } = fakeDb({ rpc: { data, error: null } });
    await expect(supabaseAvatarStore(db).countChange()).resolves.toBe(result);
    expect(calls).toEqual([["rpc", "count_avatar_change"]]);
  });

  it.each([failed, { data: "yes", error: null }])(
    "[T-14] counts a failed or odd answer as unavailable, never allowed",
    async (rpc) => {
      await expect(supabaseAvatarStore(fakeDb({ rpc }).db).countChange()).resolves.toBe(
        "unavailable",
      );
    },
  );

  it("uploads to the avatars bucket as WebP, never overwriting", async () => {
    const { db, calls } = fakeDb({ upload: { data: {}, error: null } });
    const bytes = Uint8Array.from([1, 2]);
    await expect(supabaseAvatarStore(db).upload(`${USER}/a.webp`, bytes)).resolves.toBe("uploaded");
    expect(calls).toEqual([
      ["from", "avatars"],
      ["upload", `${USER}/a.webp`, bytes, { contentType: "image/webp", upsert: false }],
    ]);
    await expect(
      supabaseAvatarStore(fakeDb({ upload: failed }).db).upload("x", bytes),
    ).resolves.toBe("unavailable");
  });

  it("downloads the bytes, or null", async () => {
    const blob = new Blob([Uint8Array.from([7, 8])]);
    const { db } = fakeDb({ download: { data: blob, error: null } });
    await expect(supabaseAvatarStore(db).download("p")).resolves.toEqual(Uint8Array.from([7, 8]));
    await expect(supabaseAvatarStore(fakeDb({ download: failed }).db).download("p")).resolves.toBe(
      null,
    );
  });

  it("lists the objects of the user's own folder as full paths with when they were stored, leaving folders out", async () => {
    const { db, calls } = fakeDb({
      list: {
        data: [
          { id: "1", name: "a.webp", created_at: "2026-12-06T01:02:03.000Z" },
          { id: "2", name: "b.webp", created_at: "not a time" },
          { id: null, name: "nested" },
        ],
        error: null,
      },
    });
    await expect(supabaseAvatarStore(db).list(USER)).resolves.toEqual([
      { path: `${USER}/a.webp`, createdAt: new Date("2026-12-06T01:02:03.000Z") },
      { path: `${USER}/b.webp`, createdAt: null },
    ]);
    expect(calls[1]).toEqual(["list", USER, { limit: 100 }]);
    await expect(supabaseAvatarStore(fakeDb({ list: failed }).db).list(USER)).resolves.toBe(null);
  });

  it("removes the given objects, and asks nothing for none", async () => {
    const { db, calls } = fakeDb({ remove: { data: [], error: null } });
    await expect(supabaseAvatarStore(db).remove([`${USER}/a.webp`])).resolves.toBe("removed");
    expect(calls[1]).toEqual(["remove", [`${USER}/a.webp`]]);
    const empty = fakeDb({});
    await expect(supabaseAvatarStore(empty.db).remove([])).resolves.toBe("removed");
    expect(empty.calls).toEqual([]);
    await expect(supabaseAvatarStore(fakeDb({ remove: failed }).db).remove(["x"])).resolves.toBe(
      "unavailable",
    );
  });
});
