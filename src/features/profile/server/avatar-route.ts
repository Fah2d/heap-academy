import "server-only";
import { verifiedIdentity } from "@/infrastructure/auth/verified-identity";
import { supabaseAvatarStore } from "@/infrastructure/db/avatar-store";
import { supabaseProfileStore } from "@/infrastructure/db/profile-store";
import { createSessionClient } from "@/infrastructure/db/session-client";
import { avatarResponse } from "./avatar-response";

/**
 * `GET /api/avatar` over the caller's own session. Read-only: proxy.ts has
 * already refreshed the session, and its calls then give up after
 * AUTH_TIMEOUT_MS, so a slow auth or Storage service cannot hold the header's
 * picture open (07-operations.md section 10).
 */
export async function handleAvatarRequest(): Promise<Response> {
  const db = await createSessionClient("read-only");
  return avatarResponse({
    identify: () => verifiedIdentity(db),
    profiles: supabaseProfileStore(db),
    avatars: supabaseAvatarStore(db),
  });
}
