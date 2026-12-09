"use server";

import "server-only";
import { leaderboardChanged } from "@/content";
import { SIGN_IN_PER_MINUTE } from "@/infrastructure/actions/action-counter";
import { defineAction } from "@/infrastructure/actions/server-action";
import {
  MAX_REMOVE_AVATAR_BYTES,
  MAX_UPDATE_AVATAR_BYTES,
  randomAvatarName,
  removeAllPictures,
  removeAvatar as removeAvatarUseCase,
  removeAvatarInput,
  updateAvatar as updateAvatarUseCase,
  updateAvatarInput,
} from "./avatar";
import {
  deleteAccount as deleteAccountUseCase,
  deleteAccountInput,
  deletionPorts,
  MAX_DELETE_BYTES,
} from "./delete-account";
import {
  MAX_PROFILE_BYTES,
  updateProfile as updateProfileUseCase,
  updateProfileInput,
} from "./profile";

// `updateProfile` of docs/spec/02-architecture.md section 9.1: the time zone,
// the display name, or both. `updateAvatar` and `removeAvatar`
// (docs/spec/12-profile-picture-plan.md section 3). And `deleteAccount`.

export const updateProfile = defineAction({
  name: "update-profile",
  access: "signed-in",
  input: updateProfileInput,
  maxBytes: MAX_PROFILE_BYTES,
  run: (input, { caller, services }) =>
    updateProfileUseCase(caller.userId, input, services.profiles),
});

// Each is counted twice: per address and minute by the wrapper, like every
// action, and per user and hour (ten changes, both actions together) by the
// use case, through the database's own counter.
export const updateAvatar = defineAction({
  name: "update-avatar",
  access: "signed-in",
  input: updateAvatarInput,
  maxBytes: MAX_UPDATE_AVATAR_BYTES,
  run: (input, { caller, services }) =>
    updateAvatarUseCase(caller.userId, input, {
      profiles: services.profiles,
      avatars: services.avatars,
      newName: randomAvatarName,
      now: () => new Date(),
    }),
});

export const removeAvatar = defineAction({
  name: "remove-avatar",
  access: "signed-in",
  input: removeAvatarInput,
  maxBytes: MAX_REMOVE_AVATAR_BYTES,
  run: (_input, { caller, services }) =>
    removeAvatarUseCase(caller.userId, {
      profiles: services.profiles,
      avatars: services.avatars,
    }),
});

export const deleteAccount = defineAction({
  name: "delete-account",
  access: "signed-in",
  input: deleteAccountInput,
  maxBytes: MAX_DELETE_BYTES,
  // Lower than the default, as for sign-in (docs/spec/07-operations.md section 7).
  perMinute: SIGN_IN_PER_MINUTE,
  run: async (_input, { caller, services, requestId }) => {
    const ports = deletionPorts(
      async () => (await services.db.auth.getClaims()).data?.claims,
      (userId) => removeAllPictures(userId, services.avatars),
    );
    if (ports === null) return { ok: false as const, error: "unavailable" as const };
    const result = await deleteAccountUseCase(caller.userId, requestId, ports);
    // A deleted learner leaves the public leaderboard at once, not within the
    // minute the cached list may live (docs/spec/15-leaderboard-and-frames-plan.md
    // section 1.3; T-17).
    if (result.ok) leaderboardChanged();
    return result;
  },
});
