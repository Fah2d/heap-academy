"use client";

import type { ComponentProps, ReactNode } from "react";
import { profileGallery as words } from "@/messages/gallery";
import { DeleteAccount, type DeleteAccountActions } from "./delete-account";
import type { PictureActions } from "./profile-picture";
import { ProfileView } from "./profile-view";

type Summary = ComponentProps<typeof ProfileView>["summary"];

/** How the sample deletion answers: never, so it stays pending; yes; or no. */
export type GalleryDeletion = "hangs" | "succeeds" | "fails";

/**
 * How the sample picture actions answer: never, so a save stays pending; yes;
 * not now (the database could not be reached); or too many this hour.
 */
export type GalleryPicture = "hangs" | "succeeds" | "fails" | "rate_limited";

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

function picture(outcome: GalleryPicture): PictureActions {
  const answer = () => {
    if (outcome === "hangs") return never<{ ok: true }>();
    return Promise.resolve(
      outcome === "succeeds" ? { ok: true as const } : { ok: false as const, error: outcome },
    );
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
  outcome,
  pictureOutcome,
  signOut,
}: {
  empty: boolean;
  outcome: GalleryDeletion;
  pictureOutcome: GalleryPicture;
  signOut: ReactNode;
}) {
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
      updateProfile={() => Promise.resolve({ ok: true })}
      pictureActions={picture(pictureOutcome)}
      signOut={signOut}
      deleteAccount={<DeleteAccount {...deletion(outcome)} />}
    />
  );
}
