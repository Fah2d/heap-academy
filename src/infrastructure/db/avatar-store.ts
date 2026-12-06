import "server-only";
import type { CountResult } from "@/infrastructure/actions/action-counter";
import type { SessionClient } from "./session-client";

// The caller's profile pictures in the private `avatars` bucket
// (docs/spec/12-profile-picture-plan.md sections 2 and 3; FR-PRF-02). Every
// call runs with the caller's own session, so the bucket's policies decide:
// a user reaches only the folder named for their own ID.

export const AVATAR_BUCKET = "avatars";

export type AvatarStore = {
  /** Counts one picture change for the caller against ten an hour (T-14). */
  countChange: () => Promise<CountResult>;
  /** Stores a new object; an existing name is never overwritten. */
  upload: (path: string, bytes: Uint8Array) => Promise<"uploaded" | "unavailable">;
  /** The object's bytes, or null when it is missing or cannot be read. */
  download: (path: string) => Promise<Uint8Array<ArrayBuffer> | null>;
  /** Every object in the user's folder, with when it was stored, or null when they cannot be listed. */
  list: (userId: string) => Promise<StoredPicture[] | null>;
  /** Deletes the objects; deleting none is a success. */
  remove: (paths: readonly string[]) => Promise<"removed" | "unavailable">;
};

/** An object in the folder: its full path, and when it was stored (null if Storage does not say). */
export type StoredPicture = { path: string; createdAt: Date | null };

type Db = Pick<SessionClient, "rpc" | "storage">;

/** More than a folder can hold: the insert policy allows three objects. */
const LIST_LIMIT = 100;

export function supabaseAvatarStore(db: Db): AvatarStore {
  const bucket = () => db.storage.from(AVATAR_BUCKET);
  return {
    async countChange() {
      const { data, error } = await db.rpc("count_avatar_change");
      if (error !== null || typeof data !== "boolean") return "unavailable";
      return data ? "allowed" : "refused";
    },

    async upload(path, bytes) {
      const { error } = await bucket().upload(path, bytes, {
        contentType: "image/webp",
        upsert: false,
      });
      return error === null ? "uploaded" : "unavailable";
    },

    async download(path) {
      const { data, error } = await bucket().download(path);
      if (error !== null) return null;
      return new Uint8Array(await data.arrayBuffer());
    },

    async list(userId) {
      const { data, error } = await bucket().list(userId, { limit: LIST_LIMIT });
      if (error !== null) return null;
      // Only objects: a folder entry has no ID.
      return data.flatMap((entry) => {
        if (!entry.id) return [];
        const createdAt = entry.created_at ? new Date(entry.created_at) : null;
        return [
          {
            path: `${userId}/${entry.name}`,
            createdAt: createdAt !== null && !Number.isNaN(createdAt.getTime()) ? createdAt : null,
          },
        ];
      });
    },

    async remove(paths) {
      if (paths.length === 0) return "removed";
      const { error } = await bucket().remove([...paths]);
      return error === null ? "removed" : "unavailable";
    },
  };
}
