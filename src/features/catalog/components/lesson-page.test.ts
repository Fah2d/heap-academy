import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const publishedLesson = vi.fn();
const publishedCourse = vi.fn();
vi.mock("@/content", () => ({
  publishedLesson: (...args: unknown[]) => publishedLesson(...args) as unknown,
  publishedCourse: (...args: unknown[]) => publishedCourse(...args) as unknown,
}));
vi.mock("@/infrastructure/http/nonce", () => ({ requestNonce: () => "nonce" }));
vi.mock("next/server", () => ({ connection: () => Promise.resolve() }));
// The lesson page takes the community's address from the shell's index
// (docs/spec/14-launch-gaps-plan.md section 3.4), which also loads the site's
// fonts: only the Next.js compiler can, so the loader is a stand-in.
vi.mock("next/font/local", () => ({ default: () => ({ variable: "", className: "" }) }));
vi.mock("next-intl/server", async () => {
  const { serverMessages } = await import("@/messages/testing");
  return serverMessages();
});

const { lessonBar, lessonShown, loadLesson } = await import("./lesson-page");

const testCase = { id: "prints-hello", name: "Prints hello", expected: "hello" };
const lesson = {
  id: "0b6f4c2e-6a0c-4a43-9a3e-2f0d6c1c9b51",
  slug: "second",
  title: "Second",
  xp: 10,
  instructionsMarkdown: "Print hello.",
  hints: [{ text: "Use print.", lang: "en" }],
  starterCode: "print()",
  tests: [testCase],
  testLanguages: { "prints-hello": { name: "en", hint: "en" } },
  lang: "en",
  hasTranslation: true,
  course: { slug: "python", title: "Python", lang: "en" },
};
const course = {
  slug: "python",
  title: "Python",
  summary: "",
  outcomes: [],
  chapters: [
    {
      id: "a",
      title: "One",
      summary: "",
      lang: "en",
      lessons: [{ id: "1", slug: "first", title: "First" }],
    },
    {
      id: "b",
      title: "Two",
      summary: "",
      lang: "en",
      lessons: [
        { id: "2", slug: "second", title: "Second" },
        { id: "3", slug: "third", title: "Third" },
      ],
    },
  ],
};

beforeEach(() => {
  publishedLesson.mockReset();
  publishedCourse.mockReset();
  publishedLesson.mockResolvedValue({ ok: true, value: lesson });
  publishedCourse.mockResolvedValue({ ok: true, value: course });
});

describe("[FR-WSP-02] loadLesson", () => {
  it("gives the lesson with parsed test cases and its neighbours across chapters", async () => {
    const loaded = await loadLesson("python", "second");
    expect(publishedLesson).toHaveBeenCalledWith("python", "second", "en");
    expect(publishedCourse).toHaveBeenCalledWith("python", "en");
    expect(loaded).toEqual({
      instructionsMarkdown: "Print hello.",
      lang: "en",
      hasTranslation: true,
      courseLang: "en",
      chapter: { title: "Two", lang: "en" },
      place: { chapterIndex: 1, lessonIndex: 0, lessonCount: 2 },
      courseLessons: [
        { id: "1", slug: "first" },
        { id: "2", slug: "second" },
        { id: "3", slug: "third" },
      ],
      lesson: {
        id: "0b6f4c2e-6a0c-4a43-9a3e-2f0d6c1c9b51",
        xp: 10,
        course: { slug: "python", title: "Python", lang: "en" },
        slug: "second",
        title: "Second",
        starterCode: "print()",
        hints: ["Use print."],
        tests: [
          {
            id: "prints-hello",
            name: "Prints hello",
            stdin: "",
            afterCode: "",
            expected: "hello",
            match: "normalized",
            hint: "",
          },
        ],
        languages: {
          hints: ["en"],
          tests: { "prints-hello": { name: "en", hint: "en" } },
        },
        neighbours: {
          previous: { slug: "first", title: "First" },
          next: { slug: "third", title: "Third" },
        },
        // What follows a pass is decided from the course's order
        // (docs/spec/14-launch-gaps-plan.md section 2.2).
        courseLessons: [
          { id: "1", slug: "first" },
          { id: "2", slug: "second" },
          { id: "3", slug: "third" },
        ],
      },
    });
  });

  it("[NFR-I18N-04] passes each hint's and test text's language to the workspace", async () => {
    publishedLesson.mockResolvedValue({
      ok: true,
      value: {
        ...lesson,
        lang: "ar",
        hints: [
          { text: "استخدم print.", lang: "ar" },
          { text: "Use quotes.", lang: "en" },
        ],
        testLanguages: { "prints-hello": { name: "ar", hint: "en" } },
      },
    });
    const loaded = await loadLesson("python", "second");
    expect(loaded?.lesson.hints).toEqual(["استخدم print.", "Use quotes."]);
    expect(loaded?.lesson.languages).toEqual({
      hints: ["ar", "en"],
      tests: { "prints-hello": { name: "ar", hint: "en" } },
    });
  });

  it("is null when no published lesson has the address, and then reads no course (T-25)", async () => {
    publishedLesson.mockResolvedValue({ ok: true, value: null });
    expect(await loadLesson("python", "none")).toBeNull();
    expect(publishedCourse).not.toHaveBeenCalled();
  });

  it("is null when the course is not published", async () => {
    publishedCourse.mockResolvedValue({ ok: true, value: null });
    expect(await loadLesson("python", "second")).toBeNull();
  });

  it("throws, so the request ends on the error page with status 500, when the lesson's ID is not a UUID", async () => {
    publishedLesson.mockResolvedValue({ ok: true, value: { ...lesson, id: "not-a-uuid" } });
    await expect(loadLesson("python", "second")).rejects.toThrow("ID is not a UUID");
  });

  it("throws, so the request ends on the error page with status 500, when the lesson read fails", async () => {
    publishedLesson.mockResolvedValue({ ok: false });
    await expect(loadLesson("python", "second")).rejects.toThrow("a published lesson");
  });

  it("throws when the course read fails", async () => {
    publishedCourse.mockResolvedValue({ ok: false });
    await expect(loadLesson("python", "second")).rejects.toThrow("a published course");
  });

  it("throws, rather than showing a workspace that cannot check, when the stored test cases do not parse", async () => {
    publishedLesson.mockResolvedValue({ ok: true, value: { ...lesson, tests: [{ id: 1 }] } });
    await expect(loadLesson("python", "second")).rejects.toThrow("do not parse");
  });

  it("throws when the course's order does not hold the lesson", async () => {
    publishedLesson.mockResolvedValue({ ok: true, value: { ...lesson, slug: "elsewhere" } });
    await expect(loadLesson("python", "elsewhere")).rejects.toThrow("does not hold");
  });
});

describe("[FR-WSP-08] lessonBar", () => {
  const params = (lessonSlug: string) => Promise.resolve({ course: "python", lesson: lessonSlug });

  it("[FR-WSP-01] gives the breadcrumb to the course and chapter, the lesson's place and title, and the course's lessons", async () => {
    expect(await lessonBar(params("second"))).toEqual({
      breadcrumbLabel: "Breadcrumb",
      course: { href: "/courses/python", title: "Python", language: {} },
      chapter: { title: "Two", language: {} },
      place: "Lesson 1 of 2 in this chapter",
      title: "Second",
      titleLanguage: {},
      lessons: [
        { id: "1", slug: "first" },
        { id: "2", slug: "second" },
        { id: "3", slug: "third" },
      ],
    });
  });

  it("is null when no published lesson has the address, so the header shows the site's bar", async () => {
    publishedLesson.mockResolvedValue({ ok: true, value: null });
    expect(await lessonBar(params("none"))).toBeNull();
  });

  it("is null when the read fails, and leaves the error to the page", async () => {
    publishedLesson.mockResolvedValue({ ok: false });
    expect(await lessonBar(params("second"))).toBeNull();
  });

  // The bar's slot has no error boundary of its own: a throw there would
  // replace the whole document with the global error page (WP-8.2 review).
  it("is null, and does not throw, when the stored lesson is not one the workspace can show", async () => {
    publishedLesson.mockResolvedValue({ ok: true, value: { ...lesson, tests: [{ id: 1 }] } });
    expect(await lessonBar(params("second"))).toBeNull();
    publishedLesson.mockResolvedValue({ ok: true, value: { ...lesson, id: "not-a-uuid" } });
    expect(await lessonBar(params("second"))).toBeNull();
    publishedLesson.mockResolvedValue({ ok: true, value: { ...lesson, slug: "elsewhere" } });
    expect(await lessonBar(params("elsewhere"))).toBeNull();
  });
});

// The footer slot asks it (docs/spec/13-lesson-declutter-plan.md section 2.7).
// Like the bar's, the slot has no error boundary, so it never throws.
describe("[FR-SYS-03] lessonShown", () => {
  const params = (lessonSlug: string) => Promise.resolve({ course: "python", lesson: lessonSlug });

  it("is true for a lesson the workspace shows, so the slot draws no footer", async () => {
    expect(await lessonShown(params("second"))).toBe(true);
  });

  it("is false when no published lesson has the address, so the not-found page keeps the footer", async () => {
    publishedLesson.mockResolvedValue({ ok: true, value: null });
    expect(await lessonShown(params("none"))).toBe(false);
  });

  it("is false when the read fails, and leaves the error to the page", async () => {
    publishedLesson.mockResolvedValue({ ok: false });
    expect(await lessonShown(params("second"))).toBe(false);
    publishedLesson.mockResolvedValue({ ok: true, value: lesson });
    publishedCourse.mockResolvedValue({ ok: false });
    expect(await lessonShown(params("second"))).toBe(false);
  });

  it("is false, and does not throw, when the stored lesson is not one the workspace can show", async () => {
    publishedLesson.mockResolvedValue({ ok: true, value: { ...lesson, tests: [{ id: 1 }] } });
    expect(await lessonShown(params("second"))).toBe(false);
    publishedLesson.mockResolvedValue({ ok: true, value: { ...lesson, id: "not-a-uuid" } });
    expect(await lessonShown(params("second"))).toBe(false);
    publishedLesson.mockResolvedValue({ ok: true, value: { ...lesson, slug: "elsewhere" } });
    expect(await lessonShown(params("elsewhere"))).toBe(false);
  });
});
