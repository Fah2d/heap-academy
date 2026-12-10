// Frames (docs/spec/15-leaderboard-and-frames-plan.md sections 0, 3.2 and
// 3.3; ADR-0039). The catalog and its prices live in the database; which
// frames the code can draw lives here, and their look in src/ui/frame.css.
// XP earned never goes down; XP to spend is XP earned less the prices of what
// the learner bought.

/** Every frame the code can draw, in the catalog's order. */
export const FRAME_IDS = [
  "ring-sky",
  "ring-mint",
  "ring-rose",
  "ring-violet",
  "double-silver",
  "dash-lime",
  "split-sky-rose",
  "split-mint-violet",
] as const;

export type FrameId = (typeof FRAME_IDS)[number];

const known: ReadonlySet<string> = new Set(FRAME_IDS);

/** A frame the code can draw, or null: an ID it does not know draws no ring. */
export function parseFrameId(value: unknown): FrameId | null {
  return typeof value === "string" && known.has(value) ? (value as FrameId) : null;
}

/** XP earned less the prices paid, never below 0. */
export function xpToSpend(earned: number, purchases: readonly { price: number }[]): number {
  const spent = purchases.reduce((sum, purchase) => sum + purchase.price, 0);
  return Math.max(0, earned - spent);
}

/** One frame on sale. */
export type FrameItem = { id: FrameId; price: number };

/** What a frame's card offers the learner (section 3.4). */
export type FrameOffer =
  | { kind: "wearing" }
  | { kind: "owned" }
  /** `left`: the XP to spend after buying it. */
  | { kind: "can-buy"; left: number }
  /** `missing`: the XP still needed. */
  | { kind: "short"; missing: number };

export function frameOffer(
  toSpend: number,
  item: FrameItem,
  owned: ReadonlySet<string>,
  worn: FrameId | null,
): FrameOffer {
  if (owned.has(item.id)) return worn === item.id ? { kind: "wearing" } : { kind: "owned" };
  if (toSpend >= item.price) return { kind: "can-buy", left: toSpend - item.price };
  return { kind: "short", missing: item.price - toSpend };
}
