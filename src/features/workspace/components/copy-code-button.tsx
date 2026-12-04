"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/ui";

// The copy control of a code block (docs/spec/04-content-system.md section 5).
// The result is said in the button's own words and announced, so a reader
// who cannot see the button still learns whether the copy worked.

type CopyState = "idle" | "copied" | "failed";

/** How long "Copied" stays before the control reads "Copy code" again. */
export const COPIED_MS = 2_000;

export type WriteText = (text: string) => Promise<void>;

const clipboardWrite: WriteText = (text) => navigator.clipboard.writeText(text);

export function CopyCodeButton({
  code,
  language,
  writeText = clipboardWrite,
}: {
  code: string;
  /** The interface's language, which a lesson in another language does not change. */
  language?: { lang: string; dir: "ltr" | "rtl" };
  writeText?: WriteText;
}) {
  const t = useTranslations("lesson.content");
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), COPIED_MS);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    // The language on the row, and the direction on the words only, so the
    // row keeps the code block's direction and the button stays at its edge.
    <div lang={language?.lang} className="flex items-center gap-3">
      <span role="status" dir={language?.dir} className="text-sm text-text-muted">
        {state === "failed" ? t("copyFailed") : ""}
      </span>
      <Button
        variant="secondary"
        onPress={() => {
          // Started inside a promise, so a browser with no clipboard API,
          // which throws at once, ends in the failed state too.
          Promise.resolve()
            .then(() => writeText(code))
            .then(
              () => setState("copied"),
              () => setState("failed"),
            );
        }}
      >
        <span aria-live="polite" dir={language?.dir}>
          {state === "copied" ? t("copied") : t("copyCode")}
        </span>
      </Button>
    </div>
  );
}
