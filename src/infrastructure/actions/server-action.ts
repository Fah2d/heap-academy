import "server-only";
import { headers } from "next/headers";
import { createActionFactory } from "@/infrastructure/actions/define-action";
import { requestCounter } from "@/infrastructure/actions/request-counter";
import {
  type SignInProvider,
  supabaseSignInProvider,
} from "@/infrastructure/auth/sign-in-provider";
import { type SecondStepProvider, supabaseSecondStep } from "@/infrastructure/auth/second-step";
import { verifiedIdentity } from "@/infrastructure/auth/verified-identity";
import { type AvatarStore, supabaseAvatarStore } from "@/infrastructure/db/avatar-store";
import {
  type CompletionStore,
  supabaseCompletionStore,
} from "@/infrastructure/db/completion-store";
import {
  type LeaderboardStore,
  supabaseLeaderboardStore,
} from "@/infrastructure/db/leaderboard-store";
import { type FrameStore, supabaseFrameStore } from "@/infrastructure/db/frame-store";
import { type ProfileStore, supabaseProfileStore } from "@/infrastructure/db/profile-store";
import { createSessionClient, type SessionClient } from "@/infrastructure/db/session-client";
import {
  createRequestId,
  parseRequestId,
  REQUEST_ID_HEADER,
} from "@/infrastructure/http/request-id";
import { log } from "@/infrastructure/logging/logger";

// The real context of every server action (docs/spec/02-architecture.md
// section 9.1): this request's ID from proxy.ts, the per-action counter for
// this request's network address (T-14), a session client for the caller's
// own cookies, identity from verified claims, and the database's answer to
// whether this session is an admin.

export type ActionServices = {
  /** The caller's own session: row level security decides every read and write. */
  db: SessionClient;
  /** The learner's completions (FR-PRG-02). */
  completions: CompletionStore;
  /** The learner's own profile (FR-PRF-02). */
  profiles: ProfileStore;
  /** The learner's own pictures in the `avatars` bucket (FR-PRF-02). */
  avatars: AvatarStore;
  /** The learner's own standing on the leaderboard, and joining it (ADR-0036). */
  leaderboard: LeaderboardStore;
  /** The frames on sale, and buying and wearing them (ADR-0039). */
  frames: FrameStore;
  signIn: SignInProvider;
  /** The admin's second sign-in step (FR-ADM-02). */
  secondStep: SecondStepProvider;
};

export const defineAction = createActionFactory<ActionServices>({
  async context() {
    const requestHeaders = await headers();
    const requestId = parseRequestId(requestHeaders.get(REQUEST_ID_HEADER)) ?? createRequestId();
    const db = await createSessionClient("read-write");
    return {
      requestId,
      // Through a client with no session: the signature is the counter's
      // authority, so a stale session cookie cannot stop the count.
      count: requestCounter(requestHeaders),
      identify: () => verifiedIdentity(db),
      async isAdmin() {
        // A failed check is a refusal. The database refuses an admin's
        // reads and writes again on its own (ADR-0025).
        const { data, error } = await db.rpc("is_admin");
        return error === null && data === true;
      },
      services: {
        db,
        completions: supabaseCompletionStore(db),
        profiles: supabaseProfileStore(db),
        avatars: supabaseAvatarStore(db),
        leaderboard: supabaseLeaderboardStore(db),
        frames: supabaseFrameStore(db),
        signIn: supabaseSignInProvider(db.auth),
        secondStep: supabaseSecondStep(db.auth.mfa),
      },
    };
  },
  log,
  now: () => performance.now(),
});
