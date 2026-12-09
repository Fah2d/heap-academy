import { getTranslations } from "next-intl/server";
import { SignedInProgressSync } from "@/features/progress";
import { headerProfile } from "../server/header-profile";
import { viewer } from "../server/viewer";
import { SignInLink } from "./account-buttons";
import { ProfileNavLink } from "./profile-nav-link";
import { SignOutForm } from "./sign-out-form";

/**
 * The account control at the end of the header (docs/spec/03-experience.md
 * section 4): "Sign in" for a visitor, "Sign out" for a signed-in learner.
 * A signed-in learner also gets the Profile link, with their picture and
 * name. Being on every page, it also starts
 * the progress sync for a signed-in learner (FR-PRG-02).
 */
export async function AccountControl() {
  const [identity, t] = await Promise.all([viewer(), getTranslations("account")]);
  if (identity === null) return <SignInLink label={t("signIn")} />;
  const profile = await headerProfile(identity.userId);
  return (
    // 8 px between the picture and Sign out on a phone, so they share the
    // header's first row with the wordmark (WP-15.2 design review 2).
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-4">
      <SignedInProgressSync />
      <ProfileNavLink profile={profile} />
      <SignOutForm />
    </div>
  );
}
