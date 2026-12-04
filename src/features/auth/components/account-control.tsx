import { getTranslations } from "next-intl/server";
import { SignedInProgressSync } from "@/features/progress";
import { viewer } from "../server/viewer";
import { SignInLink } from "./account-buttons";
import { ProfileNavLink } from "./profile-nav-link";
import { SignOutForm } from "./sign-out-form";

/**
 * The account control at the end of the header (docs/spec/03-experience.md
 * section 4): "Sign in" for a visitor, "Sign out" for a signed-in learner
 * from 640 px. A signed-in learner also gets "Profile". Being on every page, it also starts
 * the progress sync for a signed-in learner (FR-PRG-02).
 */
export async function AccountControl() {
  const [identity, t] = await Promise.all([viewer(), getTranslations("account")]);
  if (identity === null) return <SignInLink label={t("signIn")} />;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <SignedInProgressSync />
      <ProfileNavLink />
      {/* Below 640 px the header keeps one row: Sign out stays in the
          profile's account section, one tap away through "Profile". */}
      <div className="max-sm:hidden">
        <SignOutForm />
      </div>
    </div>
  );
}
