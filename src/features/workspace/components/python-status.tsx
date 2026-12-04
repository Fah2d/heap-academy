"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatNumber } from "@/messages/locale";
import type { RuntimeState } from "@/runtime/workspace-chart";
import { Button, ProgressBar } from "@/ui";
import { cx } from "@/ui/class-names";

/**
 * Python's state beside the actions, shown only while it is not ready
 * (docs/spec/03-experience.md section 6.7; FR-WSP-17): starting with real
 * progress, restarting, or failed with Retry. The lesson and the editor stay
 * usable in every state. A status region, always in the page, says each
 * change once; the bar's progress is not announced byte by byte.
 */
export function PythonStatus({
  runtime,
  progress,
  onRetry,
  reserveRow = true,
}: {
  runtime: RuntimeState;
  progress: { loadedBytes: number; totalBytes: number } | undefined;
  onRetry: () => void;
  /**
   * Keep a row of its own from 768 to 1023 px, as the workspace's narrow work
   * pane needs. The home editor is wide enough there to share the buttons' row.
   */
  reserveRow?: boolean;
}) {
  const t = useTranslations("workspace");
  const locale = useLocale();
  // Bytes in megabytes, with one digit after the point: "2.7 of 5.5 MB".
  const megabytes = (bytes: number) =>
    formatNumber(locale, bytes / 1_000_000, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  const starting = runtime.name === "idle" || runtime.name === "loading";
  const said = starting
    ? t("starting")
    : runtime.name === "restarting"
      ? t("restarting")
      : runtime.name === "failed"
        ? t("failed")
        : "";
  return (
    // From 768 to 1023 px the status cannot share the workspace buttons' row,
    // so it has a row of its own, kept at the height of a control while it is empty, so
    // the panels below do not move when Python is ready (WP-9.1 design
    // review, m6). Below 768 px the progress bar takes a row of its own, the
    // bar's full width, so its words stay on one line (design review, M1).
    <div
      data-python={runtime.name}
      className={cx(
        "flex min-w-0 items-center gap-3",
        // The progress words stay on one line beside their bar; the failed
        // sentence may wrap, so the workspace never grows past the page.
        starting && "md:whitespace-nowrap",
        reserveRow && "md:max-lg:min-h-target md:max-lg:basis-full",
        starting && progress !== undefined && "max-md:basis-full",
      )}
    >
      <span role="status" className="sr-only">
        {said}
      </span>
      {starting &&
        (progress === undefined ? (
          <span aria-hidden="true" className="text-base text-text-muted">
            {t("starting")}
          </span>
        ) : (
          <div className="w-full md:w-(--python-progress-width)">
            <ProgressBar
              label={t("starting")}
              value={progress.loadedBytes}
              maxValue={Math.max(progress.totalBytes, 1)}
              valueLabel={t("progress", {
                loaded: megabytes(progress.loadedBytes),
                total: megabytes(progress.totalBytes),
              })}
            />
          </div>
        ))}
      {runtime.name === "restarting" && (
        <span aria-hidden="true" className="text-base text-text-muted">
          {t("restarting")}
        </span>
      )}
      {runtime.name === "failed" && (
        <>
          <span aria-hidden="true" className="min-w-0 text-base text-text">
            {t("failed")}
          </span>
          {/* Retry keeps its words on one line; the sentence wraps instead. */}
          <span className="shrink-0 whitespace-nowrap">
            <Button variant="secondary" onPress={onRetry}>
              {t("retry")}
            </Button>
          </span>
        </>
      )}
    </div>
  );
}
