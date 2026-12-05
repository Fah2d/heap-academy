import { describe, expect, it, vi } from "vitest";
import type { AvatarStore } from "@/infrastructure/db/avatar-store";
import type { ProfileStore } from "@/infrastructure/db/profile-store";
import {
  type AvatarPorts,
  MAX_UPDATE_AVATAR_BYTES,
  removeAllPictures,
  removeAvatar,
  updateAvatar,
  updateAvatarInput,
} from "./avatar";

vi.mock("server-only", () => ({}));

// A 256 by 256 WebP from Chromium's canvas, and one of 64 by 48.
const PICTURE =
  "UklGRp4CAABXRUJQVlA4WAoAAAAgAAAA/wAA/wAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggsAAAAPAQAJ0BKgABAAE+USiSRyOioaEgKABwCglpbuF3YRtADDCLk5D32ygZeLk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych76wADt/QfFy///6aR//Rh//4Yf4lPLZSkwoAAAAAAAAAAA";
const SMALL =
  "UklGRiwCAABXRUJQVlA4WAoAAAAgAAAAPwAALwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggPgAAAHADAJ0BKkAAMAA+USiRRqOioaEiqABwCglnAAAZar9WzfUgAACb+eoj//+jD//ww//8MP71+WhaxuSMoAAA";

const USER = "00000000-0000-4000-8000-000000000001";
const OLD = `${USER}/${"a".repeat(32)}.webp`;
const NEW = `${USER}/${"b".repeat(32)}.webp`;

function fakes(over: { avatars?: Partial<AvatarStore>; profiles?: Partial<ProfileStore> } = {}) {
  const folder = new Set([OLD]);
  let current: string | null = OLD;
  const avatars = {
    countChange: vi.fn<AvatarStore["countChange"]>(async () => "allowed"),
    upload: vi.fn<AvatarStore["upload"]>(async (path) => {
      folder.add(path);
      return "uploaded";
    }),
    download: vi.fn<AvatarStore["download"]>(async () => null),
    list: vi.fn<AvatarStore["list"]>(async () => [...folder]),
    remove: vi.fn<AvatarStore["remove"]>(async (paths) => {
      for (const path of paths) folder.delete(path);
      return "removed";
    }),
    ...over.avatars,
  };
  const profiles = {
    readIdentity: vi.fn<ProfileStore["readIdentity"]>(async () => ({
      displayName: "Sam",
      avatarPath: current,
    })),
    setAvatarPath: vi.fn<ProfileStore["setAvatarPath"]>(async (_user, path) => {
      current = path;
      return "saved";
    }),
    ...over.profiles,
  };
  const ports: AvatarPorts = { avatars, profiles, newName: () => "b".repeat(32) };
  return { ports, avatars, profiles, folder, current: () => current };
}

describe("[FR-PRF-02] changing the picture", () => {
  it("stores the new picture under a new name, points the profile at it, then deletes the old one", async () => {
    const { ports, avatars, folder, current } = fakes();
    await expect(updateAvatar(USER, { picture: PICTURE }, ports)).resolves.toEqual({
      ok: true,
      value: { path: NEW },
    });
    expect(avatars.upload).toHaveBeenCalledWith(NEW, expect.any(Uint8Array));
    expect(current()).toBe(NEW);
    expect([...folder]).toEqual([NEW]);
  });

  it("[T-14] counts the change before any work, and does nothing past ten an hour", async () => {
    const { ports, avatars, profiles } = fakes({
      avatars: { countChange: vi.fn<AvatarStore["countChange"]>(async () => "refused") },
    });
    await expect(updateAvatar(USER, { picture: PICTURE }, ports)).resolves.toEqual({
      ok: false,
      error: "rate_limited",
    });
    expect(avatars.upload).not.toHaveBeenCalled();
    expect(profiles.setAvatarPath).not.toHaveBeenCalled();
  });

  it("[T-14] does nothing when the counter cannot answer", async () => {
    const { ports, avatars } = fakes({
      avatars: { countChange: vi.fn<AvatarStore["countChange"]>(async () => "unavailable") },
    });
    await expect(updateAvatar(USER, { picture: PICTURE }, ports)).resolves.toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(avatars.upload).not.toHaveBeenCalled();
  });

  it.each([
    ["a WebP of another size", SMALL, "not_an_image"],
    [
      "a PNG",
      Buffer.from([0x89, 0x50, 0x4e, 0x47, ...new Array<number>(60).fill(1)]).toString("base64"),
      "not_an_image",
    ],
    ["text", Buffer.from("<script>alert(1)</script>").toString("base64"), "not_an_image"],
  ])("refuses %s and keeps the old picture", async (_name, picture, problem) => {
    const { ports, avatars, current } = fakes();
    await expect(updateAvatar(USER, { picture }, ports)).resolves.toEqual({
      ok: false,
      error: problem,
    });
    expect(avatars.upload).not.toHaveBeenCalled();
    expect(current()).toBe(OLD);
  });

  it("keeps the old picture when the upload fails", async () => {
    const { ports, profiles, folder, current } = fakes({
      avatars: { upload: vi.fn<AvatarStore["upload"]>(async () => "unavailable") },
    });
    await expect(updateAvatar(USER, { picture: PICTURE }, ports)).resolves.toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(profiles.setAvatarPath).not.toHaveBeenCalled();
    expect(current()).toBe(OLD);
    expect([...folder]).toEqual([OLD]);
  });

  it("keeps the old picture and deletes the new one when the profile cannot be changed", async () => {
    const { ports, folder } = fakes({
      profiles: { setAvatarPath: vi.fn<ProfileStore["setAvatarPath"]>(async () => "unavailable") },
    });
    await expect(updateAvatar(USER, { picture: PICTURE }, ports)).resolves.toEqual({
      ok: false,
      error: "unavailable",
    });
    expect([...folder]).toEqual([OLD]);
  });

  it("still succeeds when the old picture cannot be deleted; the next change removes it", async () => {
    const { ports, current } = fakes({
      avatars: { remove: vi.fn<AvatarStore["remove"]>(async () => "unavailable") },
    });
    await expect(updateAvatar(USER, { picture: PICTURE }, ports)).resolves.toMatchObject({
      ok: true,
    });
    expect(current()).toBe(NEW);
  });

  it("removes a picture left behind by an earlier failure", async () => {
    const stray = `${USER}/${"c".repeat(32)}.webp`;
    const { ports, folder } = fakes();
    folder.add(stray);
    await updateAvatar(USER, { picture: PICTURE }, ports);
    expect([...folder]).toEqual([NEW]);
  });

  it("keeps a picture another tab set meanwhile", async () => {
    const other = `${USER}/${"d".repeat(32)}.webp`;
    const { ports, folder } = fakes({
      profiles: {
        readIdentity: vi.fn<ProfileStore["readIdentity"]>(async () => ({
          displayName: "Sam",
          avatarPath: other,
        })),
      },
    });
    folder.add(other);
    await updateAvatar(USER, { picture: PICTURE }, ports);
    expect([...folder].sort()).toEqual([NEW, other].sort());
  });

  it("[T-08] accepts only the picture, as base64, and nothing that names a user or a path", () => {
    expect(updateAvatarInput.safeParse({ picture: PICTURE }).success).toBe(true);
    for (const input of [
      {},
      { picture: "not base64!" },
      { picture: PICTURE, path: `${USER}/x.webp` },
      { picture: PICTURE, userId: "someone-else" },
      { picture: "A".repeat(349_532) },
    ]) {
      expect(updateAvatarInput.safeParse(input).success).toBe(false);
    }
    expect(JSON.stringify({ picture: "A".repeat(349_528) }).length).toBeLessThanOrEqual(
      MAX_UPDATE_AVATAR_BYTES,
    );
  });
});

describe("[FR-PRF-02] removing the picture", () => {
  it("deletes every picture in the folder, then clears the profile", async () => {
    const order: string[] = [];
    const { ports, folder, current } = fakes();
    const remove = ports.avatars.remove;
    ports.avatars.remove = async (paths) => {
      order.push("files");
      return remove(paths);
    };
    const set = ports.profiles.setAvatarPath;
    ports.profiles.setAvatarPath = async (user, path) => {
      order.push("profile");
      return set(user, path);
    };
    await expect(removeAvatar(USER, ports)).resolves.toEqual({ ok: true, value: null });
    expect(order).toEqual(["files", "profile"]);
    expect(folder.size).toBe(0);
    expect(current()).toBeNull();
  });

  it("[T-14] counts against the same ten an hour", async () => {
    const { ports, avatars } = fakes({
      avatars: { countChange: vi.fn<AvatarStore["countChange"]>(async () => "refused") },
    });
    await expect(removeAvatar(USER, ports)).resolves.toEqual({ ok: false, error: "rate_limited" });
    expect(avatars.remove).not.toHaveBeenCalled();
  });

  it("changes nothing when the files cannot be deleted, so the learner can try again", async () => {
    const { ports, profiles } = fakes({
      avatars: { remove: vi.fn<AvatarStore["remove"]>(async () => "unavailable") },
    });
    await expect(removeAvatar(USER, ports)).resolves.toEqual({ ok: false, error: "unavailable" });
    expect(profiles.setAvatarPath).not.toHaveBeenCalled();
  });

  it("says so when the files cannot be listed", async () => {
    const { ports } = fakes({ avatars: { list: vi.fn<AvatarStore["list"]>(async () => null) } });
    await expect(removeAvatar(USER, ports)).resolves.toEqual({ ok: false, error: "unavailable" });
  });

  it("says so when the profile cannot be cleared", async () => {
    const { ports } = fakes({
      profiles: { setAvatarPath: vi.fn<ProfileStore["setAvatarPath"]>(async () => "unavailable") },
    });
    await expect(removeAvatar(USER, ports)).resolves.toEqual({ ok: false, error: "unavailable" });
  });
});

describe("[FR-PRF-03] [T-17] the pictures at account deletion", () => {
  it("deletes every object in the folder", async () => {
    const { avatars, folder } = fakes();
    folder.add(NEW);
    await expect(removeAllPictures(USER, avatars)).resolves.toBe("removed");
    expect(avatars.list).toHaveBeenCalledWith(USER);
    expect(folder.size).toBe(0);
  });

  it("is unavailable when the folder cannot be listed", async () => {
    const { avatars } = fakes({ avatars: { list: vi.fn<AvatarStore["list"]>(async () => null) } });
    await expect(removeAllPictures(USER, avatars)).resolves.toBe("unavailable");
  });
});
