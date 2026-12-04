import type { ReactNode } from "react";
import { cx } from "../class-names";
import { TrackGlyph } from "./track-glyph";

/** The tracks a course can belong to; each has its tint in tokens.css. */
export type CardTrack = "python";

export type CardProps = {
  /** Draws the track's edge fade (card.css) and its glyph at the inline end. */
  track?: CardTrack;
  /**
   * The card holds a link or control that covers it, such as a course card:
   * its border lightens under the pointer. A card that does nothing keeps
   * still, so it does not look clickable (antislop R-26).
   */
  interactive?: boolean;
  as?: "div" | "article" | "li";
  children: ReactNode;
};

export function Card({ track, interactive = false, as: Element = "div", children }: CardProps) {
  return (
    <Element
      data-track={track}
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
          <TrackGlyph track={track} />
        </>
      )}
    </Element>
  );
}
