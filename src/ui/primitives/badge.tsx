import { cx } from "../class-names";

/** A course or lesson's place in the publishing flow (04-content-system.md section 4.3). */
export type BadgeStatus = "published" | "draft" | "archived";

/**
 * - `level`: a course's level, such as "Beginner".
 * - `status`: the word for a status is always shown; its color only repeats it.
 */
export type BadgeProps =
  | { variant: "level"; children: string }
  | { variant: "status"; status: BadgeStatus; children: string };

const statusTone: Record<BadgeStatus, string> = {
  published: "text-success",
  draft: "text-warn",
  archived: "text-text-faint",
};

export function Badge(props: BadgeProps) {
  const tone =
    props.variant === "level"
      ? "border-success-border text-success"
      : cx("border-border-strong", statusTone[props.status]);
  return (
    <span
      className={cx(
        "inline-flex items-center gap-2 rounded-chip border px-2 py-1 text-2xs font-medium",
        tone,
      )}
    >
      {props.variant === "status" && (
        <span aria-hidden="true" className="size-2 shrink-0 rounded-pill bg-current" />
      )}
      {props.children}
    </span>
  );
}
