import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Every token pair in use, measured from the token files themselves with the
// WCAG 2 formula, so a changed value that breaks contrast fails here
// (NFR-A11Y-07, DESIGN.md sections 4.3 and 4.4).

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

const declarations = new Map<string, string>();
for (const match of css.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
  const [, name, value] = match;
  // The first declaration wins: the media-query override of --text-code is not a color.
  if (name !== undefined && value !== undefined && !declarations.has(name)) {
    declarations.set(name, value.trim());
  }
}

function resolve(token: string): string {
  const value = declarations.get(token);
  if (value === undefined) throw new Error(`${token} is not declared`);
  const reference = /^var\((--[\w-]+)\)$/.exec(value);
  return reference?.[1] !== undefined ? resolve(reference[1]) : value;
}

function luminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (match?.[1] === undefined) throw new Error(`${hex} is not a six-digit hex color`);
  const channels = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(match[1]?.slice(offset, offset + 2) ?? "", 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(resolve(foreground)), luminance(resolve(background))].sort(
    (a, b) => b - a,
  );
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

const TEXT = 4.5;
const NON_TEXT = 3;

const surfaces = ["--bg", "--bg-deep", "--surface", "--surface-2", "--surface-3"];

// Every text color on every surface it can sit on (DESIGN.md section 4.3).
// --text-ghost is decorative only and is never text under 24 px, so it has no
// text pair.
const textPairs: Array<[string, string]> = [
  ...[
    "--text",
    "--text-2",
    "--text-muted",
    "--text-dim",
    "--text-faint",
    "--accent",
    "--success",
    "--danger",
    "--warn",
  ].flatMap((text) => surfaces.map((surface): [string, string] => [text, surface])),
  ["--accent-fg", "--accent"],
  ["--accent-fg", "--accent-hover"],
  ["--accent-fg", "--accent-press"],
  // Syntax colors on the editor and on a selection inside it (DESIGN.md section 4.4).
  ...[
    "--code-text",
    "--code-keyword",
    "--code-string",
    "--code-ident",
    "--code-number",
    "--code-function",
    "--code-builtin",
    "--code-comment",
    "--code-error",
  ].flatMap((syntax): Array<[string, string]> => [
    [syntax, "--bg-deep"],
    [syntax, "--surface"],
    [syntax, "--editor-selection"],
  ]),
];

const frameColours = [
  "--frame-sky",
  "--frame-mint",
  "--frame-rose",
  "--frame-violet",
  "--frame-lime",
  "--frame-silver",
];

const nonTextPairs: Array<[string, string]> = [
  // A text field's boundary (WCAG 1.4.11).
  ...surfaces.map((surface): [string, string] => ["--border-field", surface]),
  ...[...surfaces, "--editor-selection"].map((surface): [string, string] => ["--focus", surface]),
  // The progress bar's fill on its track.
  ["--accent", "--surface-3"],
  ["--editor-bracket-match", "--bg-deep"],
  ["--editor-bracket-match", "--editor-selection"],
  ["--danger", "--bg"],
  // Each track's mark on a card: the Python logo's blue, and the two
  // monoline icons.
  ["--track-python", "--surface"],
  ["--track-machine-learning", "--surface"],
  ["--track-java", "--surface"],
  // Each frame's ring, on the ground and the three surfaces a picture sits on
  // (docs/spec/15-leaderboard-and-frames-plan.md section 3.2).
  ...frameColours.flatMap((frame) =>
    ["--bg", "--surface", "--surface-2", "--surface-3"].map((surface): [string, string] => [
      frame,
      surface,
    ]),
  ),
];

function hex(token: string): [number, number, number] {
  const value = resolve(token);
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (match?.[1] === undefined) throw new Error(`${token} is not a six-digit hex color`);
  const digits = match[1];
  return [0, 2, 4].map((offset) => Number.parseInt(digits.slice(offset, offset + 2), 16)) as [
    number,
    number,
    number,
  ];
}

/** `color` at `alpha` over `background`, as the card's fade paints it at its strongest. */
function over(color: string, alpha: number, background: string): string {
  const top = hex(color);
  const bottom = hex(background);
  return `#${top
    .map((channel, index) =>
      Math.round(channel * alpha + (bottom[index] ?? 0) * (1 - alpha))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function ratio(foreground: string, backgroundHex: string): number {
  const [lighter, darker] = [luminance(resolve(foreground)), luminance(backgroundHex)].sort(
    (a, b) => b - a,
  );
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

const strength = (token: string) => Number(resolve(token));

describe("token contrast", () => {
  it.each(textPairs)("[NFR-A11Y-07] text %s on %s meets 4.5 to 1", (foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(nonTextPairs)(
    "[NFR-A11Y-07] boundary %s against %s meets 3 to 1",
    (foreground, background) => {
      expect(contrast(foreground, background)).toBeGreaterThanOrEqual(NON_TEXT);
    },
  );

  // A soon card (docs/spec/11-arabic-and-catalog-plan.md section 5.2): the
  // title in --text, the summary in --text-dim, the "Soon" badge in
  // --text-muted, over the track's fade at half strength where it is
  // strongest.
  it.each(
    ["--track-python", "--track-machine-learning", "--track-java"].flatMap((track) =>
      ["--text", "--text-dim", "--text-muted"].map((text): [string, string] => [text, track]),
    ),
  )("[NFR-A11Y-07] text %s on a soon card of %s meets 4.5 to 1", (text, track) => {
    const background = over(track, strength("--card-fade-strength-soon"), "--surface");
    expect(ratio(text, background)).toBeGreaterThanOrEqual(TEXT);
  });

  // A published card: the title in --text, the summary and the lesson count
  // in --text-dim, the level badge in --success and the Start link in
  // --accent, over the track's fade at full strength where it is strongest.
  it.each(
    ["--track-python", "--track-machine-learning", "--track-java"].flatMap((track) =>
      ["--text", "--text-dim", "--success", "--accent"].map((text): [string, string] => [
        text,
        track,
      ]),
    ),
  )("[NFR-A11Y-07] text %s on a published card of %s meets 4.5 to 1", (text, track) => {
    const background = over(track, strength("--card-fade-strength"), "--surface");
    expect(ratio(text, background)).toBeGreaterThanOrEqual(TEXT);
  });

  it("[NFR-A11Y-07] measures the values DESIGN.md records", () => {
    expect(contrast("--text", "--bg").toFixed(2)).toBe("15.69");
    expect(contrast("--text-faint", "--surface-3").toFixed(2)).toBe("4.64");
    expect(contrast("--accent-fg", "--accent-press").toFixed(2)).toBe("6.83");
    expect(contrast("--border-field", "--surface-3").toFixed(2)).toBe("3.06");
  });
});
