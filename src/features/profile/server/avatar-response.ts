import "server-only";
import type { Identity } from "@/domain/auth/identity";
import type { AvatarStore } from "@/infrastructure/db/avatar-store";
import type { ProfileStore } from "@/infrastructure/db/profile-store";

// `GET /api/avatar` (docs/spec/12-profile-picture-plan.md section 4): the
// signed-in caller's own picture, read from the private bucket with their own
// session. There is no way to ask for anyone else's: the address names nobody.
// Pages add `?v=<object name>`, so a new picture is a new address and shows at
// once; the query is not read here.

export type AvatarResponsePorts = {
  identify: () => Promise<Identity | null>;
  profiles: Pick<ProfileStore, "readIdentity">;
  avatars: Pick<AvatarStore, "download">;
};

const NOT_FOUND_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

/** 404 for a visitor, a learner with no picture, and a picture that cannot be read. */
export async function avatarResponse(ports: AvatarResponsePorts): Promise<Response> {
  const notFound = () => new Response(null, { status: 404, headers: NOT_FOUND_HEADERS });
  const caller = await ports.identify();
  if (caller === null) return notFound();
  const profile = await ports.profiles.readIdentity(caller.userId);
  if (profile?.avatarPath == null) return notFound();
  const bytes = await ports.avatars.download(profile.avatarPath);
  if (bytes === null) return notFound();
  return new Response(new Blob([bytes]), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      // Only this site's pages may draw it.
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
