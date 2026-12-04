// The rules of course structure that do not need the database
// (docs/spec/04-content-system.md section 4.3, docs/spec/03-experience.md
// section 7.3; FR-ADM-03, FR-ADM-09). The database enforces the publish rule
// again; these keep the dashboard from offering a move it would refuse.

export type ContentStatus = "draft" | "published" | "archived";

/** Section 4.3: the moves between statuses. Archived comes back only as a draft. */
const MOVES: Readonly<Record<ContentStatus, readonly ContentStatus[]>> = {
  draft: ["published", "archived"],
  published: ["draft", "archived"],
  archived: ["draft"],
};

export function statusMoves(from: ContentStatus): readonly ContentStatus[] {
  return MOVES[from];
}

export function canMoveStatus(from: ContentStatus, to: ContentStatus): boolean {
  return MOVES[from].includes(to);
}

export type Direction = "up" | "down";

/**
 * The order after moving one item a place up or down, or undefined when it
 * cannot move: it is first and goes up, last and goes down, or not there.
 */
export function moveInOrder<Id>(
  order: readonly Id[],
  id: Id,
  direction: Direction,
): Id[] | undefined {
  const index = order.indexOf(id);
  if (index === -1) return undefined;
  const other = direction === "up" ? index - 1 : index + 1;
  if (other < 0 || other >= order.length) return undefined;
  const next = [...order];
  next[index] = order[other] as Id;
  next[other] = id;
  return next;
}

/**
 * The order after moving one item to place `to` (from 0), as a drag and drop
 * does; undefined when the item is not there, the place is outside the list,
 * or the item is already there.
 */
export function moveToPlace<Id>(order: readonly Id[], id: Id, to: number): Id[] | undefined {
  const index = order.indexOf(id);
  if (index === -1 || !Number.isInteger(to) || to < 0 || to >= order.length || to === index) {
    return undefined;
  }
  const next = order.filter((item) => item !== id);
  next.splice(to, 0, id);
  return next;
}

/**
 * Where an item lands in the whole list after a drop in a list that shows
 * only some of the items (the tree hides archived ones): just after the
 * shown item now before it, or just before the shown item now after it.
 * Hidden items keep their places. Undefined when the item is not shown.
 */
export function placeAmongShown<Id>(
  whole: readonly Id[],
  shownOrder: readonly Id[],
  id: Id,
): number | undefined {
  const at = shownOrder.indexOf(id);
  if (at === -1 || !whole.includes(id)) return undefined;
  const rest = whole.filter((item) => item !== id);
  const before = shownOrder[at - 1];
  if (before !== undefined) return rest.indexOf(before) + 1;
  const after = shownOrder[at + 1];
  return after === undefined ? 0 : rest.indexOf(after);
}
