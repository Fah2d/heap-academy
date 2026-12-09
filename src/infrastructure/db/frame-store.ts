import "server-only";
import { z } from "zod";
import type { FrameId } from "@/domain/frames";
import { FRAME_IDS } from "@/domain/frames";
import type { CountResult } from "@/infrastructure/actions/action-counter";
import type { SessionClient } from "./session-client";

// The frames on sale, the caller's purchases, and buying and wearing
// (docs/spec/15-leaderboard-and-frames-plan.md sections 3.1 and 3.4;
// ADR-0039). Every call runs with the caller's own session: the catalog's and
// purchases' policies decide what is read, and `buy_cosmetic()` and
// `wear_frame()` act for the session's user only.

/** The frames on sale, in order, and what the caller bought. */
export type Wardrobe = {
  catalog: { id: FrameId; price: number }[];
  purchases: { id: string; price: number }[];
};

export type BuyOutcome = "bought" | "already_owned" | "not_enough_xp" | "not_found" | "unavailable";
export type WearOutcome = "wearing" | "taken_off" | "not_owned" | "unavailable";

export type FrameStore = {
  /** The catalog and the caller's purchases, or null when they cannot be read. */
  wardrobe: () => Promise<Wardrobe | null>;
  /** Buys a frame for the caller, and wears it. */
  buy: (frame: FrameId) => Promise<BuyOutcome>;
  /** Wears a frame the caller owns, or takes it off (null). */
  wear: (frame: FrameId | null) => Promise<WearOutcome>;
  /** Counts one buy or wear against thirty an hour for the caller. */
  countChange: () => Promise<CountResult>;
};

type Db = Pick<SessionClient, "from" | "rpc">;

const catalogRows = z.array(
  z.object({ id: z.string(), kind: z.literal("frame"), price: z.number().int().positive() }),
);
const purchaseRows = z.array(
  z.object({ cosmetic_id: z.string(), price: z.number().int().positive() }),
);
const buyAnswer = z.enum(["bought", "already_owned", "not_enough_xp", "not_found"]);
const wearAnswer = z.enum(["wearing", "taken_off", "not_owned"]);
const known: ReadonlySet<string> = new Set(FRAME_IDS);

export function supabaseFrameStore(db: Db): FrameStore {
  return {
    async wardrobe() {
      const [catalog, purchases] = await Promise.all([
        db.from("cosmetics").select("id, kind, price").eq("kind", "frame").order("position"),
        db.from("purchases").select("cosmetic_id, price"),
      ]);
      if (catalog.error !== null || purchases.error !== null) return null;
      const items = catalogRows.safeParse(catalog.data);
      const owned = purchaseRows.safeParse(purchases.data);
      if (!items.success || !owned.success) return null;
      return {
        // A frame the code cannot draw is not offered: it would be a card
        // with no look (section 3.3).
        catalog: items.data
          .filter((item) => known.has(item.id))
          .map((item) => ({ id: item.id as FrameId, price: item.price })),
        purchases: owned.data.map((purchase) => ({
          id: purchase.cosmetic_id,
          price: purchase.price,
        })),
      };
    },

    async buy(frame) {
      const { data, error } = await db.rpc("buy_cosmetic", { cosmetic: frame });
      if (error !== null) return "unavailable";
      const answer = buyAnswer.safeParse(data);
      return answer.success ? answer.data : "unavailable";
    },

    async wear(frame) {
      // No frame named takes the frame off.
      const { data, error } = await db.rpc("wear_frame", frame === null ? {} : { cosmetic: frame });
      if (error !== null) return "unavailable";
      const answer = wearAnswer.safeParse(data);
      return answer.success ? answer.data : "unavailable";
    },

    async countChange() {
      const { data, error } = await db.rpc("count_frame_change");
      if (error !== null || typeof data !== "boolean") return "unavailable";
      return data ? "allowed" : "refused";
    },
  };
}
