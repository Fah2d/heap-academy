"use client";

import { type ComponentProps, type ReactNode, useState } from "react";
import { profileGallery as words } from "@/messages/gallery";
import { DeleteAccount, type DeleteAccountActions } from "./delete-account";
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

const never = <Value,>() => new Promise<Value>(() => undefined);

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
  signOut,
}: {
  empty: boolean;
  /** The sample learner is listed on the leaderboard (docs/spec/15-leaderboard-and-frames-plan.md section 2.6). */
  listed?: boolean;
  outcome: GalleryDeletion;
  pictureOutcome: GalleryPicture;
  signOut: ReactNode;
}) {
  // Made once, so what they remember outlives the renders a saved picture's
  // refresh causes.
  const [pictureActions] = useState(() => picture(pictureOutcome));
  return (
    <ProfileView
      summary={empty ? EMPTY : FILLED}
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
      updateProfile={() => Promise.resolve({ ok: true })}
      pictureActions={pictureActions}
      signOut={signOut}
      deleteAccount={<DeleteAccount {...deletion(outcome)} />}
    />
  );
}
