import { describe, expect, it } from "vitest";
import { FRAME_IDS, type FrameItem, frameOffer, parseFrameId, xpToSpend } from "./frames";

// docs/spec/15-leaderboard-and-frames-plan.md section 3.3: the frames the
// code can draw, XP to spend, and what a card offers.

const ring: FrameItem = { id: "ring-sky", price: 30 };

describe("FRAME_IDS", () => {
  it("[FR-FRM-01] lists the plan's eight frames in the catalog's order", () => {
    expect(FRAME_IDS).toEqual([
      "ring-sky",
      "ring-mint",
      "ring-rose",
      "ring-violet",
      "double-silver",
      "dash-lime",
      "split-sky-rose",
      "split-mint-violet",
    ]);
  });
});

describe("parseFrameId", () => {
  it("[FR-FRM-03] keeps a frame the code can draw", () => {
    expect(parseFrameId("split-mint-violet")).toBe("split-mint-violet");
  });

  it.each([null, undefined, "", "ring-gold", "RING-SKY", 7])(
    "[FR-FRM-03] answers null for %j, which draws no ring",
    (value) => {
      expect(parseFrameId(value)).toBeNull();
    },
  );
});

describe("xpToSpend", () => {
  it("[FR-FRM-04] is XP earned when nothing was bought", () => {
    expect(xpToSpend(45, [])).toBe(45);
  });

  it("[FR-FRM-04] is XP earned less the prices paid", () => {
    expect(xpToSpend(95, [{ price: 30 }, { price: 60 }])).toBe(5);
  });

  it("[FR-FRM-04] never goes below 0, whatever it is given", () => {
    expect(xpToSpend(20, [{ price: 30 }])).toBe(0);
  });
});

describe("frameOffer", () => {
  it("[FR-FRM-03] the frame worn is wearing", () => {
    expect(frameOffer(0, ring, new Set(["ring-sky"]), "ring-sky")).toEqual({ kind: "wearing" });
  });

  it("[FR-FRM-03] a frame owned and not worn can be worn", () => {
    expect(frameOffer(0, ring, new Set(["ring-sky"]), "ring-mint")).toEqual({ kind: "owned" });
  });

  it("[FR-FRM-02] a frame not owned that XP to spend covers can be bought, with what is left", () => {
    expect(frameOffer(45, ring, new Set(), null)).toEqual({ kind: "can-buy", left: 15 });
  });

  it("[FR-FRM-02] the exact price can be bought, leaving 0", () => {
    expect(frameOffer(30, ring, new Set(), null)).toEqual({ kind: "can-buy", left: 0 });
  });

  it("[FR-FRM-02] a frame XP to spend does not cover is short by the missing XP", () => {
    expect(frameOffer(25, ring, new Set(["ring-mint"]), "ring-mint")).toEqual({
      kind: "short",
      missing: 5,
    });
  });

  it("[FR-FRM-02] a new account is short of every frame by its whole price", () => {
    expect(frameOffer(0, { id: "split-sky-rose", price: 120 }, new Set(), null)).toEqual({
      kind: "short",
      missing: 120,
    });
  });
});
