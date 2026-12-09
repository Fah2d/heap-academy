import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, type FakeDb } from "../../scripts/testing/fake-db";

// Published content for public pages (FR-ADM-11, docs/spec/02-architecture.md
// section 7.3): read with the session-less client, kept under one tag for at
// most a minute, and expired by an admin's change. A failed read is never
// kept and reaches the page as a failure.

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  db: null as unknown as FakeDb,
  cacheOptions: [] as unknown[],
  cacheKeys: [] as unknown[],
  updated: [] as string[],
}));

vi.mock("next/cache", () => ({
  unstable_cache: (read: (...args: unknown[]) => unknown, keys: unknown, options: unknown) => {
    state.cacheOptions.push(options);
    state.cacheKeys.push(keys);
    return read;
  },
  updateTag: (tag: string) => state.updated.push(tag),
}));
vi.mock("@/infrastructure/db/public-client", () => ({
  createPublicClient: () => state.db,
  publicDatabaseAddress: () => "http://127.0.0.1:54321",
}));
const logged = vi.hoisted(() => [] as unknown[]);
vi.mock("@/infrastructure/logging/logger", () => ({ log: (entry: unknown) => logged.push(entry) }));

const content = await import("./index");

/** A course's fields beside its texts, with no Arabic written. */
const ENGLISH_COURSE = {
  title_ar: null,
  summary_ar: null,
  track: "python",
  level: "beginner",
  status: "published",
  announced: false,
};

/** The course list's answer naming `slug`, read before a course page. */
function listed(slug: string) {
  return {
    data: [
      { slug, title: "Listed", summary: "S", ...ENGLISH_COURSE, chapters: [chapter(0, ["a"])] },
    ],
  };
}

/** A lesson's ID in these tests, from its one-letter slug. */
function lessonId(slug: string): string {
  return `00000000-0000-4000-8000-0000000001${slug.charCodeAt(0).toString(16)}`;
}

/** A chapter as the course list reads it, its lessons at positions 0, 1, ... */
function chapter(position: number, slugs: string[]) {
  return {
    position,
    lessons: slugs.map((slug, index) => ({ id: lessonId(slug), slug, position: index })),
  };
}

const ids = (...slugs: string[]) => slugs.map((slug) => ({ id: lessonId(slug), slug }));

beforeEach(() => {
  state.db = fakeDb();
  state.updated.length = 0;
  logged.length = 0;
});

describe("published content [FR-ADM-11]", () => {
  it("[NFR-I18N-04] is cached under its language's content tag for at most a minute", () => {
    const en = { tags: ["content:en"], revalidate: 60 };
    const ar = { tags: ["content:ar"], revalidate: 60 };
    // The leaderboard is the one cached reader that is not per language
    // (docs/spec/15-leaderboard-and-frames-plan.md section 1.3).
    const leaderboard = { tags: ["leaderboard"], revalidate: 60 };
    expect(state.cacheOptions).toEqual([en, ar, en, ar, en, ar, leaderboard]);
  });

  // An answer cached by an earlier build, in the old shape, must not be read
  // as the new one: the readers' key parts carry the shape's version. An
  // answer in one language must not serve the other: they carry the language.
  it("[FR-CAT-02] [NFR-I18N-04] keys the answers by the version of their shape and by language", () => {
    expect(state.cacheKeys).toEqual([
      ["published-courses-4-en"],
      ["published-courses-4-ar"],
      ["published-course-3-en"],
      ["published-course-3-ar"],
      ["published-lesson-3-en"],
      ["published-lesson-3-ar"],
      ["leaderboard-1"],
    ]);
  });

  it("lists published courses in order with their published lesson counts", async () => {
    state.db.answer({
      data: [
        {
          slug: "one",
          title: "One",
          summary: "S1",
          ...ENGLISH_COURSE,
          chapters: [chapter(0, ["a", "b"])],
        },
        {
          slug: "three",
          title: "Three",
          summary: "S3",
          ...ENGLISH_COURSE,
          chapters: [chapter(0, ["c"])],
        },
      ],
    });
    expect(await content.publishedCourses("en")).toEqual({
      ok: true,
      value: [
        {
          slug: "one",
          title: "One",
          summary: "S1",
          lang: "en",
          track: "python",
          level: "beginner",
          soon: false,
          lessonCount: 2,
          lessons: ids("a", "b"),
        },
        {
          slug: "three",
          title: "Three",
          summary: "S3",
          lang: "en",
          track: "python",
          level: "beginner",
          soon: false,
          lessonCount: 1,
          lessons: ids("c"),
        },
      ],
    });
    expect(state.db.calls[0]?.chain).toEqual([
      [
        "select",
        [
          "slug, title, title_ar, summary, summary_ar, track, level, status, announced, chapters(position, lessons(id, slug, position))",
        ],
      ],
      ["or", ["status.eq.published,and(status.eq.draft,announced.is.true)"]],
      ["order", ["position"]],
      ["order", ["title"]],
    ]);
  });

  it("[FR-CAT-02] lists a course's lessons in course order, across chapters", async () => {
    const second = chapter(1, ["c"]);
    const first = chapter(0, ["a", "b"]);
    state.db.answer({
      data: [
        {
          slug: "one",
          title: "One",
          summary: "S1",
          ...ENGLISH_COURSE,
          chapters: [second, { ...first, lessons: [...first.lessons].reverse() }],
        },
      ],
    });
    const result = await content.publishedCourses("en");
    expect(result.ok && result.value[0]?.lessons).toEqual(ids("a", "b", "c"));
  });

  it("puts a course's chapters and lessons in their positions", async () => {
    state.db.answer(listed("one"), {
      data: {
        slug: "one",
        title: "One",
        summary: "S",
        outcomes: ["Print"],
        ...ENGLISH_COURSE,
        outcomes_ar: null,
        chapters: [
          {
            id: "00000000-0000-4000-8000-000000000d02",
            title: "Second",
            title_ar: null,
            summary_ar: null,
            summary: "",
            position: 1,
            lessons: [
              {
                id: lessonId("c"),
                slug: "c",
                title: "C",
                title_ar: null,
                instructions_md_ar: null,
                xp: 10,
                position: 0,
              },
            ],
          },
          {
            id: "00000000-0000-4000-8000-000000000d01",
            title: "First",
            title_ar: null,
            summary_ar: null,
            summary: "",
            position: 0,
            lessons: [
              {
                id: lessonId("b"),
                slug: "b",
                title: "B",
                title_ar: null,
                instructions_md_ar: null,
                xp: 20,
                position: 1,
              },
              {
                id: lessonId("a"),
                slug: "a",
                title: "A",
                title_ar: null,
                instructions_md_ar: null,
                xp: 10,
                position: 0,
              },
            ],
          },
        ],
      },
    });
    const result = await content.publishedCourse("one", "en");
    expect(result.ok && result.value?.chapters.map((chapter) => chapter.title)).toEqual([
      "First",
      "Second",
    ]);
    expect(result.ok && result.value?.chapters[0]?.lessons).toEqual([
      { id: lessonId("a"), slug: "a", title: "A", lang: "en", xp: 10 },
      { id: lessonId("b"), slug: "b", title: "B", lang: "en", xp: 20 },
    ]);
    expect(state.db.calls[1]?.chain).toContainEqual(["eq", ["slug", "one"]]);
  });

  it("[FR-CAT-04] leaves out a course with no published lesson", async () => {
    state.db.answer({
      data: [
        {
          slug: "empty",
          title: "Empty",
          summary: "S0",
          ...ENGLISH_COURSE,
          chapters: [chapter(0, [])],
        },
        { slug: "none", title: "None", summary: "S2", ...ENGLISH_COURSE, chapters: [] },
        {
          slug: "one",
          title: "One",
          summary: "S1",
          ...ENGLISH_COURSE,
          chapters: [chapter(0, ["a"])],
        },
      ],
    });
    expect(await content.publishedCourses("en")).toEqual({
      ok: true,
      value: [
        {
          slug: "one",
          title: "One",
          summary: "S1",
          lang: "en",
          track: "python",
          level: "beginner",
          soon: false,
          lessonCount: 1,
          lessons: ids("a"),
        },
      ],
    });
  });

  it("[FR-CAT-04] answers null for a published course with no published lesson", async () => {
    state.db.answer(listed("empty"), {
      data: {
        slug: "empty",
        title: "Empty",
        summary: "S",
        outcomes: [],
        ...ENGLISH_COURSE,
        outcomes_ar: null,
        chapters: [
          {
            id: "00000000-0000-4000-8000-000000000d01",
            title: "First",
            title_ar: null,
            summary_ar: null,
            summary: "",
            position: 0,
            lessons: [],
          },
        ],
      },
    });
    expect(await content.publishedCourse("empty", "en")).toEqual({ ok: true, value: null });
  });

  it("[FR-CRS-01] leaves out a chapter with no published lesson", async () => {
    state.db.answer(listed("one"), {
      data: {
        slug: "one",
        title: "One",
        summary: "S",
        outcomes: [],
        ...ENGLISH_COURSE,
        outcomes_ar: null,
        chapters: [
          {
            id: "00000000-0000-4000-8000-000000000d01",
            title: "Drafts only",
            title_ar: null,
            summary_ar: null,
            summary: "",
            position: 0,
            lessons: [],
          },
          {
            id: "00000000-0000-4000-8000-000000000d02",
            title: "Ready",
            title_ar: null,
            summary_ar: null,
            summary: "",
            position: 1,
            lessons: [
              {
                id: lessonId("a"),
                slug: "a",
                title: "A",
                title_ar: null,
                instructions_md_ar: null,
                xp: 10,
                position: 0,
              },
            ],
          },
        ],
      },
    });
    const result = await content.publishedCourse("one", "en");
    expect(result.ok && result.value?.chapters.map((chapter) => chapter.title)).toEqual(["Ready"]);
  });

  it("answers null for a listed course whose own read finds nothing", async () => {
    state.db.answer(listed("draft-course"), { data: null });
    expect(await content.publishedCourse("draft-course", "en")).toEqual({ ok: true, value: null });
  });

  it("[T-14] answers a well-formed address missing from the course list with no course query", async () => {
    state.db.answer(listed("one"));
    expect(await content.publishedCourse("made-up-course", "en")).toEqual({
      ok: true,
      value: null,
    });
    expect(state.db.calls).toHaveLength(1);
    expect(state.db.calls[0]?.chain).not.toContainEqual(["eq", ["slug", "made-up-course"]]);
  });

  it("[FR-CAT-01] lists announced courses after the published ones, marked soon, in both languages", async () => {
    const announced = (slug: string, title: string, titleAr: string) => ({
      slug,
      title,
      summary: `${title} soon.`,
      ...ENGLISH_COURSE,
      title_ar: titleAr,
      summary_ar: `${titleAr} قريبًا.`,
      track: slug,
      status: "draft",
      announced: true,
      // Row level security hides an announced course's chapters; were any
      // read, none would count.
      chapters: [chapter(0, ["z"])],
    });
    const rows = [
      announced("machine-learning", "Machine Learning", "تعلّم الآلة"),
      {
        slug: "one",
        title: "One",
        summary: "S1",
        ...ENGLISH_COURSE,
        chapters: [chapter(0, ["a"])],
      },
      announced("java", "Java", "Java"),
    ];
    state.db.answer({ data: rows }, { data: rows });
    const soon = (slug: string, title: string, summary: string, lang: "en" | "ar") => ({
      slug,
      title,
      summary,
      lang,
      track: slug,
      level: "beginner",
      soon: true,
      lessonCount: 0,
      lessons: [],
    });
    const english = await content.publishedCourses("en");
    expect(english.ok && english.value.map((course) => [course.slug, course.soon])).toEqual([
      ["one", false],
      ["machine-learning", true],
      ["java", true],
    ]);
    expect(english.ok && english.value.slice(1)).toEqual([
      soon("machine-learning", "Machine Learning", "Machine Learning soon.", "en"),
      soon("java", "Java", "Java soon.", "en"),
    ]);
    const arabic = await content.publishedCourses("ar");
    expect(arabic.ok && arabic.value.slice(1)).toEqual([
      soon("machine-learning", "تعلّم الآلة", "تعلّم الآلة قريبًا.", "ar"),
      soon("java", "Java", "Java قريبًا.", "ar"),
    ]);
  });

  it("[FR-CAT-04] leaves a draft out of the course list unless it is announced", async () => {
    state.db.answer({
      data: [
        {
          slug: "draft",
          title: "Draft",
          summary: "S",
          ...ENGLISH_COURSE,
          status: "draft",
          announced: false,
          chapters: [chapter(0, ["a"])],
        },
      ],
    });
    expect(await content.publishedCourses("en")).toEqual({ ok: true, value: [] });
  });

  it("[FR-CAT-01] [T-14] answers an announced course's address with not-found and no course query", async () => {
    state.db.answer({
      data: [
        {
          slug: "java",
          title: "Java",
          summary: "S",
          ...ENGLISH_COURSE,
          track: "java",
          status: "draft",
          announced: true,
          chapters: [],
        },
      ],
    });
    expect(await content.publishedCourse("java", "en")).toEqual({ ok: true, value: null });
    expect(state.db.calls).toHaveLength(1);
  });

  it("[FR-CAT-01] reads a course page only for a published course", async () => {
    state.db.answer(listed("one"), { data: null });
    expect(await content.publishedCourse("one", "en")).toEqual({ ok: true, value: null });
    expect(state.db.calls[1]?.chain).toContainEqual(["eq", ["status", "published"]]);
  });

  it("answers a failure for a course page when the course list cannot be read", async () => {
    state.db.answer({ error: { code: "57014" } });
    expect(await content.publishedCourse("one", "en")).toEqual({ ok: false });
    expect(state.db.calls).toHaveLength(1);
  });

  it("turns a database error or an unexpected shape into a failure", async () => {
    state.db.answer({ error: { code: "57014" } });
    expect(await content.publishedCourses("en")).toEqual({ ok: false });
    state.db.answer({ data: [{ slug: 1 }] });
    expect(await content.publishedCourses("en")).toEqual({ ok: false });
    // Each failure is logged, with no detail a visitor chose.
    expect(logged).toEqual([
      {
        level: "error",
        requestId: "none",
        route: "GET /content/published-courses",
        outcome: "content-read-failed",
      },
      {
        level: "error",
        requestId: "none",
        route: "GET /content/published-courses",
        outcome: "content-read-failed",
      },
    ]);
  });

  it.each(["", "Not-A-Slug", "a/../b", "x".repeat(61), "ada@example.com"])(
    "[T-25] answers the address %j with no query, as no course",
    async (slug) => {
      expect(await content.publishedCourse(slug, "en")).toEqual({ ok: true, value: null });
      expect(state.db.calls).toHaveLength(0);
    },
  );

  const lessonData = {
    id: "00000000-0000-4000-8000-00000000a001",
    slug: "printing",
    title: "Printing",
    xp: 10,
    instructions_md: "Print **hello**.",
    hints: ["Use print."],
    starter_code: "# Write here\n",
    tests: [{ id: "t1", name: "Says hello" }],
    courses: { slug: "python-basics", title: "Python basics", title_ar: null, summary_ar: null },
    title_ar: null,
    instructions_md_ar: null,
    hints_ar: null,
  };

  it("[FR-WSP-02] reads one published lesson by its course's address and its own", async () => {
    state.db.answer({ data: lessonData });
    expect(await content.publishedLesson("python-basics", "printing", "en")).toEqual({
      ok: true,
      value: {
        id: lessonData.id,
        slug: "printing",
        title: "Printing",
        lang: "en",
        hasTranslation: true,
        xp: 10,
        instructionsMarkdown: "Print **hello**.",
        hints: [{ text: "Use print.", lang: "en" }],
        starterCode: "# Write here\n",
        tests: [{ id: "t1", name: "Says hello" }],
        testLanguages: { t1: { name: "en", hint: "en" } },
        course: { slug: "python-basics", title: "Python basics", lang: "en" },
      },
    });
    expect(state.db.calls[0]?.target).toBe("lessons");
    expect(state.db.calls[0]?.chain).toEqual([
      [
        "select",
        [
          "id, slug, title, title_ar, xp, instructions_md, instructions_md_ar, hints, hints_ar, starter_code, tests, courses!inner(slug, title, title_ar, summary_ar)",
        ],
      ],
      ["eq", ["slug", "printing"]],
      ["eq", ["courses.slug", "python-basics"]],
      ["eq", ["courses.status", "published"]],
      ["maybeSingle", []],
    ]);
  });

  it("[T-21] never asks for a solution or a wrong answer", async () => {
    state.db.answer({ data: lessonData });
    await content.publishedLesson("python-basics", "printing", "en");
    const asked = JSON.stringify(state.db.calls);
    expect(asked).not.toContain("solution");
    expect(asked).not.toContain("wrong_answers");
  });

  it("answers null for a lesson that is not published, and fails on an unexpected shape", async () => {
    state.db.answer({ data: null });
    expect(await content.publishedLesson("python-basics", "draft", "en")).toEqual({
      ok: true,
      value: null,
    });
    state.db.answer({ data: { ...lessonData, hints: "not a list" } });
    expect(await content.publishedLesson("python-basics", "printing", "en")).toEqual({ ok: false });
    expect(logged).toEqual([
      {
        level: "error",
        requestId: "none",
        route: "GET /content/published-lesson",
        outcome: "content-read-failed",
      },
    ]);
  });

  it.each([
    ["Not-A-Slug", "printing"],
    ["python-basics", "a/../b"],
    ["python-basics", "x".repeat(61)],
    ["", ""],
  ])(
    "[T-25] answers the addresses %j and %j with no query, as no lesson",
    async (course, lesson) => {
      expect(await content.publishedLesson(course, lesson, "en")).toEqual({
        ok: true,
        value: null,
      });
      expect(state.db.calls).toHaveLength(0);
    },
  );

  it("[NFR-I18N-04] expires both languages' tags when an admin changes content", () => {
    content.contentChanged();
    expect(state.updated).toEqual(["content:en", "content:ar"]);
  });

  const arabicLesson = {
    ...lessonData,
    title_ar: "الطباعة",
    instructions_md_ar: "اطبع **مرحبا**.",
    hints: ["Use print.", "Use quotes."],
    hints_ar: ["استخدم print."],
    tests: [{ id: "t1", name: "Says hello", name_ar: "يقول مرحبا", hint: "Check it", hint_ar: "" }],
    courses: { ...lessonData.courses, title_ar: "أساسيات Python", summary_ar: "ملخص." },
  };

  it("[NFR-I18N-04] reads a lesson in Arabic, each hint and test text falling back to English one by one", async () => {
    state.db.answer({ data: arabicLesson });
    const result = await content.publishedLesson("python-basics", "printing", "ar");
    expect(result).toEqual({
      ok: true,
      value: {
        id: lessonData.id,
        slug: "printing",
        title: "الطباعة",
        lang: "ar",
        hasTranslation: true,
        xp: 10,
        instructionsMarkdown: "اطبع **مرحبا**.",
        hints: [
          { text: "استخدم print.", lang: "ar" },
          { text: "Use quotes.", lang: "en" },
        ],
        starterCode: "# Write here\n",
        tests: [{ id: "t1", name: "يقول مرحبا", hint: "Check it" }],
        testLanguages: { t1: { name: "ar", hint: "en" } },
        course: { slug: "python-basics", title: "أساسيات Python", lang: "ar" },
      },
    });
  });

  it("[NFR-I18N-04] reads the same lesson in English on an English page, with no Arabic field left", async () => {
    state.db.answer({ data: arabicLesson });
    const result = await content.publishedLesson("python-basics", "printing", "en");
    expect(result.ok && result.value).toMatchObject({
      title: "Printing",
      lang: "en",
      hasTranslation: true,
      instructionsMarkdown: "Print **hello**.",
      hints: [
        { text: "Use print.", lang: "en" },
        { text: "Use quotes.", lang: "en" },
      ],
      tests: [{ id: "t1", name: "Says hello", hint: "Check it" }],
      testLanguages: { t1: { name: "en", hint: "en" } },
      course: { title: "Python basics", lang: "en" },
    });
    expect(JSON.stringify(result)).not.toContain("_ar");
  });

  it("[NFR-I18N-04] reads a lesson with partial Arabic in English on an Arabic page, and says it has no translation", async () => {
    state.db.answer({ data: { ...arabicLesson, instructions_md_ar: null } });
    const result = await content.publishedLesson("python-basics", "printing", "ar");
    expect(result.ok && result.value).toMatchObject({
      title: "Printing",
      lang: "en",
      hasTranslation: false,
      instructionsMarkdown: "Print **hello**.",
      hints: [
        { text: "Use print.", lang: "en" },
        { text: "Use quotes.", lang: "en" },
      ],
      tests: [{ id: "t1", name: "Says hello", hint: "Check it" }],
      testLanguages: { t1: { name: "en", hint: "en" } },
    });
    expect(JSON.stringify(result)).not.toContain("_ar");
  });

  it("[NFR-I18N-04] lists courses in Arabic where the title and summary are written, in English where not", async () => {
    state.db.answer({
      data: [
        {
          slug: "one",
          title: "One",
          summary: "S1",
          ...ENGLISH_COURSE,
          title_ar: "واحد",
          summary_ar: "م١",
          chapters: [chapter(0, ["a"])],
        },
        {
          slug: "two",
          title: "Two",
          summary: "S2",
          ...ENGLISH_COURSE,
          title_ar: "اثنان",
          chapters: [chapter(0, ["b"])],
        },
      ],
    });
    const result = await content.publishedCourses("ar");
    expect(
      result.ok && result.value.map(({ title, summary, lang }) => ({ title, summary, lang })),
    ).toEqual([
      { title: "واحد", summary: "م١", lang: "ar" },
      { title: "Two", summary: "S2", lang: "en" },
    ]);
  });

  it("[NFR-I18N-04] reads a course page in Arabic: outcomes one by one, chapters and lessons each by their own Arabic", async () => {
    state.db.answer(listed("one"), {
      data: {
        slug: "one",
        title: "One",
        summary: "S",
        outcomes: ["Print", "Read"],
        ...ENGLISH_COURSE,
        title_ar: "واحد",
        summary_ar: "ملخص",
        outcomes_ar: ["اطبع", ""],
        chapters: [
          {
            id: "00000000-0000-4000-8000-000000000d01",
            title: "First",
            title_ar: "الأول",
            summary: "",
            summary_ar: null,
            position: 0,
            lessons: [
              {
                id: lessonId("a"),
                slug: "a",
                title: "A",
                title_ar: "أ",
                instructions_md_ar: "نص",
                xp: 10,
                position: 0,
              },
              {
                id: lessonId("b"),
                slug: "b",
                title: "B",
                title_ar: "ب",
                instructions_md_ar: null,
                xp: 10,
                position: 1,
              },
            ],
          },
          {
            id: "00000000-0000-4000-8000-000000000d02",
            title: "Second",
            title_ar: "الثاني",
            summary: "Has a summary",
            summary_ar: null,
            position: 1,
            lessons: [
              {
                id: lessonId("c"),
                slug: "c",
                title: "C",
                title_ar: null,
                instructions_md_ar: null,
                xp: 10,
                position: 0,
              },
            ],
          },
        ],
      },
    });
    const result = await content.publishedCourse("one", "ar");
    expect(result.ok && result.value).toMatchObject({
      title: "واحد",
      summary: "ملخص",
      lang: "ar",
      track: "python",
      level: "beginner",
      outcomes: [
        { text: "اطبع", lang: "ar" },
        { text: "Read", lang: "en" },
      ],
      chapters: [
        {
          title: "الأول",
          lang: "ar",
          lessons: [
            { slug: "a", title: "أ", lang: "ar" },
            { slug: "b", title: "B", lang: "en" },
          ],
        },
        {
          title: "Second",
          summary: "Has a summary",
          lang: "en",
          lessons: [{ slug: "c", title: "C", lang: "en" }],
        },
      ],
    });
  });
});
