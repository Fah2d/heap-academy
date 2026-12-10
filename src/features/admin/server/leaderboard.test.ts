import { describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../../scripts/testing/fake-db";
import { adminLeaderboard } from "./leaderboard";

// The owner's leaderboard read (docs/spec/15-leaderboard-and-frames-plan.md
// section 1.3; T-26): one call to the admin-only function, parsed, split into
// the listed learners and the removed ones.

vi.mock("server-only", () => ({}));

const A = "00000000-0000-4000-8000-000000002001";
const D = "00000000-0000-4000-8000-000000002004";

const row = (overrides: object) => ({
  user_id: A,
  display_name: "Learner A",
  picture_path: null,
  xp: 75,
  place: 1,
  blocked: false,
  frame: null,
  ...overrides,
});

describe("adminLeaderboard [T-26]", () => {
  it("[T-26] [FR-FRM-03] splits the answer into listed learners with places and frames, and removed learners", async () => {
    const db = fakeDb();
    db.answer({
      data: [
        row({ picture_path: `${A}/${"a".repeat(32)}.webp`, frame: "dash-lime" }),
        row({ user_id: D, display_name: "Learner D", xp: 30, place: null, blocked: true }),
      ],
    });
    expect(await adminLeaderboard(db as never)).toEqual({
      ok: true,
      listed: [
        {
          userId: A,
          displayName: "Learner A",
          picturePath: `${A}/${"a".repeat(32)}.webp`,
          xp: 75,
          frame: "dash-lime",
          place: 1,
        },
      ],
      removed: [{ userId: D, displayName: "Learner D", picturePath: null, xp: 30, frame: null }],
    });
    expect(db.calls.map((call) => call.target)).toEqual(["rpc:admin_leaderboard"]);
  });

  it("[FR-FRM-03] reads a worn frame the code does not know as none", async () => {
    const db = fakeDb();
    db.answer({ data: [row({ frame: "ring-gold" })] });
    const board = await adminLeaderboard(db as never);
    expect(board.ok && board.listed[0]?.frame).toBeNull();
  });

  it.each([
    ["a refusal", { error: { code: "42501" } }],
    ["a row of the wrong shape", { data: [row({ xp: "75" })] }],
    ["a listed row with no place", { data: [row({ place: null })] }],
    ["a user ID that is not one", { data: [row({ user_id: "nobody" })] }],
  ])("[T-26] fails on %s", async (_name, answer) => {
    const db = fakeDb();
    db.answer(answer);
    expect(await adminLeaderboard(db as never)).toEqual({ ok: false });
  });
});
