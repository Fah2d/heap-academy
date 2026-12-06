import "server-only";
import { z } from "zod";
import { signedInRecently } from "@/domain/auth/recent-sign-in";
import type { UseCaseResult } from "@/infrastructure/actions/define-action";
import { deleteAuthUser } from "@/infrastructure/db/privileged";
import { sendDeletionNotice } from "@/infrastructure/email/deletion-notice";
import { deletionEnvironment } from "@/infrastructure/env/schema";
import type { RequestId } from "@/infrastructure/http/request-id";
import { log, type Logger } from "@/infrastructure/logging/logger";
import { actionLogRoute } from "@/infrastructure/logging/route";
import { DELETE_CONFIRMATION } from "../confirmation";

// `deleteAccount` of docs/spec/02-architecture.md section 9.1 (FR-PRF-03,
// J-10): the one use of the privileged client. The user ID is the caller's
// own, from verified claims; the input names nobody.

export const deleteAccountInput = z.strictObject({
  confirmation: z.literal(DELETE_CONFIRMATION),
});
export const MAX_DELETE_BYTES = 64;

export type DeleteAccountFailure = "sign_in_again" | "unavailable";

export type DeletionPorts = {
  /** The verified claims of the caller's session, or undefined when they cannot be read. */
  claims: () => Promise<unknown>;
  /** Deletes every picture in the user's folder, with the caller's own session. */
  removePictures: (userId: string) => Promise<"removed" | "unavailable">;
  deleteUser: (userId: string) => Promise<"deleted" | "unavailable">;
  notify: (userId: string) => Promise<"sent" | "failed">;
  log: Logger;
  now: () => number;
};

export async function deleteAccount(
  userId: string,
  requestId: RequestId,
  ports: DeletionPorts,
): Promise<UseCaseResult<null, DeleteAccountFailure>> {
  const claims = await ports.claims();
  if (claims === undefined) return { ok: false, error: "unavailable" };
  if (!signedInRecently(claims, ports.now())) {
    return { ok: false, error: "sign_in_again" };
  }
  const record = (outcome: string) => {
    ports.log({
      level: "error",
      requestId,
      route: actionLogRoute("delete-account"),
      outcome,
      durationMs: 0,
    });
  };
  // The pictures go first, while the session that may delete them still
  // exists; the auth user's deletion cascades to every table but not to
  // Storage (docs/spec/12-profile-picture-plan.md section 3, T-17). If they
  // cannot be deleted, nothing is, and the learner can try again.
  if ((await ports.removePictures(userId)) === "unavailable") {
    record("error:deletion-pictures");
    return { ok: false, error: "unavailable" };
  }
  if ((await ports.deleteUser(userId)) === "unavailable") {
    // The service may have deleted the account and lost the answer, so this
    // line is checked by hand before any restore.
    record("error:deletion-unclear");
    return { ok: false, error: "unavailable" };
  }
  // A picture uploaded by another tab between the first sweep and the
  // deletion would be left in a folder nobody can reach, so the folder is
  // swept once more; the session's token still names the folder. An upload
  // already past the database's check holds the profile row, so the deletion
  // waited for it and this sweep sees its file; any later upload is refused,
  // since no profile is left.
  if ((await ports.removePictures(userId)) === "unavailable") {
    record("error:deletion-pictures-after");
  }
  // The deletion never waits on the email succeeding (ADR-0030). A failure is
  // logged by request ID alone, and a restore is then checked by hand.
  if ((await ports.notify(userId)) === "failed") {
    record("error:deletion-notice");
  }
  return { ok: true, value: null };
}

/** Whether this deployment can delete accounts; the profile offers it only then. */
export function accountDeletionAvailable(): boolean {
  return deletionEnvironment(process.env) !== null;
}

/** The real ports, over the caller's session claims and the privileged client. */
export function deletionPorts(
  claims: DeletionPorts["claims"],
  removePictures: DeletionPorts["removePictures"],
): DeletionPorts | null {
  const environment = deletionEnvironment(process.env);
  if (environment === null) return null;
  return {
    claims,
    removePictures,
    deleteUser: (userId) => deleteAuthUser(environment.supabaseUrl, environment.secretKey, userId),
    notify: (userId) => sendDeletionNotice(environment, userId),
    log,
    now: Date.now,
  };
}
