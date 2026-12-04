import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import ar from "./ar.json";
import en from "./en.json";
import { MESSAGE_FORMATS } from "./locale";
import { type LearnerErrorKind, learnerErrorHeading, learnerErrorSuggestion } from "./workspace";

// Every kind of learner error has its own words (FR-WSP-09,
// docs/spec/03-experience.md sections 6.5 and 9).

const KINDS: LearnerErrorKind[] = [
  "syntax",
  "runtime",
  "input_ended",
  "time_limit",
  "output_limit",
  "memory",
  "stopped",
  "crashed",
];
const facts = { line: 3, timeLimitSeconds: 5, outputLimit: 64_000 };
const t = createTranslator({ locale: "en", messages: en, namespace: "workspace" });
const tAr = createTranslator({
  locale: "ar",
  messages: ar,
  namespace: "workspace",
  formats: MESSAGE_FORMATS,
});

describe("learner error words [FR-WSP-09]", () => {
  it("gives each kind its own heading", () => {
    const headings = KINDS.map((kind) => learnerErrorHeading(t, kind, facts));
    expect(new Set(headings).size).toBe(KINDS.length);
  });

  it("names the line when Python knows it, and reads well when it does not", () => {
    expect(learnerErrorHeading(t, "syntax", facts)).toBe("Python could not read line 3");
    expect(learnerErrorHeading(t, "runtime", { ...facts, line: 7 })).toBe(
      "The program stopped on line 7",
    );
    expect(learnerErrorHeading(t, "syntax", { ...facts, line: undefined })).toBe(
      "Python could not read the program",
    );
  });

  it("states the limits from the numbers it is given", () => {
    expect(learnerErrorHeading(t, "time_limit", facts)).toBe(
      "The program ran for more than 5 seconds",
    );
    expect(learnerErrorSuggestion(t, "output_limit", facts, "interactive")).toContain("64,000");
  });

  it("explains the Input field only where the batch field is there", () => {
    expect(learnerErrorSuggestion(t, "input_ended", facts, "batch")).toContain("Program input");
    expect(learnerErrorSuggestion(t, "input_ended", facts, "interactive")).not.toContain(
      "Program input",
    );
  });

  it("never blames, shouts or uses an em dash", () => {
    const words = KINDS.flatMap((kind) => [
      learnerErrorHeading(t, kind, facts),
      learnerErrorSuggestion(t, kind, facts, "batch") ?? "",
      learnerErrorSuggestion(t, kind, facts, "interactive") ?? "",
    ]).join("\n");
    expect(words).not.toMatch(/[!—]|you made|your mistake|wrong/i);
  });

  it("[NFR-I18N-03] has Arabic words for each kind, with the numbers in Western digits", () => {
    const headings = KINDS.map((kind) => learnerErrorHeading(tAr, kind, facts));
    expect(new Set(headings).size).toBe(KINDS.length);
    expect(headings.every((heading) => /[\u0600-\u06ff]/.test(heading))).toBe(true);
    expect(learnerErrorHeading(tAr, "syntax", facts)).toContain("3");
    expect(learnerErrorSuggestion(tAr, "output_limit", facts, "interactive")).toContain("64,000");
    expect(headings.join(" ")).not.toMatch(/[\u0660-\u0669]/);
  });
});
