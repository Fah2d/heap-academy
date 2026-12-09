import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Identity, parseUserId } from "@/domain/auth/identity";
import { DEFAULT_PER_MINUTE } from "@/infrastructure/actions/action-counter";

// Joining and leaving the leaderboard through the real action wrapper
// (docs/spec/15-leaderboard-and-frames-plan.md section 1.3; ADR-0036, T-08,
// T-14): a guest is refused before anything is asked; the learner's own row
// is the one written; ten joins an hour are counted before the write, and a
// leave always goes through; neither expires the cached list.

const mocks = vi.hoisted(() => ({
  caller: null as Identity | null,
  count: vi.fn(async (_action: string, _perMinute: number) => "allowed" as const),
  countChange: vi.fn(),
  setJoined: vi.fn(),
  leaderboardChanged: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/content", () => ({ leaderboardChanged: mocks.leaderboardChanged }));
vi.mock("@/infrastructure/actions/server-action", async () => {
  const { createActionFactory } = await import("@/infrastructure/actions/define-action");
  return {
    defineAction: createActionFactory({
      context: async () => ({
        requestId: "req-1" as never,
        identify: async () => mocks.caller,
        isAdmin: async () => false,
        count: mocks.count,
        services: {
          leaderboard: { countChange: mocks.countChange, setJoined: mocks.setJoined },
        },
      }),
      log: () => {},
      now: () => 0,
    }),
  };
});

const { joinLeaderboard, leaveLeaderboard } = await import("../index");

const USER = parseUserId("00000000-0000-4000-8000-000000002001")!;

beforeEach(() => {
  mocks.caller = { userId: USER, aal: "aal1" };
  mocks.count.mockClear();
  mocks.countChange.mockReset().mockResolvedValue("allowed");
  mocks.setJoined.mockReset().mockResolvedValue("saved");
  mocks.leaderboardChanged.mockReset();
});

const actions = [
  ["joinLeaderboard", joinLeaderboard, true],
  ["leaveLeaderboard", leaveLeaderboard, false],
] as const;

describe("joining and leaving the leaderboard", () => {
  it.each(actions)("[T-08] %s: a guest is refused and nothing is asked", async (_, action) => {
    mocks.caller = null;
    expect(await action({})).toEqual({ ok: false, error: "not_signed_in" });
    expect(mocks.countChange).not.toHaveBeenCalled();
    expect(mocks.setJoined).not.toHaveBeenCalled();
  });

  it.each(actions)(
    "[T-08] %s: writes the caller's own row and leaves the cached list alone",
    async (_, action, joined) => {
      expect(await action({})).toEqual({ ok: true, value: null });
      expect(mocks.setJoined).toHaveBeenCalledWith(USER, joined);
      expect(mocks.leaderboardChanged).not.toHaveBeenCalled();
    },
  );

  it.each(actions)(
    "[T-14] %s: is counted per address at the default rate",
    async (name, action) => {
      await action({});
      expect(mocks.count).toHaveBeenCalledWith(
        name === "joinLeaderboard" ? "join-leaderboard" : "leave-leaderboard",
        DEFAULT_PER_MINUTE,
      );
    },
  );

  it("[T-14] joinLeaderboard: is counted per learner and hour before it writes", async () => {
    await joinLeaderboard({});
    expect(mocks.countChange).toHaveBeenCalledTimes(1);
    expect(mocks.countChange.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.setJoined.mock.invocationCallOrder[0]!,
    );
  });

  it("[T-14] joinLeaderboard: the eleventh join in an hour is refused and nothing is written", async () => {
    mocks.countChange.mockResolvedValue("refused");
    expect(await joinLeaderboard({})).toEqual({ ok: false, error: "rate_limited" });
    expect(mocks.setJoined).not.toHaveBeenCalled();
  });

  it("[T-14] joinLeaderboard: a counter that does not answer refuses, and nothing is written", async () => {
    mocks.countChange.mockResolvedValue("unavailable");
    expect(await joinLeaderboard({})).toEqual({ ok: false, error: "unavailable" });
    expect(mocks.setJoined).not.toHaveBeenCalled();
  });

  it("[T-26] leaveLeaderboard: always goes through, whatever the hourly count says", async () => {
    mocks.countChange.mockResolvedValue("refused");
    expect(await leaveLeaderboard({})).toEqual({ ok: true, value: null });
    expect(mocks.countChange).not.toHaveBeenCalled();
    expect(mocks.setJoined).toHaveBeenCalledWith(USER, false);
  });

  it.each(actions)("[T-08] %s: a failed write is unavailable", async (_, action) => {
    mocks.setJoined.mockResolvedValue("unavailable");
    expect(await action({})).toEqual({ ok: false, error: "unavailable" });
  });

  it.each(actions)(
    "[T-08] %s: refuses any input but an empty object, a user ID above all",
    async (_, action) => {
      for (const input of [{ userId: USER }, { joined: true }, null, "join"]) {
        expect(await action(input)).toEqual({ ok: false, error: "invalid_input" });
      }
      expect(mocks.setJoined).not.toHaveBeenCalled();
    },
  );
});
