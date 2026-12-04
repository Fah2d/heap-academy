import type { ReactNode } from "react";
import { cx } from "../class-names";
import { LiveRegion } from "./live-region";

export type NoticeKind = "information" | "warning" | "error" | "success";

export type NoticeProps = {
  kind: NoticeKind;
  /** The word for the kind, read before the sentence: "Warning", "Error". */
  kindLabel: string;
  children: ReactNode;
  /**
   * `polite` or `assertive` when the notice appears after the page loaded and
   * must be announced. Leave unset for a notice present on load: an announced
   * notice is drawn only after scripts run, one frame after its region.
   */
  announce?: "polite" | "assertive";
};

// A muted box with no icon (docs/spec/10-redesign-plan.md section 1.4). The
// kind is its word, so it never rests on color; the word takes the kind's
// color where one exists. Warning has no hue of its own: amber is the accent.
const tones: Record<NoticeKind, string> = {
  information: "text-text",
  warning: "text-text",
  error: "text-danger",
  success: "text-success",
};

export function Notice({ kind, kindLabel, children, announce }: NoticeProps) {
  const box = (
    <div className="rounded-panel border border-border-strong bg-surface p-4 text-sm text-text-muted">
      <p>
        <span className={cx("font-semibold", tones[kind])}>{kindLabel}: </span>
        {children}
      </p>
    </div>
  );
  if (announce === undefined) return box;
  return <LiveRegion role={announce === "assertive" ? "alert" : "status"}>{box}</LiveRegion>;
}
