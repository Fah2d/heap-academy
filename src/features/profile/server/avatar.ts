import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { type AvatarProblem, checkAvatar, MAX_AVATAR_BYTES } from "@/domain/avatar";
import type { UseCaseResult } from "@/infrastructure/actions/define-action";
import type { AvatarStore, StoredPicture } from "@/infrastructure/db/avatar-store";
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
  now: () => Date;
};

export type UpdateAvatarFailure = AvatarProblem | "rate_limited" | "unavailable";
export type RemoveAvatarFailure = "rate_limited" | "unavailable";

/**
 * How old an object must be before a change may delete it without the profile
 * naming it. Younger, it may be another tab's upload that is about to be named.
 */
export const STALE_PICTURE_MS = 10 * 60 * 1000;

/** The real name maker. */
export const randomAvatarName = () => randomBytes(16).toString("hex");

/** Counts one change against ten an hour for this user (section 3). */
async function counted(avatars: AvatarStore): Promise<"allowed" | RemoveAvatarFailure> {
  const result = await avatars.countChange();
  return result === "refused" ? "rate_limited" : result;
}

/** The pictures left behind by a failed delete or a lost race: not kept, and old enough. */
function stale(pictures: readonly StoredPicture[], keep: string | null, now: Date): string[] {
  return pictures
    .filter(
      ({ path, createdAt }) =>
        path !== keep &&
        createdAt !== null &&
        now.getTime() - createdAt.getTime() >= STALE_PICTURE_MS,
    )
    .map(({ path }) => path);
}

/**
 * Stores a new picture and points the profile at it, then deletes the picture
 * it replaced. Until the profile points at the new picture, the old one stays
 * in place, so any failure leaves the old picture showing. Only the replaced
 * picture and stale leftovers are deleted: a picture another tab has just
 * uploaded, and is about to name, is never touched.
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

  const identity = await ports.profiles.readIdentity(userId);
  const previous = identity?.avatarPath ?? null;
  // Room first: the folder holds three objects at most. Not when the profile
  // could not be read, since then any stored picture may be the one it names;
  // the replaced picture then stays until a later change finds it stale.
  if (identity !== null) {
    const pictures = await ports.avatars.list(userId);
    if (pictures !== null) await ports.avatars.remove(stale(pictures, previous, ports.now()));
  }

  const path = `${userId}/${ports.newName()}.webp`;
  if ((await ports.avatars.upload(path, bytes)) === "unavailable") {
    return { ok: false, error: "unavailable" };
  }
  if ((await ports.profiles.setAvatarPath(userId, path)) === "unavailable") {
    await ports.avatars.remove([path]);
    return { ok: false, error: "unavailable" };
  }
  // The new picture is saved; one left behind is removed once it is stale.
  if (previous !== null && previous !== path) await ports.avatars.remove([previous]);
  return { ok: true, value: { path } };
}

/**
 * Deletes the learner's picture and stale leftovers, then clears the
 * profile's path. If the delete fails nothing changes, so the learner can try
 * again; if clearing fails the profile names a missing picture, which shows as
 * the initial and can still be removed. A picture another tab uploads
 * meanwhile is left for its own change, or for a later one once stale.
 */
export async function removeAvatar(
  userId: string,
  ports: Omit<AvatarPorts, "newName">,
): Promise<UseCaseResult<null, RemoveAvatarFailure>> {
  const allowed = await counted(ports.avatars);
  if (allowed !== "allowed") return { ok: false, error: allowed };
  const identity = await ports.profiles.readIdentity(userId);
  const pictures = await ports.avatars.list(userId);
  if (identity === null || pictures === null) return { ok: false, error: "unavailable" };
  const current = identity.avatarPath;
  const doomed = [
    ...pictures.filter(({ path }) => path === current).map(({ path }) => path),
    ...stale(pictures, current, ports.now()),
  ];
  if ((await ports.avatars.remove(doomed)) === "unavailable") {
    return { ok: false, error: "unavailable" };
  }
  if ((await ports.profiles.setAvatarPath(userId, null)) === "unavailable") {
    return { ok: false, error: "unavailable" };
  }
  return { ok: true, value: null };
}

/** Every picture in the user's folder, deleted, however new: the first step of account deletion (section 3). */
export async function removeAllPictures(
  userId: string,
  avatars: Pick<AvatarStore, "list" | "remove">,
): Promise<"removed" | "unavailable"> {
  const pictures = await avatars.list(userId);
  if (pictures === null) return "unavailable";
  return avatars.remove(pictures.map(({ path }) => path));
}
