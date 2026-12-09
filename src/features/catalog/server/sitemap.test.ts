import { beforeEach, describe, expect, it, vi } from "vitest";

// The sitemap and the indexing rules (FR-SEO-01): every public page, at the
// production address, with only published courses and their lessons.

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({ courses: { ok: true, value: [] } as unknown }));
vi.mock("@/content", () => ({ publishedCourses: () => Promise.resolve(state.courses) }));

const { catalogSitemap } = await import("./sitemap");
const { catalogRobots } = await import("../robots");

beforeEach(() => {
  state.courses = { ok: true, value: [] };
});

/** A sitemap entry: the English address, with both language addresses as alternates. */
const entry = (path: string) => ({
  url: `https://heapacademy.dev${path}`,
  alternates: {
    languages: {
      en: `https://heapacademy.dev${path}`,
      ar: `https://heapacademy.dev/ar${path === "/" ? "" : path}`,
    },
  },
});

/** A legal page: English canonical in both languages (ADR-0035), so no Arabic alternate. */
const legal = (path: string) => ({ url: `https://heapacademy.dev${path}` });

const lesson = (id: number, slug: string) => ({
  id: `5eed0000-0000-4000-8000-00000000000${id}`,
  slug,
});

// docs/spec/14-launch-gaps-plan.md sections 1.6 and 6: the entries now name
// both language addresses, apart from the legal pages (ADR-0035), and every
// published lesson of an open course is listed after its course.
describe("the sitemap [FR-SEO-01]", () => {
  it("[FR-CAT-01] lists the home page, the course list, each published course and its lessons, never an announced one", async () => {
    state.courses = {
      ok: true,
      value: [
        {
          slug: "python-basics",
          title: "Python basics",
          summary: "S",
          lessonCount: 2,
          soon: false,
          lessons: [lesson(1, "print-a-message"), lesson(2, "make-a-variable")],
        },
        {
          slug: "loops",
          title: "Loops",
          summary: "S",
          lessonCount: 1,
          soon: false,
          lessons: [lesson(3, "for-loops")],
        },
        // An announced course lists no lesson, even if one were handed over.
        {
          slug: "java",
          title: "Java",
          summary: "S",
          lessonCount: 1,
          soon: true,
          lessons: [lesson(4, "hello-java")],
        },
      ],
    };
    expect(await catalogSitemap()).toEqual([
      entry("/"),
      entry("/courses"),
      entry("/courses/python-basics"),
      entry("/learn/python-basics/print-a-message"),
      entry("/learn/python-basics/make-a-variable"),
      entry("/courses/loops"),
      entry("/learn/loops/for-loops"),
      legal("/privacy"),
      legal("/terms"),
    ]);
  });

  it("names the Arabic home page as /ar, and every other Arabic address under /ar", async () => {
    const [home, courses] = await catalogSitemap();
    expect(home?.alternates?.languages).toEqual({
      en: "https://heapacademy.dev/",
      ar: "https://heapacademy.dev/ar",
    });
    expect(courses?.alternates?.languages).toEqual({
      en: "https://heapacademy.dev/courses",
      ar: "https://heapacademy.dev/ar/courses",
    });
  });

  it("lists the fixed pages when nothing is published", async () => {
    expect(await catalogSitemap()).toEqual([
      entry("/"),
      entry("/courses"),
      legal("/privacy"),
      legal("/terms"),
    ]);
  });

  // docs/spec/15-leaderboard-and-frames-plan.md section 2.1.
  it("[FR-LDB-01] leaves out the leaderboard, in both languages", async () => {
    const urls = JSON.stringify(await catalogSitemap());
    expect(urls).not.toContain("leaderboard");
  });

  it("fails rather than answer a sitemap without the courses when they cannot be read", async () => {
    state.courses = { ok: false };
    await expect(catalogSitemap()).rejects.toThrow("sitemap");
  });
});

describe("the indexing rules [FR-SEO-01]", () => {
  it("lets crawlers read every page and names the sitemap", () => {
    // Pages left out of indexing say so in their own robots metadata. A
    // disallow here would stop a crawler from reading that, so only the API,
    // which has no pages, is disallowed.
    expect(catalogRobots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: "/api/" },
      sitemap: "https://heapacademy.dev/sitemap.xml",
    });
  });
});
