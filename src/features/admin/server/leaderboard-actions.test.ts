import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Identity, parseUserId } from "@/domain/auth/identity";
import type { RequestId } from "@/infrastructure/http/request-id";
import { type FakeDb, fakeDb } from "../../../../scripts/testing/fake-db";

// The owner's removal through the real action wrapper
// (docs/spec/15-leaderboard-and-frames-plan.md section 1.3; T-19, T-26): a
// guest, a learner at either level and an admin at aal1 are answered as for a
// missing action and the database is never asked; the admin's change expires
// the cached list, and a failure or an unknown learner does not. The learner
// is named by a key, found among the rows admin_leaderboard() answers, so no
// user ID comes from the browser (WP-15.2 code review 1).

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  caller: null as Identity | null,
  admin: false,
  db: null as unknown as FakeDb,
  changed: vi.fn(),
}));

vi.mock("@/content", () => ({ leaderboardChanged: state.changed }));
vi.mock("@/infrastructure/actions/server-action", async () => {
  const { createActionFactory } = await import("@/infrastructure/actions/define-action");
  return {
    defineAction: createActionFactory({
      context: () =>
        Promise.resolve({
          requestId: "00000000-0000-4000-8000-0000000000aa" as RequestId,
          identify: () => Promise.resolve(state.caller),
          isAdmin: () => Promise.resolve(state.admin),
          count: () => Promise.resolve("allowed" as const),
          services: { db: state.db },
        }),
      log: () => undefined,
      now: () => 0,
    }),
  };
});

const { setLeaderboardBlock } = await import("./leaderboard-actions");
const { learnerKey } = await import("./learner-key");

const ADMIN = parseUserId("00000000-0000-4000-8000-000000002009")!;
const LEARNER = "00000000-0000-4000-8000-000000002004";
const KEY = learnerKey(LEARNER);
/** admin_leaderboard()'s rows: the learner listed, or removed. */
const board = (blocked: boolean) => ({
  data: [
    {
      user_id: LEARNER,
      display_name: "Sam",
      picture_path: null,
      xp: 30,
      place: blocked ? null : 1,
      blocked,
      frame: null,
    },
  ],
});

beforeEach(() => {
  state.caller = null;
  state.admin = false;
  state.db = fakeDb();
  state.changed.mockReset();
});

function asAdmin() {
  state.caller = { userId: ADMIN, aal: "aal2" };
  state.admin = true;
}

describe("setLeaderboardBlock refuses everyone but an admin [T-19, T-26]", () => {
  it("[T-19] answers a guest not_found and asks nothing", async () => {
    expect(await setLeaderboardBlock({ learner: KEY, blocked: true })).toEqual({
      ok: false,
      error: "not_found",
    });
    expect(state.db.calls).toEqual([]);
  });

  it("[T-19] answers a learner at aal1 or aal2 not_found and asks nothing", async () => {
    for (const aal of ["aal1", "aal2"] as const) {
      state.caller = { userId: ADMIN, aal };
      expect(await setLeaderboardBlock({ learner: KEY, blocked: true })).toEqual({
        ok: false,
        error: "not_found",
      });
    }
    expect(state.db.calls).toEqual([]);
    expect(state.changed).not.toHaveBeenCalled();
  });

  it("[T-19] answers an admin at aal1 not_found and asks nothing", async () => {
    state.caller = { userId: ADMIN, aal: "aal1" };
    state.admin = true;
    expect(await setLeaderboardBlock({ learner: KEY, blocked: true })).toEqual({
      ok: false,
      error: "not_found",
    });
    expect(state.db.calls).toEqual([]);
  });

  it("[T-20] refuses a malformed or extra input before the database", async () => {
    asAdmin();
    for (const input of [
      { learner: "not-a-key", blocked: true },
      { learner: KEY.toUpperCase(), blocked: true },
      { learner: KEY, blocked: "yes" },
      { learner: KEY },
      { learner: KEY, blocked: true, onLeaderboard: false },
      // A user ID is not a key: the browser never names a learner by one.
      { learner: LEARNER, blocked: true },
      { target: LEARNER, blocked: true },
    ]) {
      expect(await setLeaderboardBlock(input)).toEqual({ ok: false, error: "invalid_input" });
    }
    expect(state.db.calls).toEqual([]);
  });
});

describe("setLeaderboardBlock for an admin [T-26]", () => {
  it.each([true, false])(
    "[FR-LDB-04] [T-26] sets blocked to %s for the learner the key names, and expires the list",
    async (blocked) => {
      asAdmin();
      state.db.answer(board(!blocked));
      state.db.answer({ data: true });
      expect(await setLeaderboardBlock({ learner: KEY, blocked })).toEqual({
        ok: true,
        value: null,
      });
      expect(state.db.calls.map((call) => call.target)).toEqual([
        "rpc:admin_leaderboard",
        "rpc:set_leaderboard_block",
      ]);
      expect(state.db.calls[1]).toEqual({
        target: "rpc:set_leaderboard_block",
        chain: [["args", [{ target: LEARNER, blocked }]]],
      });
      expect(state.changed).toHaveBeenCalledTimes(1);
    },
  );

  it("[FR-LDB-04] answers not_found to a key no row of the owner's table has, and asks nothing more", async () => {
    asAdmin();
    state.db.answer(board(false));
    expect(
      await setLeaderboardBlock({
        learner: learnerKey("00000000-0000-4000-8000-000000009999"),
        blocked: true,
      }),
    ).toEqual({ ok: false, error: "not_found" });
    expect(state.db.calls.map((call) => call.target)).toEqual(["rpc:admin_leaderboard"]);
    expect(state.changed).not.toHaveBeenCalled();
  });

  it("[T-26] answers unavailable when the owner's table cannot be read", async () => {
    asAdmin();
    state.db.answer({ error: { code: "42501", message: "not_admin" } });
    expect(await setLeaderboardBlock({ learner: KEY, blocked: true })).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(state.changed).not.toHaveBeenCalled();
  });

  it("[T-26] names a learner who no longer exists, and leaves the list alone", async () => {
    asAdmin();
    state.db.answer(board(false));
    state.db.answer({ data: false });
    expect(await setLeaderboardBlock({ learner: KEY, blocked: true })).toEqual({
      ok: false,
      error: "not_found",
    });
    expect(state.changed).not.toHaveBeenCalled();
  });

  it("[T-26] reports a refusal by the database as unavailable, and leaves the list alone", async () => {
    asAdmin();
    state.db.answer(board(false));
    state.db.answer({ error: { code: "42501", message: "not_admin" } });
    expect(await setLeaderboardBlock({ learner: KEY, blocked: true })).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(state.changed).not.toHaveBeenCalled();
  });
});
