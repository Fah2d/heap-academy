"use client";

import { useTranslations } from "next-intl";
import { Button, ConfirmDialog, Tooltip } from "@/ui";
import { Reset } from "@/ui/icons";

/**
 * Reset to the starter code, after a confirmation (FR-WSP-10). The workspace
 * then offers Undo, which brings back the code from before the reset. With
 * the starter code in place the button stays focusable but presses nothing,
 * so focus that returns to it from the dialog stays on the page. It is an
 * icon with its name in a tooltip (docs/spec/13-lesson-declutter-plan.md
 * section 2.2).
 */
export function ResetCode({ disabled, onReset }: { disabled: boolean; onReset: () => void }) {
  const t = useTranslations("workspace");
  return (
    <ConfirmDialog
      title={t("resetTitle")}
      body={t("resetBody")}
      confirmLabel={t("resetConfirm")}
      cancelLabel={t("cancel")}
      destructive
      onConfirm={onReset}
      trigger={
        <Tooltip content={t("reset")} placement="start">
          <Button
            variant="ghost"
            icon={<Reset size={16} />}
            label={t("reset")}
            isPending={disabled}
          />
        </Tooltip>
      }
    />
  );
}
