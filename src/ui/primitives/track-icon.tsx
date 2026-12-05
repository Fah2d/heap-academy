import { useId } from "react";

/** The tracks a course can belong to; each has its color in tokens.css. */
export type CardTrack = "python" | "machine-learning" | "java";

// The marks of brand/ (docs/spec/11-arabic-and-catalog-plan.md section 5),
// drawn inline so the Python logo can turn on a card's hover (card.css) and
// the icons take their track's color token. track-icon.test.tsx fails when a
// drawing here differs from its file.

// The Python logo's two snakes, as in brand/python-logo.svg: each path, its
// placement, and its gradient. The file's grey shadow ellipse is left out
// (brand/README.md).
const SNAKE_BLUE =
  "M63.391 1.988c-4.222.02-8.252.379-11.8 1.007-10.45 1.846-12.346 5.71-12.346 12.837v9.411h24.693v3.137H29.977c-7.176 0-13.46 4.313-15.426 12.521-2.268 9.405-2.368 15.275 0 25.096 1.755 7.311 5.947 12.519 13.124 12.519h8.491V67.234c0-8.151 7.051-15.34 15.426-15.34h24.665c6.866 0 12.346-5.654 12.346-12.548V15.833c0-6.693-5.646-11.72-12.346-12.837-4.244-.706-8.645-1.027-12.866-1.008zM50.037 9.557c2.55 0 4.634 2.117 4.634 4.721 0 2.593-2.083 4.69-4.634 4.69-2.56 0-4.633-2.097-4.633-4.69-.001-2.604 2.073-4.721 4.633-4.721z";
const SNAKE_YELLOW =
  "M91.682 28.38v10.966c0 8.5-7.208 15.655-15.426 15.655H51.591c-6.756 0-12.346 5.783-12.346 12.549v23.515c0 6.691 5.818 10.628 12.346 12.547 7.816 2.297 15.312 2.713 24.665 0 6.216-1.801 12.346-5.423 12.346-12.547v-9.412H63.938v-3.138h37.012c7.176 0 9.852-5.005 12.348-12.519 2.578-7.735 2.467-15.174 0-25.096-1.774-7.145-5.161-12.521-12.348-12.521h-9.268zM77.809 87.927c2.561 0 4.634 2.097 4.634 4.692 0 2.602-2.074 4.719-4.634 4.719-2.55 0-4.633-2.117-4.633-4.719 0-2.595 2.083-4.692 4.633-4.692z";
const SNAKE_PLACEMENT = "translate(0 10.26)";
const GRADIENT_PLACEMENT = "matrix(.563 0 0 -.568 -29.215 707.817)";
const BLUE_LINE = { x1: "70.252", y1: "1237.476", x2: "170.659", y2: "1151.089" };
const YELLOW_LINE = { x1: "209.474", y1: "1098.811", x2: "173.62", y2: "1149.537" };

/**
 * The Python logo: decoration beside the course title, so it is hidden from
 * screen readers. On a card's hover or focus it turns half a turn (card.css);
 * under reduced motion it keeps still.
 */
function PythonLogo() {
  // Two logos on one page each need their own gradient names.
  const id = useId().replace(/[^\w-]/g, "");
  const blue = `python-logo-blue-${id}`;
  const yellow = `python-logo-yellow-${id}`;
  return (
    <svg
      viewBox="0 0 128 128"
      aria-hidden="true"
      focusable="false"
      data-track-icon="python"
      className="python-logo size-glyph shrink-0"
    >
      <defs>
        <linearGradient
          id={blue}
          gradientUnits="userSpaceOnUse"
          gradientTransform={GRADIENT_PLACEMENT}
          {...BLUE_LINE}
        >
          <stop offset="0" className="python-logo-blue-start" />
          <stop offset="1" className="python-logo-blue-end" />
        </linearGradient>
        <linearGradient
          id={yellow}
          gradientUnits="userSpaceOnUse"
          gradientTransform={GRADIENT_PLACEMENT}
          {...YELLOW_LINE}
        >
          <stop offset="0" className="python-logo-yellow-start" />
          <stop offset="1" className="python-logo-yellow-end" />
        </linearGradient>
      </defs>
      <g className="python-logo-turn">
        <path
          data-part="snake-blue"
          fill={`url(#${blue})`}
          d={SNAKE_BLUE}
          transform={SNAKE_PLACEMENT}
        />
        <path
          data-part="snake-yellow"
          fill={`url(#${yellow})`}
          d={SNAKE_YELLOW}
          transform={SNAKE_PLACEMENT}
        />
      </g>
    </svg>
  );
}

const ICON_STROKE: Record<Exclude<CardTrack, "python">, string> = {
  "machine-learning": "stroke-track-machine-learning",
  java: "stroke-track-java",
};

/** A monoline track icon on the 56-unit grid, as in its brand/ file. */
function LineIcon({ track }: { track: Exclude<CardTrack, "python"> }) {
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-track-icon={track}
      className={`size-glyph shrink-0 ${ICON_STROKE[track]}`}
    >
      {track === "machine-learning" ? (
        <>
          <circle data-part="node-in" cx="12" cy="28" r="4" />
          <circle data-part="node-top" cx="28" cy="14" r="4" />
          <circle data-part="node-bottom" cx="28" cy="42" r="4" />
          <circle data-part="node-out" cx="44" cy="28" r="4" />
          <path
            data-part="edges"
            d="M15.01 25.37 L24.99 16.63 M15.01 30.63 L24.99 39.37 M31.01 16.63 L40.99 25.37 M31.01 39.37 L40.99 30.63"
          />
        </>
      ) : (
        <>
          <path data-part="steam" d="M21 8 C19 11 23 13 21 16 M29 8 C27 11 31 13 29 16" />
          <path data-part="cup" d="M12 22 H38 V34 A10 10 0 0 1 28 44 H22 A10 10 0 0 1 12 34 Z" />
          <path data-part="handle" d="M38 26 H41 A5 5 0 0 1 41 36 H38" />
          <path data-part="saucer" d="M10 49 H40" />
        </>
      )}
    </svg>
  );
}

/** The mark of a course card's track, at 40 px. */
export function TrackIcon({ track }: { track: CardTrack }) {
  return track === "python" ? <PythonLogo /> : <LineIcon track={track} />;
}
