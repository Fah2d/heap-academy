"use client";

import { useTranslations } from "next-intl";
import { Button, Dialog, DialogActions } from "@/ui";
import { Reset } from "@/ui/icons";

/**
 * Reset to the starter code, after a confirmation (FR-WSP-10). The workspace
 * then offers Undo, which brings back the code from before the reset. With
 * the starter code in place the button stays focusable but presses nothing,
 * so focus that returns to it from the dialog stays on the page.
 */
export function ResetCode({ disabled, onReset }: { disabled: boolean; onReset: () => void }) {
  const t = useTranslations("workspace");
  return (
    <Dialog
      title={t("resetTitle")}
      trigger={
        <Button variant="secondary" icon={<Reset size={16} />} isPending={disabled}>
          {t("reset")}
        </Button>
      }
    >
      {(close) => (
        <>
          <p className="text-base text-text">{t("resetBody")}</p>
          <DialogActions>
            <Button variant="secondary" surface="raised" onPress={close}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              surface="raised"
              onPress={() => {
                onReset();
                close();
              }}
            >
              {t("resetConfirm")}
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
