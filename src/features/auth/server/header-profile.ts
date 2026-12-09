import "server-only";
import { cache } from "react";
import { avatarSource } from "@/domain/avatar";
import { supabaseProfileStore } from "@/infrastructure/db/profile-store";
import { createSessionClient } from "@/infrastructure/db/session-client";
import type { HeaderProfile } from "../components/profile-nav-link";

/**
 * The signed-in learner's name, picture and frame for the header's Profile link
 * (docs/spec/12-profile-picture-plan.md section 4), read with their own
 * session, once per request. Null when the profile cannot be read: the link
 * then says "Profile", as before.
 */
export const headerProfile = cache(async (userId: string): Promise<HeaderProfile | null> => {
  const store = supabaseProfileStore(await createSessionClient("read-only"));
  const identity = await store.readIdentity(userId);
  if (identity === null) return null;
  return {
    name: identity.displayName,
    picture: avatarSource(identity.avatarPath),
    frame: identity.frame,
  };
});
