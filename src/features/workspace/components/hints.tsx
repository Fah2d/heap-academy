"use client";

import { useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, type Locale, textLanguage } from "@/ui";
import { TextWithCode } from "./text-with-code";

/**
 * The lesson's hints, one at a time and only on request (FR-WSP-22). A
 * lesson without hints shows no hint control. Each new hint takes the focus,
 * so a screen reader reads it at once.
 *
 * The workspace keeps the count, because crossing 768 px builds this part
 * again (WP-9.1 design review, M2). Only a hint just asked for takes the
 * focus; a rebuilt list leaves the focus where it was.
 */
export function Hints({
  hints,
  languages,
  shown,
  onShow,
}: {
  hints: readonly string[];
  /** Each hint's language by place; absent, the page's. */
  languages?: readonly Locale[] | undefined;
  shown: number;
  onShow: () => void;
}) {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const latest = useRef<HTMLHeadingElement>(null);
  const asked = useRef(false);

  useEffect(() => {
    if (!asked.current) return;
    asked.current = false;
    latest.current?.focus();
  }, [shown]);

  if (hints.length === 0) return null;
  return (
    <section aria-labelledby="workspace-hints" className="flex flex-col gap-3">
      <h2 id="workspace-hints" className="text-lg font-semibold text-text">
        {t("hints")}
      </h2>
      {hints.slice(0, shown).map((hint, index) => (
        <div key={index} className="flex flex-col gap-1">
          <h3
            ref={index === shown - 1 ? latest : undefined}
            tabIndex={-1}
            className="text-base font-medium text-text-muted outline-none focus-visible:outline-2"
          >
            {t("hintHeading", { index: index + 1, total: hints.length })}
          </h3>
          {/* A hint in an Arabic lesson may be the English one where no Arabic
              was written; it is then marked English and runs left to right. */}
          <p
            {...textLanguage(languages?.[index] ?? locale, locale)}
            className="max-w-prose text-prose text-text"
          >
            <TextWithCode text={hint} />
          </p>
        </div>
      ))}
      {shown < hints.length && (
        <div>
          <Button
            variant="secondary"
            onPress={() => {
              asked.current = true;
              onShow();
            }}
          >
            {shown === 0 ? t("showHint") : t("showNextHint")}
          </Button>
        </div>
      )}
    </section>
  );
}
