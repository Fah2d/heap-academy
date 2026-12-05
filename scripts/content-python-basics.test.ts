import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parseMarkdown } from "../src/content/markdown/parse";
import { courseDetails, trimmedText } from "../src/domain/admin/course-details";
import { LESSON_LIMITS } from "../src/domain/admin/lesson-details";
import { z } from "../src/domain/schema";
import { FILE_VERSION, parseLessonFile } from "../src/features/admin/lesson-file";
import { createNodeRunner } from "../src/grader/node-runner/runner";
import type { TestCase, TestCaseId } from "../src/grader/test-case";
import { validateLesson, validationPassed } from "../src/grader/validation";
import { bare, CUT, DIACRITICS, FATHATAN, NEVER, SHADDA } from "./testing/arabic-style";

// The Python basics course as files (content/python-basics): each lesson is a
// lesson file of docs/spec/04-content-system.md section 8 in version 2, with
// its Arabic (docs/spec/11-arabic-and-catalog-plan.md section 4), and passes
// the five validation rules of section 4.1 with the learners' harness.

const root = join(import.meta.dirname, "..", "content", "python-basics");
const read = (path: string): unknown => JSON.parse(readFileSync(join(root, path), "utf8"));

/** What the person types in a lesson's code samples that call `input()`. */
const SAMPLE_INPUT: Record<string, string> = {
  "ask-a-question": "green\n",
  "calculate-with-input": "11\n",
};

// The course file holds the English and Arabic details, with the database's
// limits; the track and the level are set in the dashboard
// (docs/spec/10-redesign-plan.md section 5.1). This course is in Arabic
// throughout, so no Arabic text is missing.
const details = courseDetails.shape;
const course = z
  .strictObject({
    title: details.title,
    title_ar: trimmedText(1, 60),
    slug: details.slug,
    summary: details.summary,
    summary_ar: trimmedText(1, 140),
    outcomes: details.outcomes,
    outcomes_ar: z.array(trimmedText(1, 140)),
    chapters: z.array(
      z.strictObject({
        title: z.string().min(1).max(60),
        title_ar: trimmedText(1, 60),
        summary: z.string().max(140),
        summary_ar: trimmedText(1, 140),
        lessons: z.array(z.string()).min(3).max(5),
      }),
    ),
  })
  .parse(read("course.json"));

const paths = course.chapters.flatMap((chapter) => chapter.lessons);
const lessons = paths.map((path) => {
  const file = read(path);
  const parsed = parseLessonFile(file);
  if (!parsed.ok) throw new Error(`${path}: ${JSON.stringify(parsed)}`);
  const { tests, ...lesson } = parsed.lesson;
  return { path, file, ...lesson, testCases: tests };
});

/** Each Python sample in the instructions, with the block shown after it. */
function samples(markdown: string) {
  const blocks = parseMarkdown(markdown);
  return blocks.flatMap((block, index) => {
    if (block.kind !== "code_block" || block.language !== "python") return [];
    const shown = blocks
      .slice(index + 1)
      .find((later) => later.kind === "code_block" && later.language === "text");
    return [{ code: block.text, output: shown?.kind === "code_block" ? shown.text : undefined }];
  });
}

const runner = createNodeRunner();
afterAll(() => runner.close());

const LOADING_MS = 60_000;

/** A fenced code block, from its opening fence to its closing one. */
const FENCED = /^```[^\n]*\n[\s\S]*?^```$/gmu;
/** An inline code span, outside fenced blocks. */
const SPAN = /`[^`\n]+`/gu;

const fenced = (markdown: string) => markdown.match(FENCED) ?? [];
const codeSpans = (text: string) => (text.replaceAll(FENCED, "").match(SPAN) ?? []).toSorted();
/** The words of a text, without its code: code, program output and expected output are never translated. */
const prose = (text: string) => text.replaceAll(FENCED, " ").replaceAll(SPAN, " ");

const seed = readFileSync(join(import.meta.dirname, "..", "supabase", "seed.sql"), "utf8");
const SEEDED = ["print-a-message", "print-several-lines", "write-comments"] as const;

/** Every Arabic text of the course, without its code. */
const arabicTexts = [
  course.title_ar,
  course.summary_ar,
  ...course.outcomes_ar,
  ...course.chapters.flatMap((chapter) => [chapter.title_ar, chapter.summary_ar]),
  ...lessons.flatMap((lesson) => [
    lesson.title_ar ?? "",
    lesson.instructions_md_ar ?? "",
    ...(lesson.hints_ar ?? []),
    ...lesson.testCases.flatMap((test) => [test.name_ar ?? "", test.hint_ar ?? ""]),
  ]),
]
  .filter((text) => text !== "")
  .map(prose);

describe("the Python basics course", () => {
  it("lists every lesson file once, with unique addresses", () => {
    const files = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((name) => name.endsWith(".json") && name !== "course.json")
      .sort();
    expect([...paths].sort()).toEqual(files);
    expect(new Set(lessons.map((lesson) => lesson.slug)).size).toBe(lessons.length);
  });

  it("[NFR-I18N-04] has the Arabic of the course card, every outcome and every chapter", () => {
    expect(course.title_ar).toBe("\u0623\u0633\u0627\u0633\u064A\u0627\u062A Python");
    expect(course.outcomes_ar).toHaveLength(course.outcomes.length);
  });

  describe("[NFR-I18N-04] Arabic style (docs/spec/11-arabic-and-catalog-plan.md section 2)", () => {
    it("reads the Arabic of every lesson", () => {
      expect(arabicTexts.length).toBeGreaterThan(lessons.length * 5);
    });

    it.each([...NEVER, ...CUT])("has no $label", ({ pattern }) => {
      expect(arabicTexts.filter((text) => pattern.test(bare(text)))).toEqual([]);
    });

    it("has no exclamation mark and no em dash outside code", () => {
      expect(arabicTexts.filter((text) => /[!\u2014]/u.test(text))).toEqual([]);
    });

    it("writes no diacritic but a shadda or the alif's tanween", () => {
      const marked = arabicTexts.filter((text) =>
        [...text.matchAll(DIACRITICS)].some(([mark]) => mark !== SHADDA && mark !== FATHATAN),
      );
      expect(marked).toEqual([]);
    });

    it("writes Western digits", () => {
      expect(arabicTexts.filter((text) => /[\u0660-\u0669\u06F0-\u06F9]/u.test(text))).toEqual([]);
    });
  });

  // The local seed's sample course has the first three lessons
  // (supabase/seed.sql), so e2e sees the same Arabic as the files.
  it.each(SEEDED.map((slug) => [slug] as const))(
    "[NFR-I18N-04] the local seed has the Arabic of %s as the files have it",
    (slug) => {
      const lesson = lessons.find((candidate) => candidate.slug === slug);
      expect(lesson).toBeDefined();
      if (lesson === undefined) return;
      expect(seed).toContain(`'${lesson.title_ar ?? ""}'`);
      expect(seed).toContain(`$md$${lesson.instructions_md_ar ?? ""}$md$`);
      expect(seed).toContain(`$json$${JSON.stringify(lesson.hints_ar, null, 2)}$json$`);
      for (const test of lesson.testCases) {
        expect(seed).toContain(`"name_ar": ${JSON.stringify(test.name_ar)}`);
        if (test.hint_ar !== undefined) {
          expect(seed).toContain(`"hint_ar": ${JSON.stringify(test.hint_ar)}`);
        }
      }
    },
  );

  describe.each(lessons.map((lesson) => [lesson.path, lesson] as const))("%s", (_path, lesson) => {
    it("[FR-ADM-12] is a version 2 lesson file", () => {
      expect(lesson.file).toMatchObject({ version: FILE_VERSION });
    });

    it("[NFR-I18N-04] is in Arabic, hint for hint and test for test", () => {
      expect(lesson.title_ar).not.toBeNull();
      expect(lesson.instructions_md_ar).not.toBeNull();
      expect(lesson.hints_ar).toHaveLength(lesson.hints.length);
      expect(lesson.hints_ar?.every((hint) => hint.trim() !== "")).toBe(true);
      for (const test of lesson.testCases) {
        expect(test.name_ar?.trim(), test.id).toBeTruthy();
        // An Arabic hint stands beside an English one, never alone.
        expect(test.hint_ar === undefined, test.id).toBe(test.hint.trim() === "");
      }
    });

    it("[NFR-I18N-04] keeps every code block and code span of the English, byte for byte", () => {
      const arabic = lesson.instructions_md_ar ?? "";
      expect(fenced(arabic)).toEqual(fenced(lesson.instructions_md));
      expect(codeSpans(arabic)).toEqual(codeSpans(lesson.instructions_md));
      lesson.hints.forEach((hint, index) => {
        expect(codeSpans(lesson.hints_ar?.[index] ?? ""), hint).toEqual(codeSpans(hint));
      });
      for (const test of lesson.testCases) {
        expect(codeSpans(test.name_ar ?? ""), test.id).toEqual(codeSpans(test.name));
        expect(codeSpans(test.hint_ar ?? ""), test.id).toEqual(codeSpans(test.hint));
      }
    });

    it(
      "passes validation, and each wrong answer is caught",
      async () => {
        const run = async (source: string) =>
          (await runner.check(source, lesson.testCases)).results;
        const wrongAnswers = [];
        for (const answer of lesson.wrong_answers) wrongAnswers.push(await run(answer.code));
        const rules = validateLesson(
          {
            title: lesson.title,
            slug: lesson.slug,
            instructionsMd: lesson.instructions_md,
            testCaseCount: lesson.testCases.length,
          },
          {
            solution: await run(lesson.solution_code),
            starter: await run(lesson.starter_code),
            wrongAnswers,
          },
        );
        expect(validationPassed(rules), JSON.stringify(rules)).toBe(true);
        expect(lesson.wrong_answers.length).toBeGreaterThan(0);
        expect(lesson.hints.length).toBeGreaterThan(0);
        expect(lesson.hints.length).toBeLessThanOrEqual(LESSON_LIMITS.hints);
      },
      LOADING_MS,
    );

    it(
      "shows the real output of its code samples",
      async () => {
        const found = samples(lesson.instructions_md);
        expect(found.length).toBeGreaterThan(0);
        for (const sample of found) {
          expect(sample.output, sample.code).toBeDefined();
          const shown: TestCase = {
            id: "sample" as TestCaseId,
            name: "sample",
            stdin: SAMPLE_INPUT[lesson.slug] ?? "",
            afterCode: "",
            expected: sample.output ?? "",
            match: "normalized",
            hint: "",
          };
          const report = await runner.check(sample.code, [shown]);
          expect(report.results[0], sample.code).toMatchObject({ status: "passed" });
        }
      },
      LOADING_MS,
    );

    it("explains in at most 150 words before the first code sample", () => {
      const before = lesson.instructions_md.split("```")[0] ?? "";
      const words = before.split(/\s+/).filter((word) => /[A-Za-z0-9]/.test(word));
      expect(words.length).toBeLessThanOrEqual(150);
    });
  });
});
