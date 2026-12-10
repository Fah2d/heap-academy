import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { publishedCourses } from "@/content";
import { isListed } from "@/domain/leaderboard";
import { SignOutForm, signOut } from "@/features/auth";
import { coursePath } from "@/features/catalog";
import { LEADERBOARD_PATH } from "@/features/leaderboard";
import { pageIdentity } from "@/infrastructure/auth/page-identity";
import { supabaseFrameStore } from "@/infrastructure/db/frame-store";
import { supabaseLeaderboardStore } from "@/infrastructure/db/leaderboard-store";
import { supabaseProfileStore } from "@/infrastructure/db/profile-store";
import { createSessionClient } from "@/infrastructure/db/session-client";
import { localizedPath } from "@/messages/routing";
import { avatarSource } from "@/domain/avatar";
import {
  buyFrame,
  deleteAccount,
  removeAvatar,
  updateAvatar,
  updateProfile,
  wearFrame,
} from "../server/actions";
import { shopModel } from "../server/frames";
import { accountDeletionAvailable } from "../server/delete-account";
import { profileSummary, progressByCourse } from "../server/profile";
import { DeleteAccount } from "./delete-account";
import { FrameShop } from "./frame-shop";
import { ProfileView } from "./profile-view";
import { TimeZoneReporter } from "./time-zone-reporter";

const PROFILE_PATH = "/profile";

/**
 * `/profile`: for a signed-in learner; a visitor is sent to sign in and back,
 * in the page's language.
 * A profile that cannot be read ends on the shared error page, with Try again.
 */
export async function ProfilePage() {
  const identity = await pageIdentity();
  if (identity === null) {
    const locale = await getLocale();
    const returnTo = encodeURIComponent(localizedPath(locale, PROFILE_PATH));
    redirect(localizedPath(locale, `/sign-in?returnTo=${returnTo}`));
  }
  const db = await createSessionClient("read-only");
  const [summary, standing, wardrobe] = await Promise.all([
    profileSummary(identity.userId, supabaseProfileStore(db)),
    // The leaderboard line is the only thing this decides: if the standing
    // cannot be read, the line is left out and the profile is still shown.
    supabaseLeaderboardStore(db).standing(),
    // Likewise the frames: if they cannot be read, the section says so and
    // XP to spend is left out (docs/spec/15-leaderboard-and-frames-plan.md section 3.4).
    supabaseFrameStore(db).wardrobe(),
  ]);
  if (summary === null) throw new Error("profile: could not be read");
  const locale = await getLocale();
  const courses = await publishedCourses(locale);
  if (!courses.ok) throw new Error("profile: courses could not be read");
  const shop = wardrobe === null ? null : shopModel(summary.xp, wardrobe, summary.frame);
  const returnTo = encodeURIComponent(localizedPath(locale, PROFILE_PATH));
  return (
    <>
      <TimeZoneReporter stored={summary.timeZone} updateProfile={updateProfile} />
      <ProfileView
        summary={summary}
        courses={progressByCourse(courses.value, summary.completedLessonIds)}
        coursePath={coursePath}
        leaderboardPath={standing !== null && isListed(standing) ? LEADERBOARD_PATH : undefined}
        toSpend={shop?.toSpend ?? null}
        frames={
          <FrameShop
            name={summary.displayName}
            picture={avatarSource(summary.avatarPath)}
            cards={shop?.frames ?? null}
            actions={{ buyFrame, wearFrame }}
            signInHref={localizedPath(locale, `/sign-in?returnTo=${returnTo}`)}
          />
        }
        updateProfile={updateProfile}
        pictureActions={{ updateAvatar, removeAvatar }}
        signOut={<SignOutForm />}
        deleteAccount={
          accountDeletionAvailable() && (
            <DeleteAccount deleteAccount={deleteAccount} signOut={signOut} />
          )
        }
      />
    </>
  );
}
