"use client";

import { type ComponentProps, type ReactNode, useState } from "react";
import { FRAME_IDS, type FrameId, frameOffer, xpToSpend } from "@/domain/frames";
import { profileGallery as words } from "@/messages/gallery";
import { DeleteAccount, type DeleteAccountActions } from "./delete-account";
import { type FrameActions, FrameShop, type ShopCard } from "./frame-shop";
import type { PictureActions } from "./profile-picture";
import { ProfileView } from "./profile-view";

type Summary = ComponentProps<typeof ProfileView>["summary"];

/** How the sample deletion answers: never, so it stays pending; yes; or no. */
export type GalleryDeletion = "hangs" | "succeeds" | "fails";

/**
 * How the sample picture actions answer: never, so a save stays pending; yes;
 * not now (the database could not be reached); or too many this hour. The
 * last two save the first picture and then answer "not now", or never, to
 * every later change and removal, so the states of a learner who already has
 * a picture can be seen.
 */
export type GalleryPicture =
  "hangs" | "succeeds" | "fails" | "rate_limited" | "fails_after_save" | "hangs_after_save";

const FILLED: Summary = {
  displayName: words.sampleName,
  timeZone: "UTC",
  avatarPath: null,
  frame: null,
  xp: 30,
  lessons: 3,
  completedLessonIds: [],
  currentStreak: 2,
  longestStreak: 4,
};

const EMPTY: Summary = {
  ...FILLED,
  xp: 0,
  lessons: 0,
  currentStreak: 0,
  longestStreak: 0,
};

/** Sign in, and come back to the profile. */
const SIGN_IN = "/sign-in?returnTo=%2Fprofile";

const never = <Value,>() => new Promise<Value>(() => undefined);

/**
 * How the sample frame actions answer: never, so a change stays pending; yes,
 * and the shop changes as the real one would; or one of the refusals.
 */
export type GalleryFrames =
  "hangs" | "succeeds" | "fails" | "not_enough_xp" | "rate_limited" | "not_signed_in";

/** The plan's prices (docs/spec/15-leaderboard-and-frames-plan.md section 3.2). */
const PRICES: Record<FrameId, number> = {
  "ring-sky": 30,
  "ring-mint": 30,
  "ring-rose": 30,
  "ring-violet": 30,
  "double-silver": 60,
  "dash-lime": 60,
  "split-sky-rose": 120,
  "split-mint-violet": 120,
};

/**
 * The sample learner's frames: with progress, 150 XP earned, the sky ring
 * bought and worn and the mint ring bought, so every card state shows; new,
 * none and no XP, so every card is short.
 */
function startingFrames(empty: boolean): { owned: FrameId[]; worn: FrameId | null } {
  return empty ? { owned: [], worn: null } : { owned: ["ring-sky", "ring-mint"], worn: "ring-sky" };
}

function deletion(outcome: GalleryDeletion): DeleteAccountActions {
  return {
    deleteAccount: () => {
      if (outcome === "hangs") return never();
      return Promise.resolve(
        outcome === "succeeds"
          ? { ok: true as const }
          : { ok: false as const, error: "unavailable" },
      );
    },
    // The deleted state stays: here no session ends and no page follows.
    signOut: () => never(),
  };
}

const ok = { ok: true as const };
const unavailable = { ok: false as const, error: "unavailable" as const };

function picture(outcome: GalleryPicture): PictureActions {
  let saved = false;
  const answer = () => {
    switch (outcome) {
      case "hangs":
        return never<typeof ok>();
      case "succeeds":
        return Promise.resolve(ok);
      case "fails":
        return Promise.resolve(unavailable);
      case "rate_limited":
        return Promise.resolve({ ok: false as const, error: "rate_limited" as const });
      case "fails_after_save":
      case "hangs_after_save":
        if (!saved) {
          saved = true;
          return Promise.resolve(ok);
        }
        return outcome === "hangs_after_save" ? never<typeof ok>() : Promise.resolve(unavailable);
      default:
        return outcome satisfies never;
    }
  };
  return { updateAvatar: answer, removeAvatar: answer };
}

/**
 * The profile with sample numbers and answers that never reach a server
 * (`/dev/profile`): a learner with progress, a new learner, and a deletion
 * that stays pending, succeeds or fails, and picture changes that stay
 * pending, succeed, fail or are refused. The name, the picture and the
 * deletion dialog are the real components. The sample learner has no
 * picture: a picture is a person's own, and none is made up here.
 */
export function ProfileGallery({
  empty,
  listed = false,
  outcome,
  pictureOutcome,
  framesOutcome = "succeeds",
  framesFailed = false,
  signOut,
}: {
  empty: boolean;
  /** The sample learner is listed on the leaderboard (docs/spec/15-leaderboard-and-frames-plan.md section 2.6). */
  listed?: boolean;
  outcome: GalleryDeletion;
  pictureOutcome: GalleryPicture;
  /** How buying and wearing answer (docs/spec/15-leaderboard-and-frames-plan.md section 3.4). */
  framesOutcome?: GalleryFrames;
  /** The frames cannot be read. */
  framesFailed?: boolean;
  signOut: ReactNode;
}) {
  // Made once, so what they remember outlives the renders a saved picture's
  // refresh causes.
  const [pictureActions] = useState(() => picture(pictureOutcome));
  const [frames, setFrames] = useState(() => startingFrames(empty));
  const earned = empty ? 0 : 150;
  const toSpend = xpToSpend(
    earned,
    frames.owned.map((id) => ({ price: PRICES[id] })),
  );
  const cards: ShopCard[] = FRAME_IDS.map((id) => ({
    id,
    price: PRICES[id],
    offer: frameOffer(toSpend, { id, price: PRICES[id] }, new Set(frames.owned), frames.worn),
  }));
  const answer = (change: () => void) => {
    if (framesOutcome === "hangs") return never<{ ok: true; value: null }>();
    if (framesOutcome !== "succeeds") {
      return Promise.resolve({ ok: false as const, error: framesOutcome });
    }
    change();
    return Promise.resolve({ ok: true as const, value: null });
  };
  const frameActions: FrameActions = {
    buyFrame: ({ frame }) =>
      answer(() => {
        setFrames((now) => ({ owned: [...now.owned, frame], worn: frame }));
      }),
    wearFrame: ({ frame }) =>
      answer(() => {
        setFrames((now) => ({ ...now, worn: frame }));
      }),
  };
  const summary = { ...(empty ? EMPTY : FILLED), xp: earned, frame: frames.worn };
  return (
    <ProfileView
      summary={summary}
      courses={
        empty
          ? []
          : [
              {
                slug: "python-basics",
                title: words.sampleCourse,
                lang: "en",
                completed: 3,
                total: 5,
              },
            ]
      }
      coursePath={(slug) => `/courses/${slug}`}
      leaderboardPath={listed ? "/leaderboard" : undefined}
      toSpend={framesFailed ? null : toSpend}
      frames={
        <FrameShop
          name={summary.displayName}
          picture={undefined}
          cards={framesFailed ? null : cards}
          actions={frameActions}
          signInHref={SIGN_IN}
        />
      }
      updateProfile={() => Promise.resolve({ ok: true })}
      pictureActions={pictureActions}
      signOut={signOut}
      deleteAccount={<DeleteAccount {...deletion(outcome)} />}
    />
  );
}
