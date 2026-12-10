import { describe, expect, it } from "vitest";
import { parseDisplayName } from "./display-name";

describe("[FR-PRF-02] the display name", () => {
  it.each(["Sam", "سامي", "A", "x".repeat(40), "🐍".repeat(40)])("takes %j", (name) => {
    expect(parseDisplayName(name)).toEqual({ ok: true, value: name });
  });

  it("trims the ends", () => {
    expect(parseDisplayName("  Sam Lee  ")).toEqual({ ok: true, value: "Sam Lee" });
  });

  it.each([
    ["", "empty"],
    ["   ", "empty"],
    ["x".repeat(41), "too_long"],
    ["Sam\nLee", "not_allowed"],
    ["a\u061Cb", "not_allowed"],
    ["a\u200Eb", "not_allowed"],
    ["a\u2066b", "not_allowed"],
    ["a\u2069b", "not_allowed"],
    ["a\u2028b", "not_allowed"],
    ["a\u2029b", "not_allowed"],
    ["\u3164", "not_allowed"],
    ["\u115F", "not_allowed"],
    ["\u2800", "not_allowed"],
    ["\u{1D159}", "not_allowed"],
    ["\u{1D159}\u{1D159}", "not_allowed"],
    ["Sam\u0000", "not_allowed"],
    ["\u202Egnp.exe", "not_allowed"],
    ["\u200B\u200B", "not_allowed"],
  ])("[T-07] refuses %j as %s", (name, problem) => {
    expect(parseDisplayName(name)).toEqual({ ok: false, problem });
  });
});

describe("[FR-PRF-02] [T-07] a name cannot reorder the text around it (docs/spec/12-profile-picture-plan.md section 5)", () => {
  const hex = (codePoint: number) => codePoint.toString(16).toUpperCase().padStart(4, "0");
  const codePoints = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, index) => from + index);

  it.each(
    codePoints(0x202a, 0x202e)
      .concat(codePoints(0x2066, 0x2069))
      .map((cp) => [hex(cp), cp]),
  )("refuses the bidirectional control U+%s inside a name", (_label, codePoint) => {
    const name = `Sam${String.fromCodePoint(codePoint)}سامي`;
    expect(parseDisplayName(name)).toEqual({ ok: false, problem: "not_allowed" });
  });

  it.each([0x01, 0x07, 0x08, 0x09, 0x0d, 0x1b, 0x7f, 0x85, 0x9b].map((cp) => [hex(cp), cp]))(
    "refuses the control character U+%s inside a name",
    (_label, codePoint) => {
      expect(parseDisplayName(`Sam${String.fromCodePoint(codePoint)}Lee`)).toEqual({
        ok: false,
        problem: "not_allowed",
      });
    },
  );

  it.each(["نورة القحطاني", "Sam Lee", "Sam سامي", "عبدالله 2", "Zoë O'Neil"])(
    "takes the Arabic, Latin or mixed name %j",
    (name) => {
      expect(parseDisplayName(name)).toEqual({ ok: true, value: name });
    },
  );
});
