import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import ar from "./ar.json";
import en from "./en.json";

// The Arabic style rules of docs/spec/11-arabic-and-catalog-plan.md section 2,
// held for every Arabic string the interface ships: the catalog and the
// Arabic half of the sign-in email. Text is compared with its diacritics
// removed, so a shadda or a vowel mark cannot hide a banned word.

/** No Arabic letter just before, so the match starts a word. Punctuation does not count; `bare()` has removed tatweel already. */
const START = "(?<![\\u0621-\\u064A])";
/** The prefixes a word may carry: and, so, with, the, and their pairs. */
const PREFIX = "(?:[\\u0648\\u0641\\u0628\\u0644]?\\u0627\\u0644|[\\u0648\\u0641\\u0628\\u0644])?";

interface Banned {
  readonly label: string;
  readonly pattern: RegExp;
  /** A string the rule must catch. */
  readonly bad: string;
  /** Correct Arabic that looks close and must pass. */
  readonly good: string;
}

const word = (stem: string) => new RegExp(`${START}${PREFIX}${stem}`, "u");

/** Section 2.1, the "Never" column. A stem also catches its suffixed forms, where a final \u0629 becomes \u062A. */
const NEVER: readonly Banned[] = [
  {
    label: "\u0634\u064A\u0641\u0631\u0629",
    pattern: /\u0634\u064A\u0641\u0631/u,
    bad: "\u0627\u0633\u062A\u0639\u064A\u062F\u062A \u0634\u0640\u064A\u0641\u0631\u062A\u0643",
    good: "\u0634\u064A\u0621",
  },
  {
    label: "\u0634\u0641\u0631\u0629",
    pattern: /(?<!\u0645)\u0634\u0641\u0631/u,
    bad: "\u0627\u0644\u0634\u0641\u0631\u0629",
    good: "\u0645\u0644\u0641 \u0645\u0634\u0641\u0631",
  },
  {
    label: "\u0631\u0645\u0627\u0632",
    pattern: word("\u0631\u0645\u0627\u0632"),
    bad: "\u0627\u0644\u0631\u0645\u0627\u0632",
    good: "\u0631\u0645\u0632 \u0645\u0646 6 \u0623\u0631\u0642\u0627\u0645",
  },
  {
    label: "\u0646\u0641\u0651\u0630",
    pattern: new RegExp(
      `${START}[\\u0648\\u0641\\u0644]?\\u0633?[\\u064a\\u062a\\u0646\\u0627]?\\u0646\\u0641\\u0630`,
      "u",
    ),
    bad: "\u0633\u064A\u0646\u0641\u0630 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C",
    good: "\u0645\u0646\u0641\u0630",
  },
  {
    label: "\u0642\u0645 \u0628\u0627\u0644\u062A\u0634\u063A\u064A\u0644",
    pattern: word("\u0642\u0645 \u0628\u0627\u0644\u062A\u0634\u063A\u064A\u0644"),
    bad: "\u0642\u0645 \u0628\u0627\u0644\u062A\u0634\u063A\u064A\u0644",
    good: "\u0634\u063A\u0651\u0644",
  },
  {
    label: "\u0627\u0644\u0645\u062E\u0631\u062C\u0627\u062A",
    pattern: /\u0645\u062E\u0631\u062C\u0627\u062A/u,
    bad: "\u0645\u062E\u0631\u062C\u0627\u062A\u0643",
    good: "\u0627\u0644\u0646\u0627\u062A\u062C",
  },
  {
    label: "\u0627\u0641\u062D\u0635",
    pattern: word("\u0627\u0641\u062D\u0635"),
    bad: "\u060C\u0627\u0641\u062D\u0635 \u0627\u0644\u0643\u0648\u062F",
    good: "\u062A\u062D\u0642\u0651\u0642",
  },
  {
    label: "\u062D\u0627\u0644\u0629 \u0627\u062E\u062A\u0628\u0627\u0631",
    pattern: word(
      "\u062D\u0627\u0644(?:\u0629|\u0627\u062A|\u062A\u0627) (?:\u0627\u0644)?\u0627\u062E\u062A\u0628\u0627\u0631",
    ),
    bad: "\u0643\u0644 \u062D\u0627\u0644\u0629 \u0627\u0644\u0627\u062E\u062A\u0628\u0627\u0631",
    good: "\u0643\u0644 \u0627\u062E\u062A\u0628\u0627\u0631",
  },
  {
    label: "\u0628\u0627\u064A\u062B\u0648\u0646",
    pattern: /\u0628\u0627\u064A\u062B\u0648\u0646/u,
    bad: "\u062F\u0631\u0648\u0633 \u0628\u0627\u064A\u062B\u0648\u0646",
    good: "\u062F\u0631\u0648\u0633 Python",
  },
  {
    label: "\u0647\u064A\u0628 (Heap Academy)",
    pattern: word("\u0647\u064A\u0628(?![\\u0629\\u062A])"),
    bad: "\u0647\u064A\u0628 \u0623\u0643\u0627\u062F\u064A\u0645\u064A",
    good: "\u0634\u064A\u0621 \u0631\u0647\u064A\u0628 \u0644\u0647 \u0647\u064A\u0628\u0629",
  },
];

/** Section 2.2, the words that mark translated or generated Arabic. "\u0645\u0646 \u062E\u0644\u0627\u0644" is allowed where "\u0628\u0640" does not fit, so it is left to review. */
const CUT: readonly Banned[] = [
  {
    label: "\u0642\u0645 \u0628\u0640",
    pattern: new RegExp(`${START}[\\u0648\\u0641]?\\u0642\\u0645 \\u0628`, "u"),
    bad: "\u0642\u0645 \u0628\u062D\u0641\u0638 \u0627\u0644\u0645\u0644\u0641",
    good: "\u0627\u062D\u062A\u0641\u0638 \u0628\u0627\u0644\u0631\u0642\u0645 \u0628\u0639\u062F \u0630\u0644\u0643",
  },
  {
    label: "\u064A\u0631\u062C\u0649",
    pattern: word("\u064A\u0631\u062C\u0649"),
    bad: "\u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631",
    good: "\u0627\u0646\u062A\u0638\u0631",
  },
  {
    label: "\u0639\u0645\u0644\u064A\u0629",
    pattern: word("\u0639\u0645\u0644\u064A(?:\u0629|\u0627\u062A|\u062A)"),
    bad: "\u0627\u0644\u0639\u0645\u0644\u064A\u0629",
    good: "\u0645\u062B\u0627\u0644 \u0639\u0645\u0644\u064A",
  },
  {
    label: "\u062D\u064A\u062B \u0623\u0646",
    pattern: word(
      "\u062D\u064A\u062B \u0627\u0646(?:\\u0647|\\u0647\\u0627|\\u0647\\u0645|\\u0647\\u0645\\u0627|\\u0643|\\u0643\\u0645|\\u0643\\u0645\\u0627|\\u0646\\u0627|\\u0646\\u064A|\\u064A)?(?![\\u0621-\\u064A])",
    ),
    bad: "\u062D\u064A\u062B \u0623\u0646\u0647\u0645\u0627 \u0645\u0643\u062A\u0648\u0628\u0627\u0646",
    good: "\u062A\u0627\u0628\u0639 \u0645\u0646 \u062D\u064A\u062B \u0623\u0646\u0647\u064A\u062A",
  },
  {
    label: "\u0643\u0645\u0627 \u0623\u0646",
    pattern: word(
      "\u0643\u0645\u0627 \u0627\u0646(?:\\u0647|\\u0647\\u0627|\\u0647\\u0645|\\u0647\\u0645\\u0627|\\u0643|\\u0643\\u0645|\\u0643\\u0645\\u0627|\\u0646\\u0627|\\u0646\\u064A|\\u064A)?(?![\\u0621-\\u064A])",
    ),
    bad: "\u0643\u0645\u0627 \u0623\u0646\u0643\u0645\u0627 \u062A\u0639\u0631\u0641\u0627\u0646",
    good: "\u0643\u0645\u0627 \u0623\u0646\u0634\u0623\u062A\u0647",
  },
  {
    label: "\u0628\u0627\u0644\u0625\u0636\u0627\u0641\u0629 \u0625\u0644\u0649 \u0630\u0644\u0643",
    pattern: /\u0628\u0627\u0644\u0627\u0636\u0627\u0641\u0629 \u0627\u0644\u0649/u,
    bad: "\u0628\u0627\u0644\u0625\u0636\u0627\u0641\u0629 \u0625\u0644\u0649 \u0630\u0644\u0643",
    good: "\u0623\u0636\u0641 \u0633\u0637\u0631\u064B\u0627",
  },
  {
    label: "\u064A\u062A\u064A\u062D \u0644\u0643",
    pattern: word("[\\u064a\\u062a]\\u062a\\u064a\\u062d \\u0644"),
    bad: "\u064A\u062A\u064A\u062D \u0644\u0643 \u0627\u0644\u0645\u062D\u0631\u0651\u0631",
    good: "\u064A\u0645\u0643\u0646\u0643",
  },
  {
    label: "\u0631\u062D\u0644\u062A\u0643",
    pattern: word("\u0631\u062D\u0644\u062A"),
    bad: "\u0631\u062D\u0644\u062A\u0643 \u0645\u0639 Python",
    good: "\u0645\u0631\u062D\u0644\u062A\u0643",
  },
  {
    label: "\u0627\u0633\u062A\u0643\u0634\u0641",
    pattern: /\u0627\u0633\u062A\u0643\u0634\u0641/u,
    bad: "\u0627\u0633\u062A\u0643\u0634\u0641 \u0627\u0644\u062F\u0648\u0631\u0627\u062A",
    good: "\u062A\u0635\u0641\u0651\u062D \u0627\u0644\u062F\u0648\u0631\u0627\u062A",
  },
  {
    label: "\u0627\u0646\u0637\u0644\u0642",
    pattern: word("\u0627\u0646\u0637\u0644\u0642"),
    bad: "\u0627\u0646\u0637\u0644\u0642 \u0627\u0644\u0622\u0646",
    good: "\u0627\u0628\u062F\u0623 \u0627\u0644\u062F\u0631\u0633",
  },
  {
    label: "\u0639\u0627\u0644\u0645 \u0627\u0644\u0628\u0631\u0645\u062C\u0629",
    pattern: /\u0639\u0627\u0644\u0645 \u0627\u0644\u0628\u0631\u0645\u062C\u0629/u,
    bad: "\u0627\u062F\u062E\u0644 \u0639\u0627\u0644\u0645 \u0627\u0644\u0628\u0631\u0645\u062C\u0629",
    good: "\u062A\u0639\u0644\u0651\u0645 \u0627\u0644\u0628\u0631\u0645\u062C\u0629",
  },
];

/** Arabic harakat and the superscript alif, U+064B to U+0652 and U+0670. */
const DIACRITICS = /[\u064B-\u0652\u0670]/gu;
const SHADDA = "\u0651";
/** Tanween on a final alif (\u062C\u062F\u064B\u0627, \u0631\u0645\u0632\u064B\u0627) is standard spelling; the plan writes \u0642\u0631\u064A\u0628\u064B\u0627 itself. */
const FATHATAN = "\u064B";

const leaves = (value: unknown): string[] =>
  typeof value === "string"
    ? [value]
    : Object.values(value as Record<string, unknown>).flatMap(leaves);

const emailArabic = (() => {
  const html = readFileSync(
    new URL("../../supabase/templates/sign-in-code.html", import.meta.url),
    "utf8",
  );
  const block = /<div lang="ar" dir="rtl">([\s\S]*?)<\/div>/.exec(html)?.[1];
  if (block === undefined) throw new Error("The sign-in email has no Arabic block.");
  return block.replaceAll(/<[^>]+>/g, " ").trim();
})();

const texts = [...leaves(ar), emailArabic];
/** Without diacritics and tatweel, and with every alif written plain, as people often type it. */
const bare = (text: string) =>
  text
    .replaceAll(DIACRITICS, "")
    .replaceAll("\u0640", "")
    .replaceAll(/[\u0622\u0623\u0625]/gu, "\u0627");

describe("Arabic interface style (docs/spec/11-arabic-and-catalog-plan.md section 2)", () => {
  it("[NFR-I18N-01] reads the Arabic of the catalog and the sign-in email", () => {
    expect(texts.length).toBeGreaterThan(300);
    expect(emailArabic).toContain("Heap Academy");
  });

  describe.each([
    ["never uses", NEVER],
    ["cuts", CUT],
  ] as const)("%s", (_, list) => {
    it.each(list)("[NFR-I18N-01] $label, and its rule tells it apart", ({ pattern, bad, good }) => {
      expect(bare(bad)).toMatch(pattern);
      expect(bare(good)).not.toMatch(pattern);
    });

    it.each(list)("[NFR-I18N-01] $label, in no string", ({ pattern }) => {
      expect(texts.filter((text) => pattern.test(bare(text)))).toEqual([]);
    });
  });

  it("[NFR-I18N-01] has no exclamation mark and no em dash", () => {
    expect(texts.filter((text) => /[!\u2014]/u.test(text))).toEqual([]);
  });

  it("[NFR-I18N-01] writes no diacritic but a shadda or the alif's tanween", () => {
    const marked = texts.filter((text) =>
      [...text.matchAll(DIACRITICS)].some(([mark]) => mark !== SHADDA && mark !== FATHATAN),
    );
    expect(marked).toEqual([]);
  });

  // Commit 001e70da: a number stays on the same line as its XP. The WP-11.2
  // rewrite lost the no-break space in Arabic once; the design review caught it.
  it.each([
    ["en", en],
    ["ar", ar],
  ] as const)("[NFR-I18N-01] keeps every number on the line of its XP in %s", (_, catalog) => {
    const loose = leaves(catalog).filter((text) =>
      [...text.matchAll(/\}(\s)XP/gu)].some(([, space]) => space !== "\u00A0"),
    );
    expect(loose).toEqual([]);
    expect(leaves(catalog).some((text) => text.includes("}\u00A0XP"))).toBe(true);
  });

  it("[NFR-I18N-01] writes Python in Latin letters", () => {
    expect(texts.some((text) => text.includes("Python"))).toBe(true);
  });
});
