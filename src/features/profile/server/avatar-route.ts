import "server-only";
import { verifiedIdentity } from "@/infrastructure/auth/verified-identity";
import { supabaseAvatarStore } from "@/infrastructure/db/avatar-store";
import { supabaseProfileStore } from "@/infrastructure/db/profile-store";
import { createSessionClient } from "@/infrastructure/db/session-client";
import { avatarResponse } from "./avatar-response";

/** `GET /api/avatar` over the caller's own session. */
export async function handleAvatarRequest(): Promise<Response> {
  const db = await createSessionClient("read-write");
  return avatarResponse({
    identify: () => verifiedIdentity(db),
    profiles: supabaseProfileStore(db),
    avatars: supabaseAvatarStore(db),
  });
}
