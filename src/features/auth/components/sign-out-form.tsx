import { useTranslations } from "next-intl";
import { signOut } from "../server/actions";
import { SignOutButton } from "./account-buttons";

/** "Sign out", in the header and in the profile's account section (FR-AUTH-05). */
export function SignOutForm() {
  const t = useTranslations("account");
  return (
    <form action={signOut}>
      <SignOutButton label={t("signOut")} pendingLabel={t("signingOut")} />
    </form>
  );
}
