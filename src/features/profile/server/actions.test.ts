import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as DeleteAccount from "./delete-account";
import { SIGN_IN_PER_MINUTE } from "@/infrastructure/actions/action-counter";
import { DEFAULT_PER_MINUTE } from "@/infrastructure/actions/action-counter";
import { buyFrame, deleteAccount, removeAvatar, updateAvatar, wearFrame } from "./actions";

// The action as the server runs it, through the real wrapper (T-01).

const mocks = vi.hoisted(() => ({
  identify: vi.fn(),
  getClaims: vi.fn(),
  deleteUser: vi.fn(),
  count: vi.fn(async (_action: string, _perMinute: number) => "allowed" as const),
  list: vi.fn(),
  remove: vi.fn(),
  countChange: vi.fn(),
  upload: vi.fn(),
  setAvatarPath: vi.fn(),
  leaderboardChanged: vi.fn(),
  frameCount: vi.fn(),
  buy: vi.fn(),
  wear: vi.fn(),
}));
vi.mock("@/content", () => ({ leaderboardChanged: mocks.leaderboardChanged }));
vi.mock("server-only", () => ({}));
vi.mock("@/infrastructure/actions/server-action", async () => {
  const { createActionFactory } = await import("@/infrastructure/actions/define-action");
  return {
    defineAction: createActionFactory({
      context: async () => ({
        requestId: "req-1" as never,
        identify: mocks.identify,
        isAdmin: async () => false,
        count: mocks.count,
        services: {
          db: { auth: { getClaims: mocks.getClaims } },
          avatars: {
            list: mocks.list,
            remove: mocks.remove,
            countChange: mocks.countChange,
            upload: mocks.upload,
          },
          frames: { countChange: mocks.frameCount, buy: mocks.buy, wear: mocks.wear },
          profiles: {
            setAvatarPath: mocks.setAvatarPath,
            readIdentity: async (userId: string) => ({
              displayName: "Sam",
              avatarPath: `${userId}/${"a".repeat(32)}.webp`,
            }),
          },
        },
      }),
      log: () => {},
      now: () => 0,
    }),
  };
});
vi.mock("./delete-account", async (original) => {
  const real = await original<typeof DeleteAccount>();
  return {
    ...real,
    deletionPorts: (
      claims: () => Promise<unknown>,
      removePictures: (userId: string) => Promise<"removed" | "unavailable">,
    ) => ({
      claims,
      removePictures,
      deleteUser: mocks.deleteUser,
      notify: async () => "sent" as const,
      log: () => {},
      now: () => 60_000,
    }),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.identify.mockResolvedValue({ userId: "user-1", aal: "aal1" });
  mocks.getClaims.mockResolvedValue({
    data: { claims: { amr: [{ method: "otp", timestamp: 60 }] } },
  });
  mocks.deleteUser.mockResolvedValue("deleted");
  mocks.list.mockImplementation(async (userId: string) => [
    { path: `${userId}/${"a".repeat(32)}.webp`, createdAt: new Date(0) },
  ]);
  mocks.remove.mockResolvedValue("removed");
  mocks.countChange.mockResolvedValue("allowed");
  mocks.upload.mockResolvedValue("uploaded");
  mocks.setAvatarPath.mockResolvedValue("saved");
  mocks.frameCount.mockResolvedValue("allowed");
  mocks.buy.mockResolvedValue("bought");
  mocks.wear.mockResolvedValue("wearing");
});

// docs/spec/15-leaderboard-and-frames-plan.md section 3.4.
describe("the buyFrame and wearFrame actions", () => {
  it("[FR-FRM-02] buys for the signed-in caller, counted per address and per hour", async () => {
    await expect(buyFrame({ frame: "ring-sky" })).resolves.toEqual({
      ok: true,
      value: { outcome: "bought" },
    });
    expect(mocks.count.mock.calls).toEqual([["buy-frame", DEFAULT_PER_MINUTE]]);
    expect(mocks.frameCount).toHaveBeenCalledOnce();
    expect(mocks.buy.mock.calls).toEqual([["ring-sky"]]);
  });

  it("[FR-FRM-03] wears and takes off for the signed-in caller", async () => {
    await expect(wearFrame({ frame: "dash-lime" })).resolves.toEqual({
      ok: true,
      value: { outcome: "wearing" },
    });
    mocks.wear.mockResolvedValue("taken_off");
    await expect(wearFrame({ frame: null })).resolves.toEqual({
      ok: true,
      value: { outcome: "taken_off" },
    });
    expect(mocks.wear.mock.calls).toEqual([["dash-lime"], [null]]);
  });

  it("[T-08] refuses a caller who is not signed in, and asks the database nothing", async () => {
    mocks.identify.mockResolvedValue(null);
    await expect(buyFrame({ frame: "ring-sky" })).resolves.toEqual({
      ok: false,
      error: "not_signed_in",
    });
    await expect(wearFrame({ frame: null })).resolves.toEqual({
      ok: false,
      error: "not_signed_in",
    });
    expect(mocks.frameCount).not.toHaveBeenCalled();
    expect(mocks.buy).not.toHaveBeenCalled();
    expect(mocks.wear).not.toHaveBeenCalled();
  });

  it.each([
    [{ frame: "ring-gold" }],
    [{ frame: "ring-sky", price: 1 }],
    [{ frame: "ring-sky", userId: "someone-else" }],
  ])("[T-30] refuses %j: no price, user or unknown frame is accepted", async (input) => {
    await expect(buyFrame(input as never)).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    expect(mocks.buy).not.toHaveBeenCalled();
  });

  it("[FR-FRM-02] does not expire the cached leaderboard: a frame shows to others within a minute", async () => {
    await buyFrame({ frame: "ring-sky" });
    await wearFrame({ frame: null });
    expect(mocks.leaderboardChanged).not.toHaveBeenCalled();
  });
});

describe("[FR-PRF-03] [T-01] the deleteAccount action", () => {
  it("deletes the signed-in caller, from the session's own claims", async () => {
    await expect(deleteAccount({ confirmation: "DELETE" })).resolves.toMatchObject({ ok: true });
    expect(mocks.deleteUser.mock.calls).toEqual([["user-1"]]);
  });

  it("[T-17] expires the cached leaderboard once the account is deleted, and not when it is not", async () => {
    await deleteAccount({ confirmation: "DELETE" });
    expect(mocks.leaderboardChanged).toHaveBeenCalledTimes(1);
    mocks.leaderboardChanged.mockClear();
    mocks.getClaims.mockResolvedValue({ data: { claims: { amr: [] } } });
    await deleteAccount({ confirmation: "DELETE" });
    expect(mocks.leaderboardChanged).not.toHaveBeenCalled();
  });

  it("[T-17] deletes the caller's own pictures, before and after the account, through the caller's session", async () => {
    await deleteAccount({ confirmation: "DELETE" });
    expect(mocks.list.mock.calls).toEqual([["user-1"], ["user-1"]]);
    expect(mocks.remove.mock.calls).toEqual([
      [[`user-1/${"a".repeat(32)}.webp`]],
      [[`user-1/${"a".repeat(32)}.webp`]],
    ]);
  });

  it("[T-14] counts each call against the lower limit of sign-in, not the default", async () => {
    await deleteAccount({ confirmation: "DELETE" });
    expect(mocks.count.mock.calls).toEqual([["delete-account", SIGN_IN_PER_MINUTE]]);
  });

  it("refuses a caller who is not signed in", async () => {
    mocks.identify.mockResolvedValue(null);
    await expect(deleteAccount({ confirmation: "DELETE" })).resolves.toEqual({
      ok: false,
      error: "not_signed_in",
    });
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it("refuses a request that names another user", async () => {
    await expect(deleteAccount({ confirmation: "DELETE", userId: "user-2" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it("refuses an old session", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { amr: [] } } });
    await expect(deleteAccount({ confirmation: "DELETE" })).resolves.toEqual({
      ok: false,
      error: "sign_in_again",
    });
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });
});

describe("[FR-PRF-02] [T-08] the picture actions", () => {
  it("refuse a caller who is not signed in, before any work", async () => {
    mocks.identify.mockResolvedValue(null);
    await expect(removeAvatar({})).resolves.toEqual({ ok: false, error: "not_signed_in" });
    await expect(updateAvatar({ picture: "AAAA" })).resolves.toEqual({
      ok: false,
      error: "not_signed_in",
    });
    expect(mocks.countChange).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("remove only the caller's own folder", async () => {
    await expect(removeAvatar({})).resolves.toEqual({ ok: true, value: null });
    expect(mocks.list.mock.calls).toEqual([["user-1"]]);
    expect(mocks.remove.mock.calls).toEqual([[[`user-1/${"a".repeat(32)}.webp`]]]);
    expect(mocks.setAvatarPath.mock.calls).toEqual([["user-1", null]]);
  });

  it("refuse a request that names a user or a path", async () => {
    await expect(removeAvatar({ userId: "user-2" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    await expect(updateAvatar({ picture: "AAAA", path: "user-2/x.webp" })).resolves.toEqual({
      ok: false,
      error: "invalid_input",
    });
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("refuse FormData, whose size the wrapper cannot measure", async () => {
    const form = new FormData();
    form.set("picture", "AAAA");
    await expect(updateAvatar(form)).resolves.toEqual({ ok: false, error: "invalid_input" });
  });

  it("[T-14] are counted per address and minute at the default, and per user and hour", async () => {
    await removeAvatar({});
    await updateAvatar({ picture: "AAAA" });
    expect(mocks.count.mock.calls).toEqual([
      ["remove-avatar", DEFAULT_PER_MINUTE],
      ["update-avatar", DEFAULT_PER_MINUTE],
    ]);
    expect(mocks.countChange).toHaveBeenCalledTimes(2);
  });
});
