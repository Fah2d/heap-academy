"use client";

import { useTranslations } from "next-intl";
import { ErrorView } from "@/features/shell";
import { pageTitle } from "@/messages/shell";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations();
  return (
    <>
      <title>{pageTitle(t("shell.titleTemplate"), t("system.errorPage.title"))}</title>
      <ErrorView error={error} retry={retry} />
    </>
  );
}
