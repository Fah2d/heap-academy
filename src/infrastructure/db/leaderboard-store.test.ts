import { describe, expect, it, vi } from "vitest";
import { parseUserId } from "@/domain/auth/identity";
import { supabaseLeaderboardStore } from "./leaderboard-store";

vi.mock("server-only", () => ({}));

// docs/spec/15-leaderboard-and-frames-plan.md section 1.3: the caller's
// standing, join and leave, and the join counter, over the caller's session.

type Answer = { data: unknown; error: { code: string } | null };

const ok = (data: unknown): Answer => ({ data, error: null });
const failed: Answer = { data: null, error: { code: "08006" } };

function fakeDb(answers: { rpc?: Answer; update?: Answer }) {
  const seen: { rpc: string[]; retry: unknown[]; update?: unknown; filters: string[][] } = {
    rpc: [],
    retry: [],
    filters: [],
  };
  const db = {
    rpc: (name: string) => {
      seen.rpc.push(name);
      const answer = Promise.resolve(answers.rpc);
      return Object.assign(answer, {
        retry: (value: unknown) => {
          seen.retry.push(value);
          return answer;
        },
      });
    },
    from: (table: string) => ({
      update: (values: unknown) => ({
        eq: (column: string, value: string) => {
          seen.update = values;
          seen.filters.push([table, column, value]);
          return { select: () => Promise.resolve(answers.update) };
        },
      }),
    }),
  };
  return { db: db as never, seen };
}

const USER = parseUserId("00000000-0000-4000-8000-000000002001")!;

describe("the leaderboard store [T-08]", () => {
  it("[T-08] reads the caller's standing from leaderboard_standing(), once", async () => {
    const { db, seen } = fakeDb({
      rpc: ok([{ on_leaderboard: true, blocked: false, xp: 75, place: 3, name_shown: true }]),
    });
    expect(await supabaseLeaderboardStore(db).standing()).toEqual({
      onLeaderboard: true,
      blocked: false,
      xp: 75,
      place: 3,
      nameShown: true,
    });
    expect(seen.rpc).toEqual(["leaderboard_standing"]);
    expect(seen.retry).toEqual([false]);
  });

  it("[T-08] reads a standing with no place", async () => {
    const { db } = fakeDb({
      rpc: ok([{ on_leaderboard: false, blocked: false, xp: 0, place: null, name_shown: false }]),
    });
    expect(await supabaseLeaderboardStore(db).standing()).toEqual({
      onLeaderboard: false,
      blocked: false,
      xp: 0,
      place: null,
      nameShown: false,
    });
  });

  it.each([
    ["a failed call", failed],
    ["no row", ok([])],
    ["two rows", ok([{}, {}])],
    [
      "a row of the wrong shape",
      ok([{ on_leaderboard: "yes", blocked: false, xp: 1, place: 1, name_shown: true }]),
    ],
    ["a row with no name_shown", ok([{ on_leaderboard: true, blocked: false, xp: 1, place: 1 }])],
  ])("[T-08] gives null for %s", async (_name, answer) => {
    const { db } = fakeDb({ rpc: answer });
    expect(await supabaseLeaderboardStore(db).standing()).toBeNull();
  });

  it("[T-08] joins on the caller's own row only", async () => {
    const { db, seen } = fakeDb({ update: ok([{ user_id: USER }]) });
    expect(await supabaseLeaderboardStore(db).setJoined(USER, true)).toBe("saved");
    expect(seen.update).toEqual({ on_leaderboard: true });
    expect(seen.filters).toEqual([["profiles", "user_id", USER]]);
  });

  it("[T-08] leaves", async () => {
    const { db, seen } = fakeDb({ update: ok([{ user_id: USER }]) });
    expect(await supabaseLeaderboardStore(db).setJoined(USER, false)).toBe("saved");
    expect(seen.update).toEqual({ on_leaderboard: false });
  });

  it.each([
    ["a failed update", failed],
    ["no row reached", ok([])],
  ])("[T-08] reports %s as unavailable", async (_name, answer) => {
    const { db } = fakeDb({ update: answer });
    expect(await supabaseLeaderboardStore(db).setJoined(USER, true)).toBe("unavailable");
  });

  it.each([
    [ok(true), "allowed"],
    [ok(false), "refused"],
    [failed, "unavailable"],
    [ok(null), "unavailable"],
  ] as const)("[T-14] counts a change: %o is %s", async (answer, expected) => {
    const { db, seen } = fakeDb({ rpc: answer });
    expect(await supabaseLeaderboardStore(db).countChange()).toBe(expected);
    expect(seen.rpc).toEqual(["count_leaderboard_change"]);
  });
});
