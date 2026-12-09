import type { Metadata } from "next";
import { SignOutForm } from "@/features/auth";
import {
  type GalleryDeletion,
  type GalleryFrames,
  type GalleryPicture,
  ProfileGallery,
} from "@/features/profile";
import { profileGallery } from "@/messages/gallery";

// Development only. The `.dev.tsx` extension is a page extension in
// development alone (next.config.ts), so the production build has no route here.
export const metadata: Metadata = {
  title: profileGallery.title,
  robots: { index: false },
};

const OUTCOMES: readonly GalleryDeletion[] = ["hangs", "succeeds", "fails"];
const PICTURE_OUTCOMES: readonly GalleryPicture[] = [
  "hangs",
  "succeeds",
  "fails",
  "rate_limited",
  "fails_after_save",
  "hangs_after_save",
];

const FRAME_OUTCOMES: readonly GalleryFrames[] = [
  "hangs",
  "succeeds",
  "fails",
  "not_enough_xp",
  "rate_limited",
  "not_signed_in",
];

export default async function ProfileStatesPage({
  searchParams,
}: {
  searchParams: Promise<{
    state?: string | string[];
    deletion?: string | string[];
    picture?: string | string[];
    leaderboard?: string | string[];
    frames?: string | string[];
  }>;
}) {
  const { state, deletion, picture, leaderboard, frames } = await searchParams;
  const outcome = OUTCOMES.find((value) => value === deletion) ?? "succeeds";
  const pictureOutcome = PICTURE_OUTCOMES.find((value) => value === picture) ?? "succeeds";
  const framesOutcome = FRAME_OUTCOMES.find((value) => value === frames) ?? "succeeds";
  return (
    <ProfileGallery
      empty={state === "empty"}
      listed={leaderboard === "listed"}
      outcome={outcome}
      pictureOutcome={pictureOutcome}
      framesOutcome={framesOutcome}
      framesFailed={frames === "unreadable"}
      signOut={<SignOutForm />}
    />
  );
}
