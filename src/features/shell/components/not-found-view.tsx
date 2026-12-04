import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/messages/routing";
import { Link } from "@/ui";
import { SystemPage } from "./system-page";

/** FR-SYS-01: says nothing is at this address and offers the home page. */
export function NotFoundView() {
  const t = useTranslations("system.notFound");
  const locale = useLocale();
  return (
    <SystemPage heading={t("heading")} body={t("body")}>
      <Link href={localizedPath(locale, "/")} variant="standalone">
        {t("homeLink")}
      </Link>
    </SystemPage>
  );
}
