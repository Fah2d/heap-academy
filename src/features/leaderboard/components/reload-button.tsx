"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "@/ui";

/**
 * Try again, for a leaderboard that could not be read: the page is read again
 * where it is, as the shared error page's button does (WP-15.2 design
 * review 1).
 */
export function ReloadButton() {
  const t = useTranslations("system.errorPage");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <Button
        variant="secondary"
        isPending={pending}
        onPress={() => {
          startTransition(() => {
            router.refresh();
          });
        }}
      >
        {t("retry")}
      </Button>
    </div>
  );
}
