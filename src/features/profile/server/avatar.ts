import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { type AvatarProblem, checkAvatar, MAX_AVATAR_BYTES } from "@/domain/avatar";
import type { UseCaseResult } from "@/infrastructure/actions/define-action";
import type { AvatarStore } from "@/infrastructure/db/avatar-store";
import type { ProfileStore } from "@/infrastructure/db/profile-store";

// `updateAvatar` and `removeAvatar` (docs/spec/12-profile-picture-plan.md
// section 3; FR-PRF-02). The picture comes as base64 in a plain object, as
// every action's input does: the wrapper refuses `FormData`, whose JSON form
// would slip past its size limit. Every read and write uses the caller's own
// session, so the bucket's policies and the profile's own-row policy decide.

/** The longest base64 text of a picture of at most 256 KB. */
const MAX_BASE64 = Math.ceil(MAX_AVATAR_BYTES / 3) * 4;

export const updateAvatarInput = z.strictObject({ picture: z.base64().max(MAX_BASE64) });
export const MAX_UPDATE_AVATAR_BYTES = MAX_BASE64 + 64;
export const removeAvatarInput = z.strictObject({});
export const MAX_REMOVE_AVATAR_BYTES = 16;

export type AvatarPorts = {
  profiles: Pick<ProfileStore, "readIdentity" | "setAvatarPath">;
  avatars: AvatarStore;
  /** 32 random hexadecimal digits: a new name for every picture, so no cache serves an old one. */
  newName: () => string;
};

export type UpdateAvatarFailure = AvatarProblem | "rate_limited" | "unavailable";
export type RemoveAvatarFailure = "rate_limited" | "unavailable";

/** The real name maker. */
export const randomAvatarName = () => randomBytes(16).toString("hex");

/** Counts one change against ten an hour for this user (section 3). */
async function counted(avatars: AvatarStore): Promise<"allowed" | RemoveAvatarFailure> {
  const result = await avatars.countChange();
  return result === "refused" ? "rate_limited" : result;
}

/**
 * Deletes every object in the user's folder except those kept. A delete that
 * fails leaves an object behind, which the folder's limit of three bounds and
 * the next change removes.
 */
async function removeOthers(
  userId: string,
  avatars: Pick<AvatarStore, "list" | "remove">,
  keep: ReadonlySet<string>,
): Promise<"removed" | "unavailable"> {
  const paths = await avatars.list(userId);
  if (paths === null) return "unavailable";
  return avatars.remove(paths.filter((path) => !keep.has(path)));
}

/**
 * Stores a new picture and points the profile at it, then deletes the old
 * one. Until the profile points at the new picture, the old one stays in
 * place, so any failure leaves the old picture showing.
 */
export async function updateAvatar(
  userId: string,
  input: z.infer<typeof updateAvatarInput>,
  ports: AvatarPorts,
): Promise<UseCaseResult<{ path: string }, UpdateAvatarFailure>> {
  const allowed = await counted(ports.avatars);
  if (allowed !== "allowed") return { ok: false, error: allowed };
  const bytes = Uint8Array.from(Buffer.from(input.picture, "base64"));
  const check = checkAvatar(bytes);
  if (!check.ok) return { ok: false, error: check.problem };

  const path = `${userId}/${ports.newName()}.webp`;
  if ((await ports.avatars.upload(path, bytes)) === "unavailable") {
    return { ok: false, error: "unavailable" };
  }
  if ((await ports.profiles.setAvatarPath(userId, path)) === "unavailable") {
    await ports.avatars.remove([path]);
    return { ok: false, error: "unavailable" };
  }
  // Another tab may have set a newer picture meanwhile: keep whatever the
  // profile points at now, as well as this one.
  const current = await ports.profiles.readIdentity(userId);
  const keep = new Set([path]);
  if (current?.avatarPath) keep.add(current.avatarPath);
  // The new picture is saved; an old one left behind is removed next time.
  await removeOthers(userId, ports.avatars, keep);
  return { ok: true, value: { path } };
}

/**
 * Deletes the learner's pictures, then clears the profile's path. If the
 * delete fails nothing changes, so the learner can try again; if clearing
 * fails the profile names a missing picture, which shows as the initial and
 * can still be removed.
 */
export async function removeAvatar(
  userId: string,
  ports: Omit<AvatarPorts, "newName">,
): Promise<UseCaseResult<null, RemoveAvatarFailure>> {
  const allowed = await counted(ports.avatars);
  if (allowed !== "allowed") return { ok: false, error: allowed };
  if ((await removeAllPictures(userId, ports.avatars)) === "unavailable") {
    return { ok: false, error: "unavailable" };
  }
  if ((await ports.profiles.setAvatarPath(userId, null)) === "unavailable") {
    return { ok: false, error: "unavailable" };
  }
  return { ok: true, value: null };
}

/** Every picture in the user's folder, deleted: the first step of account deletion (section 3). */
export function removeAllPictures(
  userId: string,
  avatars: Pick<AvatarStore, "list" | "remove">,
): Promise<"removed" | "unavailable"> {
  return removeOthers(userId, avatars, new Set());
}
