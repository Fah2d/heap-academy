import { describe, expect, it } from "vitest";
import {
  canMoveStatus,
  type ContentStatus,
  moveInOrder,
  moveToPlace,
  statusMoves,
} from "./structure";

describe("statusMoves [FR-ADM-03, FR-ADM-09]", () => {
  it("follows the states of the content system, section 4.3", () => {
    const all: ContentStatus[] = ["draft", "published", "archived"];
    const allowed = all.flatMap((from) =>
      all.filter((to) => canMoveStatus(from, to)).map((to) => `${from}>${to}`),
    );
    expect(allowed).toEqual([
      "draft>published",
      "draft>archived",
      "published>draft",
      "published>archived",
      "archived>draft",
    ]);
    expect(statusMoves("archived")).toEqual(["draft"]);
  });
});

describe("moveInOrder [FR-ADM-03]", () => {
  const order = ["a", "b", "c"];

  it("swaps with the neighbour", () => {
    expect(moveInOrder(order, "b", "up")).toEqual(["b", "a", "c"]);
    expect(moveInOrder(order, "b", "down")).toEqual(["a", "c", "b"]);
  });

  it("refuses to move past either end, or an item that is not there", () => {
    expect(moveInOrder(order, "a", "up")).toBeUndefined();
    expect(moveInOrder(order, "c", "down")).toBeUndefined();
    expect(moveInOrder(order, "x", "up")).toBeUndefined();
  });

  it("leaves the given order untouched", () => {
    moveInOrder(order, "b", "up");
    expect(order).toEqual(["a", "b", "c"]);
  });
});

describe("moveToPlace [FR-ADM-03]", () => {
  const order = ["a", "b", "c", "d"];

  it("moves an item to any place, as a drop does", () => {
    expect(moveToPlace(order, "a", 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveToPlace(order, "d", 0)).toEqual(["d", "a", "b", "c"]);
    expect(moveToPlace(order, "b", 3)).toEqual(["a", "c", "d", "b"]);
  });

  it("refuses a place outside the list, the place it is in, or an item that is not there", () => {
    expect(moveToPlace(order, "a", 4)).toBeUndefined();
    expect(moveToPlace(order, "a", -1)).toBeUndefined();
    expect(moveToPlace(order, "a", 1.5)).toBeUndefined();
    expect(moveToPlace(order, "b", 1)).toBeUndefined();
    expect(moveToPlace(order, "x", 0)).toBeUndefined();
  });

  it("leaves the given order untouched", () => {
    moveToPlace(order, "a", 3);
    expect(order).toEqual(["a", "b", "c", "d"]);
  });
});
