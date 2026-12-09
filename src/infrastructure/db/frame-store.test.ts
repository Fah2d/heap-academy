import { describe, expect, it, vi } from "vitest";
import { supabaseFrameStore } from "./frame-store";

vi.mock("server-only", () => ({}));

// docs/spec/15-leaderboard-and-frames-plan.md sections 3.1 and 3.4: the
// catalog and the caller's purchases, buying, wearing, and the counter, over
// the caller's own session.

type Answer = { data: unknown; error: { code: string } | null };

const ok = (data: unknown): Answer => ({ data, error: null });
const failed: Answer = { data: null, error: { code: "08006" } };

function fakeDb(answers: { cosmetics?: Answer; purchases?: Answer; rpc?: Answer }) {
  const seen: { rpc: [string, unknown][]; reads: string[] } = { rpc: [], reads: [] };
  const db = {
    rpc: (name: string, args?: unknown) => {
      seen.rpc.push([name, args]);
      return Promise.resolve(answers.rpc);
    },
    from: (table: string) => ({
      select: (columns: string) => {
        seen.reads.push(`${table}: ${columns}`);
        if (table === "purchases") return Promise.resolve(answers.purchases);
        return {
          eq: () => ({ order: () => Promise.resolve(answers.cosmetics) }),
        };
      },
    }),
  };
  return { db: db as never, seen };
}

const catalog = ok([
  { id: "ring-sky", kind: "frame", price: 30 },
  { id: "ring-gold", kind: "frame", price: 40 },
  { id: "dash-lime", kind: "frame", price: 60 },
]);

describe("the frame store", () => {
  it("[FR-FRM-01] [FR-FRM-04] reads the catalog in order and the caller's purchases", async () => {
    const { db, seen } = fakeDb({
      cosmetics: catalog,
      purchases: ok([{ cosmetic_id: "ring-sky", price: 30 }]),
    });
    expect(await supabaseFrameStore(db).wardrobe()).toEqual({
      catalog: [
        { id: "ring-sky", price: 30 },
        { id: "dash-lime", price: 60 },
      ],
      purchases: [{ id: "ring-sky", price: 30 }],
    });
    expect(seen.reads).toEqual(["cosmetics: id, kind, price", "purchases: cosmetic_id, price"]);
  });

  it("[FR-FRM-01] offers no frame the code cannot draw", async () => {
    const { db } = fakeDb({ cosmetics: catalog, purchases: ok([]) });
    const wardrobe = await supabaseFrameStore(db).wardrobe();
    expect(wardrobe?.catalog.map((item) => item.id)).not.toContain("ring-gold");
  });

  it.each([
    ["the catalog cannot be read", { cosmetics: failed, purchases: ok([]) }],
    ["the purchases cannot be read", { cosmetics: catalog, purchases: failed }],
    ["a row is malformed", { cosmetics: ok([{ id: "ring-sky", price: "30" }]), purchases: ok([]) }],
  ])("[FR-FRM-04] answers null when %s", async (_, answers) => {
    const { db } = fakeDb(answers);
    expect(await supabaseFrameStore(db).wardrobe()).toBeNull();
  });

  it.each(["bought", "already_owned", "not_enough_xp", "not_found"])(
    "[FR-FRM-02] buys through buy_cosmetic() and passes on %s",
    async (answer) => {
      const { db, seen } = fakeDb({ rpc: ok(answer) });
      expect(await supabaseFrameStore(db).buy("ring-sky")).toBe(answer);
      expect(seen.rpc).toEqual([["buy_cosmetic", { cosmetic: "ring-sky" }]]);
    },
  );

  it.each([
    ["the call fails", failed],
    ["the answer is unknown", ok("free")],
  ])("[FR-FRM-02] a buy is unavailable when %s", async (_, answer) => {
    const { db } = fakeDb({ rpc: answer });
    expect(await supabaseFrameStore(db).buy("ring-sky")).toBe("unavailable");
  });

  it("[FR-FRM-03] wears through wear_frame(), naming the frame", async () => {
    const { db, seen } = fakeDb({ rpc: ok("wearing") });
    expect(await supabaseFrameStore(db).wear("dash-lime")).toBe("wearing");
    expect(seen.rpc).toEqual([["wear_frame", { cosmetic: "dash-lime" }]]);
  });

  it("[FR-FRM-03] takes the frame off by naming none", async () => {
    const { db, seen } = fakeDb({ rpc: ok("taken_off") });
    expect(await supabaseFrameStore(db).wear(null)).toBe("taken_off");
    expect(seen.rpc).toEqual([["wear_frame", {}]]);
  });

  it.each([
    ["not_owned", ok("not_owned"), "not_owned"],
    ["a failed call", failed, "unavailable"],
    ["an unknown answer", ok("bought"), "unavailable"],
  ])("[FR-FRM-03] passes on %s", async (_, answer, outcome) => {
    const { db } = fakeDb({ rpc: answer });
    expect(await supabaseFrameStore(db).wear("ring-sky")).toBe(outcome);
  });

  it.each([
    [ok(true), "allowed"],
    [ok(false), "refused"],
    [failed, "unavailable"],
    [ok("yes"), "unavailable"],
  ])("[T-14] counts a change through count_frame_change(): %j is %s", async (answer, result) => {
    const { db, seen } = fakeDb({ rpc: answer });
    expect(await supabaseFrameStore(db).countChange()).toBe(result);
    expect(seen.rpc).toEqual([["count_frame_change", undefined]]);
  });
});
