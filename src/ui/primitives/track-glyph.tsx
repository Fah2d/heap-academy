import type { CardTrack } from "./card";

// The track glyph's geometry, as in brand/track-glyph.svg (approved by the
// owner on 2026-12-04, docs/spec/10-redesign-plan.md section 0). It is drawn
// inline so card.css can move its parts on hover; track-glyph.test.tsx fails
// when it differs from the file.
const BRACKET_START = "M16 10 H10 V46 H16";
const BRACKET_END = "M40 10 H46 V46 H40";
const CURVE = "M14 36 C20 36 20 20 28 20 S36 36 42 36";
// The curve's drawn length in the units the draw animation counts in
// (`--glyph-curve-length` in tokens.css): the path is about 45 units long, so
// without it a dash offset of 140 draws the curve in a tenth of the 0.9 s.
const CURVE_LENGTH = 140;

const TRACK_STROKE: Record<CardTrack, string> = { python: "stroke-track-python" };
const TRACK_FILL: Record<CardTrack, string> = { python: "fill-track-python" };

/**
 * The course card's mark for its track: decoration beside the title, so it
 * is hidden from screen readers. On a card's hover the curve draws itself and
 * the brackets sway (card.css); under reduced motion nothing moves.
 */
export function TrackGlyph({ track }: { track: CardTrack }) {
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="track-glyph size-glyph shrink-0"
    >
      <path
        data-part="bracket-start"
        d={BRACKET_START}
        className="track-glyph-bracket-start stroke-code-ident"
      />
      <path
        data-part="bracket-end"
        d={BRACKET_END}
        className="track-glyph-bracket-end stroke-code-ident"
      />
      <path
        data-part="curve"
        d={CURVE}
        pathLength={CURVE_LENGTH}
        className={`track-glyph-curve ${TRACK_STROKE[track]}`}
      />
      <circle data-part="dot" cx="42" cy="36" r="1.6" className={TRACK_FILL[track]} />
    </svg>
  );
}
