import "server-only";
import { z } from "zod";
import {
  FRAME_IDS,
  type FrameId,
  type FrameOffer,
  frameOffer,
  parseFrameId,
  xpToSpend,
} from "@/domain/frames";
import type { UseCaseResult } from "@/infrastructure/actions/define-action";
import type { FrameStore, Wardrobe } from "@/infrastructure/db/frame-store";

// Buying and wearing frames (docs/spec/15-leaderboard-and-frames-plan.md
// sections 3.1 and 3.4; ADR-0039, T-14, T-30). The database decides: only
// `buy_cosmetic()` writes a purchase, at the catalog's price, after it has
// locked the learner's XP earned, and only it and `wear_frame()` write the
// worn frame. The use case counts each change against thirty an hour first.
//
// Neither expires the cached leaderboard: the learner sees their own frame at
// once from their own session, everyone else within a minute (section 0,
// Freshness).

const frameId = z.enum(FRAME_IDS);

export const buyFrameInput = z.strictObject({ frame: frameId });
export const wearFrameInput = z.strictObject({ frame: frameId.nullable() });
export const MAX_FRAME_BYTES = 64;

/**
 * `stale`: the page showed a choice that is no longer there (the frame was
 * bought, or is no longer sold, somewhere else); nothing changed.
 */
export type FrameFailure = "not_enough_xp" | "stale" | "rate_limited" | "unavailable";

type Ports = Pick<FrameStore, "countChange" | "buy" | "wear">;

async function counted(store: Pick<Ports, "countChange">): Promise<FrameFailure | null> {
  const count = await store.countChange();
  if (count === "refused") return "rate_limited";
  if (count === "unavailable") return "unavailable";
  return null;
}

/** Buys a frame with XP to spend, and wears it. XP earned is not touched. */
export async function buyFrame(
  input: z.infer<typeof buyFrameInput>,
  store: Ports,
): Promise<UseCaseResult<{ outcome: "bought" }, FrameFailure>> {
  const refused = await counted(store);
  if (refused !== null) return { ok: false, error: refused };
  const outcome = await store.buy(input.frame);
  switch (outcome) {
    case "bought":
      return { ok: true, value: { outcome } };
    case "not_enough_xp":
      return { ok: false, error: "not_enough_xp" };
    case "already_owned":
    case "not_found":
      return { ok: false, error: "stale" };
    case "unavailable":
      return { ok: false, error: "unavailable" };
    default: {
      const unknown: never = outcome;
      throw new Error(`unknown buy outcome ${String(unknown)}`);
    }
  }
}

/** Wears a frame the learner owns, or takes the frame off (null). */
export async function wearFrame(
  input: z.infer<typeof wearFrameInput>,
  store: Ports,
): Promise<UseCaseResult<{ outcome: "wearing" | "taken_off" }, FrameFailure>> {
  const refused = await counted(store);
  if (refused !== null) return { ok: false, error: refused };
  const outcome = await store.wear(input.frame);
  switch (outcome) {
    case "wearing":
    case "taken_off":
      return { ok: true, value: { outcome } };
    case "not_owned":
      return { ok: false, error: "stale" };
    case "unavailable":
      return { ok: false, error: "unavailable" };
    default: {
      const unknown: never = outcome;
      throw new Error(`unknown wear outcome ${String(unknown)}`);
    }
  }
}

/** One frame's card, as the shop shows it. */
export type ShopFrame = { id: FrameId; price: number; offer: FrameOffer };

export type ShopModel = {
  /** XP earned less the prices paid. */
  toSpend: number;
  /** In the catalog's order. */
  frames: ShopFrame[];
};

/**
 * The shop one learner sees: XP to spend, from XP earned as the profile
 * derives it, and each frame on sale with what its card offers. A frame bought
 * that is no longer sold still counts against XP to spend.
 */
export function shopModel(earned: number, wardrobe: Wardrobe, worn: string | null): ShopModel {
  const toSpend = xpToSpend(earned, wardrobe.purchases);
  const owned = new Set(wardrobe.purchases.map((purchase) => purchase.id));
  const wearing = parseFrameId(worn);
  return {
    toSpend,
    frames: wardrobe.catalog.map((item) => ({
      ...item,
      offer: frameOffer(toSpend, item, owned, wearing),
    })),
  };
}
