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

const nonTextPairs: Array<[string, string]> = [
  // A text field's boundary (WCAG 1.4.11).
  ...surfaces.map((surface): [string, string] => ["--border-field", surface]),
  ...[...surfaces, "--editor-selection"].map((surface): [string, string] => ["--focus", surface]),
  // The progress bar's fill on its track.
  ["--accent", "--surface-3"],
  ["--editor-bracket-match", "--bg-deep"],
  ["--editor-bracket-match", "--editor-selection"],
  ["--danger", "--bg"],
  // The track glyph's dot on a card.
  ["--track-python", "--surface"],
];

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

  it("[NFR-A11Y-07] measures the values DESIGN.md records", () => {
    expect(contrast("--text", "--bg").toFixed(2)).toBe("15.69");
    expect(contrast("--text-faint", "--surface-3").toFixed(2)).toBe("4.64");
    expect(contrast("--accent-fg", "--accent-press").toFixed(2)).toBe("6.83");
    expect(contrast("--border-field", "--surface-3").toFixed(2)).toBe("3.06");
  });
});
