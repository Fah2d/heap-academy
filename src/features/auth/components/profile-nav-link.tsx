"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "@/messages/navigation";
import { localizedPath } from "@/messages/routing";
import { Link } from "@/ui";

const PROFILE_PATH = "/profile";

/** Profile in the header, for a signed-in learner (docs/spec/03-experience.md section 3). */
export function ProfileNavLink() {
  const t = useTranslations("account");
  const locale = useLocale();
  return (
    <Link
      href={localizedPath(locale, PROFILE_PATH)}
      variant="nav"
      current={usePathname() === PROFILE_PATH}
    >
      {t("profile")}
    </Link>
  );
}
