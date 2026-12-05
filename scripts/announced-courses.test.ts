import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bare, CUT, DIACRITICS, FATHATAN, NEVER, SHADDA } from "./testing/arabic-style";

// The Arabic of the two announced courses in
// supabase/migrations/20261205100000_announced_courses.sql follows the style
// rules of docs/spec/11-arabic-and-catalog-plan.md section 2, as the
// interface strings and the lessons do.

const migration = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20261205100000_announced_courses.sql"),
  "utf8",
);
const texts = [...migration.matchAll(/\$text\$([\s\S]*?)\$text\$/gu)].map(
  (match) => match[1] ?? "",
);

describe("[NFR-I18N-04] the announced courses' Arabic (section 2)", () => {
  it("has the title of Machine Learning and both summaries", () => {
    expect(texts).toHaveLength(3);
    expect(texts[0]).toBe("تعلّم الآلة");
  });

  it.each([...NEVER, ...CUT])("has no $label", ({ pattern }) => {
    expect(texts.filter((text) => pattern.test(bare(text)))).toEqual([]);
  });

  it("has no exclamation mark or em dash, no diacritic but a shadda, and Western digits", () => {
    expect(texts.filter((text) => /[!—٠-٩۰-۹]/u.test(text))).toEqual([]);
    const marked = texts.filter((text) =>
      [...text.matchAll(DIACRITICS)].some(([mark]) => mark !== SHADDA && mark !== FATHATAN),
    );
    expect(marked).toEqual([]);
  });
});
