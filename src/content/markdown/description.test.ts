import { describe, expect, it } from "vitest";
import { DESCRIPTION_LIMIT, instructionsDescription } from "./description";

// A lesson page's description (docs/spec/14-launch-gaps-plan.md section 1.5):
// the first paragraph of its instructions as plain text, cut at a word
// boundary to 155 characters at most, or nothing when the instructions start
// with no paragraph, so the page falls back to its message.

describe("[FR-SEO-01] a lesson's description from its instructions", () => {
  it("is a plain first paragraph as it is", () => {
    expect(instructionsDescription("Print one line of text.\n\nThen another.")).toBe(
      "Print one line of text.",
    );
  });

  it("keeps inline code as its text and drops the Markdown of bold, emphasis and links", () => {
    expect(
      instructionsDescription(
        "`print()` shows a line of **text**, in *quotes*. See [the docs](https://docs.python.org).",
      ),
    ).toBe("print() shows a line of text, in quotes. See the docs.");
  });

  it("joins a paragraph's lines with one space", () => {
    expect(instructionsDescription("A paragraph\nthat wraps   onto\nthree lines.")).toBe(
      "A paragraph that wraps onto three lines.",
    );
  });

  it("passes over the headings before the first paragraph", () => {
    expect(instructionsDescription("## Show text on the screen\n\n### Why\n\nUse `print()`.")).toBe(
      "Use print().",
    );
  });

  it("is nothing when the instructions start with a code block", () => {
    expect(instructionsDescription('```python\nprint("hi")\n```\n\nThat prints.')).toBeUndefined();
  });

  it("is nothing when the first block after the headings is a list", () => {
    expect(instructionsDescription("## Steps\n\n- one\n- two\n\nThen this.")).toBeUndefined();
  });

  it("is nothing for an empty document, or one of headings only", () => {
    expect(instructionsDescription("")).toBeUndefined();
    expect(instructionsDescription("   \n\n")).toBeUndefined();
    expect(instructionsDescription("## Only a heading")).toBeUndefined();
  });

  it("cuts a long paragraph at a word boundary, with an ellipsis, within the limit", () => {
    const words = Array.from({ length: 60 }, (_, index) => `word${index}`).join(" ");
    const description = instructionsDescription(words) ?? "";
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_LIMIT);
    expect(description.endsWith("…")).toBe(true);
    const kept = description.slice(0, -1);
    // Every kept word is whole, and the next word of the paragraph is not there.
    expect(words.startsWith(`${kept} `)).toBe(true);
    expect(words.slice(kept.length + 1).split(" ")[0]?.length).toBeGreaterThan(0);
  });

  it("drops the punctuation left before the ellipsis", () => {
    const sentence = `${"a".repeat(150)}, and more words after it.`;
    expect(instructionsDescription(sentence)).toBe(`${"a".repeat(150)}…`);
  });

  it("keeps a paragraph of exactly the limit whole", () => {
    const exact = `${"x".repeat(DESCRIPTION_LIMIT - 6)} ends.`;
    expect(exact).toHaveLength(DESCRIPTION_LIMIT);
    expect(instructionsDescription(exact)).toBe(exact);
  });

  it("cuts a single word longer than the limit to fit", () => {
    const description = instructionsDescription("y".repeat(400)) ?? "";
    expect(description).toHaveLength(DESCRIPTION_LIMIT);
    expect(description.endsWith("…")).toBe(true);
  });

  it("reads Arabic instructions the same way", () => {
    expect(
      instructionsDescription("## اعرض نصًا\n\nتعرض `print()` سطرًا من **الكلام**.\n\nثم سطرًا آخر."),
    ).toBe("تعرض print() سطرًا من الكلام.");
  });
});
