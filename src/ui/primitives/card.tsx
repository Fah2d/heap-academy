import type { ReactNode } from "react";
import { cx } from "../class-names";
import { type CardTrack, TrackIcon } from "./track-icon";

export type { CardTrack } from "./track-icon";

export type CardProps = {
  /** Draws the track's edge fade (card.css) and its mark at the inline end. */
  track?: CardTrack;
  /**
   * The card holds a link or control that covers it, such as a course card:
   * its border lightens under the pointer and the Python logo turns. A card
   * that does nothing keeps still, so it does not look clickable (antislop
   * R-26).
   */
  interactive?: boolean;
  /**
   * A course that is coming (docs/spec/11-arabic-and-catalog-plan.md section
   * 5.2): the track's fade at half strength.
   */
  soon?: boolean;
  as?: "div" | "article" | "li";
  children: ReactNode;
};

export function Card({
  track,
  interactive = false,
  soon = false,
  as: Element = "div",
  children,
}: CardProps) {
  return (
    <Element
      data-track={track}
      data-interactive={interactive ? "" : undefined}
      data-soon={soon ? "" : undefined}
      className={cx(
        "rounded-panel border border-border-strong p-5",
        track === undefined ? "bg-surface" : "card-track flex items-start gap-4",
        interactive && "relative transition-colors hover:border-border-hover",
      )}
    >
      {track === undefined ? (
        children
      ) : (
        <>
          <div className="flex min-w-0 flex-1 flex-col self-stretch">{children}</div>
          <TrackIcon track={track} />
        </>
      )}
    </Element>
  );
}
