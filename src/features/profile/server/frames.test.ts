import { describe, expect, it, vi } from "vitest";
import { buyFrame, buyFrameInput, wearFrame, wearFrameInput, shopModel } from "./frames";

vi.mock("server-only", () => ({}));

// docs/spec/15-leaderboard-and-frames-plan.md sections 3.1, 3.3 and 3.4: the
// use cases behind buyFrame and wearFrame, and the shop one learner sees.

function store(overrides: Partial<Parameters<typeof buyFrame>[1]> = {}) {
  return {
    countChange: vi.fn(async () => "allowed" as const),
    buy: vi.fn(async () => "bought" as const),
    wear: vi.fn(async () => "wearing" as const),
    ...overrides,
  };
}

describe("buyFrameInput and wearFrameInput", () => {
  it("[FR-FRM-02] takes a frame the code can draw, and nothing else", () => {
    expect(buyFrameInput.safeParse({ frame: "ring-sky" }).success).toBe(true);
    expect(buyFrameInput.safeParse({ frame: "ring-gold" }).success).toBe(false);
    expect(buyFrameInput.safeParse({ frame: null }).success).toBe(false);
    expect(buyFrameInput.safeParse({ frame: "ring-sky", price: 1 }).success).toBe(false);
  });

  it("[FR-FRM-03] takes a frame to wear, or null to take it off", () => {
    expect(wearFrameInput.safeParse({ frame: "dash-lime" }).success).toBe(true);
    expect(wearFrameInput.safeParse({ frame: null }).success).toBe(true);
    expect(wearFrameInput.safeParse({}).success).toBe(false);
    expect(wearFrameInput.safeParse({ frame: "ring-gold" }).success).toBe(false);
  });
});

describe("buyFrame", () => {
  it("[FR-FRM-02] counts the change, then buys", async () => {
    const frames = store();
    expect(await buyFrame({ frame: "ring-sky" }, frames)).toEqual({
      ok: true,
      value: { outcome: "bought" },
    });
    expect(frames.countChange).toHaveBeenCalledOnce();
    expect(frames.buy).toHaveBeenCalledWith("ring-sky");
  });

  it.each([
    ["refused", "rate_limited"],
    ["unavailable", "unavailable"],
  ] as const)("[T-14] a counter that says %s buys nothing: %s", async (count, error) => {
    const frames = store({ countChange: vi.fn(async () => count) });
    expect(await buyFrame({ frame: "ring-sky" }, frames)).toEqual({ ok: false, error });
    expect(frames.buy).not.toHaveBeenCalled();
  });

  it.each([
    ["not_enough_xp", "not_enough_xp"],
    ["already_owned", "stale"],
    ["not_found", "stale"],
    ["unavailable", "unavailable"],
  ] as const)("[FR-FRM-02] [T-30] the database's %s is %s", async (answer, error) => {
    const frames = store({ buy: vi.fn(async () => answer) });
    expect(await buyFrame({ frame: "ring-sky" }, frames)).toEqual({ ok: false, error });
  });
});

describe("wearFrame", () => {
  it.each([
    ["dash-lime", "wearing"],
    [null, "taken_off"],
  ] as const)("[FR-FRM-03] wears %s: %s", async (frame, outcome) => {
    const frames = store({ wear: vi.fn(async () => outcome) });
    expect(await wearFrame({ frame }, frames)).toEqual({ ok: true, value: { outcome } });
    expect(frames.countChange).toHaveBeenCalledOnce();
    expect(frames.wear).toHaveBeenCalledWith(frame);
  });

  it("[T-14] a refused count wears nothing", async () => {
    const frames = store({ countChange: vi.fn(async () => "refused" as const) });
    expect(await wearFrame({ frame: null }, frames)).toEqual({ ok: false, error: "rate_limited" });
    expect(frames.wear).not.toHaveBeenCalled();
  });

  it.each([
    ["not_owned", "stale"],
    ["unavailable", "unavailable"],
  ] as const)("[FR-FRM-03] [T-30] the database's %s is %s", async (answer, error) => {
    const frames = store({ wear: vi.fn(async () => answer) });
    expect(await wearFrame({ frame: "ring-sky" }, frames)).toEqual({ ok: false, error });
  });
});

describe("shopModel", () => {
  const catalog = [
    { id: "ring-sky", price: 30 },
    { id: "double-silver", price: 60 },
    { id: "split-sky-rose", price: 120 },
  ] as const;

  it("[FR-FRM-02] [FR-FRM-04] a new account is short of every frame", () => {
    expect(shopModel(0, { catalog: [...catalog], purchases: [] }, null)).toEqual({
      toSpend: 0,
      frames: [
        { id: "ring-sky", price: 30, offer: { kind: "short", missing: 30 } },
        { id: "double-silver", price: 60, offer: { kind: "short", missing: 60 } },
        { id: "split-sky-rose", price: 120, offer: { kind: "short", missing: 120 } },
      ],
    });
  });

  it("[FR-FRM-03] [FR-FRM-04] spends from XP earned, and marks what is owned and worn", () => {
    const model = shopModel(
      95,
      { catalog: [...catalog], purchases: [{ id: "ring-sky", price: 30 }] },
      "ring-sky",
    );
    expect(model.toSpend).toBe(65);
    expect(model.frames.map((frame) => frame.offer)).toEqual([
      { kind: "wearing" },
      { kind: "can-buy", left: 5 },
      { kind: "short", missing: 55 },
    ]);
  });

  it("[FR-FRM-03] an owned frame not worn can be worn, and a worn ID the code does not know is none", () => {
    const model = shopModel(
      95,
      { catalog: [...catalog], purchases: [{ id: "ring-sky", price: 30 }] },
      "ring-gold",
    );
    expect(model.frames[0]?.offer).toEqual({ kind: "owned" });
  });

  it("[FR-FRM-04] counts a frame bought that the catalog no longer sells against XP to spend", () => {
    const model = shopModel(
      100,
      { catalog: [...catalog], purchases: [{ id: "retired-ring", price: 10 }] },
      null,
    );
    expect(model.toSpend).toBe(90);
  });
});
