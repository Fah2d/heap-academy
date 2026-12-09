import { cx } from "../class-names";

/** A course or lesson's place in the publishing flow (04-content-system.md section 4.3). */
export type BadgeStatus = "published" | "draft" | "archived";

/**
 * - `level`: a course's level, such as "Beginner".
 * - `status`: the word for a status is always shown; its color only repeats it.
 * - `soon`: a course that is coming (docs/spec/11-arabic-and-catalog-plan.md
 *   section 5.2), in the muted text color, so it does not read as a level.
 * - `tag`: a word that marks one item among like items, such as "You" on the
 *   viewer's own leaderboard row (docs/spec/15-leaderboard-and-frames-plan.md
 *   section 2.3). Muted as `soon`, so it carries no state.
 */
export type BadgeProps =
  | { variant: "level"; children: string }
  | { variant: "soon"; children: string }
  | { variant: "tag"; children: string }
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
      : props.variant === "soon" || props.variant === "tag"
        ? "border-border-hover text-text-muted"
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
