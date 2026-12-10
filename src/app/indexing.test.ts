import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { Metadata } from "next";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { catalogs } from "@/messages/testing";

// Which pages a search engine may index (FR-SEO-01; WP-5.1 "Done when": sign-in,
// profile, and admin pages are excluded from indexing). The table is
// docs/spec/03-experience.md section 3. Every production page under src/app
// must be in it, so a new page cannot ship without a decision.

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: () => Promise.resolve() }));
// The shell's fonts are built by Next.js; the not-found page imports them.
vi.mock("next/font/local", () => ({ default: () => ({ className: "", variable: "" }) }));
// The words of the page's language, as next-intl's server functions give
// them; English unless a test sets the Arabic page.
vi.mock("next-intl/server", async () => {
  const { serverMessages } = await import("@/messages/testing");
  return serverMessages(() => state.locale);
});

const state = vi.hoisted(() => ({
  decision: "allow" as "not_found" | "setup" | "verify" | "allow",
  locale: "en" as "en" | "ar",
  instructions: "Print a line.",
}));

// The admin door's decision, without a session or a database.
vi.mock("@/features/admin/server/gate", () => ({
  adminGateDecision: () => Promise.resolve(state.decision),
  requireAdminStage: () => Promise.resolve(),
  requireAdminList: () => Promise.resolve(),
}));

const PUBLISHED_COURSE = {
  slug: "python-basics",
  title: "Python basics",
  summary: "Print, names and numbers.",
  outcomes: [],
  chapters: [
    {
      id: "8d0f3a52-6f0e-4a57-9a54-4b1e2c3d4e5f",
      title: "First steps",
      summary: "",
      lessons: [{ slug: "hello", title: "Say hello" }],
    },
  ],
};

const PUBLISHED_LESSON = {
  id: "5a1c7e2d-0b3f-4c6a-8d9e-1f2a3b4c5d6e",
  slug: "hello",
  title: "Say hello",
  xp: 10,
  instructionsMarkdown: "Print a line.",
  hints: [],
  starterCode: "",
  tests: [
    {
      id: "prints-hello",
      name: "Prints hello",
      stdin: "",
      afterCode: "",
      expected: "Hello",
      match: "normalized",
      hint: "",
    },
  ],
  course: { slug: "python-basics", title: "Python basics" },
};

// Content that reads, so an indexed page answers as it does with a database.
vi.mock("@/content", () => ({
  publishedLesson: () =>
    Promise.resolve({
      ok: true,
      value: { ...PUBLISHED_LESSON, instructionsMarkdown: state.instructions },
    }),
  publishedCourses: () =>
    Promise.resolve({
      ok: true,
      value: [{ slug: "python-basics", title: "Python basics", summary: "", lessonCount: 1 }],
    }),
  publishedCourse: () => Promise.resolve({ ok: true, value: PUBLISHED_COURSE }),
}));

const APP = import.meta.dirname;

// docs/spec/03-experience.md section 3. `/admin/courses/new` is not a row of
// its own there; it is part of the admin dashboard, which is not indexed.
const INDEXED = new Set([
  "/",
  "/courses",
  "/courses/[course]",
  "/learn/[course]/[lesson]",
  "/privacy",
  "/terms",
]);
const NOT_INDEXED = new Set([
  "/sign-in",
  "/profile",
  // docs/spec/15-leaderboard-and-frames-plan.md section 2.1: it names learners.
  "/leaderboard",
  "/admin",
  "/admin/courses/new",
  "/admin/courses/[id]",
  "/admin/lessons/[id]",
  "/admin/learners",
  "/admin/lessons/[id]/preview",
  "/admin/setup",
  "/admin/verify",
]);

// The production build's page extensions, as `pageExtensions` in
// src/infrastructure/env/page-extensions.ts returns them for production.
const BUILD_PAGE_EXTENSIONS = ["tsx", "ts", "jsx", "js"];

/** A production page file. A `.dev.tsx` page is not in the build. */
function isPageFile(name: string): boolean {
  return BUILD_PAGE_EXTENSIONS.some((extension) => name === `page.${extension}`);
}

/** Every production page's route, with its file relative to src/app. */
function pageFiles(directory: string): Map<string, string> {
  const pages = new Map<string, string>();
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    // A slot such as `@bar` is not an address: its pages render inside the
    // pages here, which carry the metadata, and it exports none of its own.
    if (entry.isDirectory() && entry.name.startsWith("@")) continue;
    if (entry.isDirectory()) {
      for (const [route, file] of pageFiles(path)) pages.set(route, file);
    } else if (isPageFile(entry.name)) {
      // The locale segment is not part of the address: English pages are
      // served unprefixed, and the same page answers under /ar (ADR-0035).
      // Nor is a route group such as `(dashboard)`.
      const folder = relative(APP, directory)
        .split(sep)
        .filter((part) => part !== "[locale]" && !/^\(.+\)$/.test(part))
        .join(sep);
      pages.set(folder === "" ? "/" : `/${folder.split(sep).join("/")}`, relative(APP, path));
    }
  }
  return pages;
}

const PAGES = pageFiles(APP);

type PageModule = {
  metadata?: Metadata;
  generateMetadata?: (props: { params: Promise<Record<string, string>> }) => Promise<Metadata>;
};

// One fixed import per page, because the import rule refuses a computed one.
// A new page without a line here fails the test below.
const LOADERS: Record<string, () => Promise<unknown>> = {
  "/": () => import("./[locale]/page"),
  "/courses": () => import("./[locale]/courses/page"),
  "/courses/[course]": () => import("./[locale]/courses/[course]/page"),
  "/learn/[course]/[lesson]": () => import("./[locale]/learn/[course]/[lesson]/page"),
  "/privacy": () => import("./[locale]/privacy/page"),
  "/terms": () => import("./[locale]/terms/page"),
  "/sign-in": () => import("./[locale]/sign-in/page"),
  "/profile": () => import("./[locale]/profile/page"),
  "/leaderboard": () => import("./[locale]/leaderboard/page"),
  "/admin": () => import("./admin/(dashboard)/(content)/page"),
  "/admin/courses/new": () => import("./admin/(dashboard)/(content)/courses/new/page"),
  "/admin/courses/[id]": () => import("./admin/(dashboard)/(content)/courses/[id]/page"),
  "/admin/lessons/[id]": () => import("./admin/(dashboard)/(content)/lessons/[id]/page"),
  "/admin/learners": () => import("./admin/(dashboard)/learners/page"),
  "/admin/lessons/[id]/preview": () => import("./admin/lessons/[id]/preview/page"),
  "/admin/setup": () => import("./admin/setup/page"),
  "/admin/verify": () => import("./admin/verify/page"),
};

async function metadataOf(route: string): Promise<Metadata> {
  const load = LOADERS[route];
  if (load === undefined) throw new Error(`no import for the page ${route}`);
  const page = (await load()) as PageModule;
  if (page.generateMetadata !== undefined) {
    return page.generateMetadata({
      params: Promise.resolve({ course: "python-basics", lesson: "hello", id: "1" }),
    });
  }
  return page.metadata ?? {};
}

function isIndexed(metadata: Metadata): boolean {
  const robots = metadata.robots;
  if (robots === null || robots === undefined) return true;
  if (typeof robots === "string") return !/noindex/.test(robots);
  return robots.index !== false;
}

describe("[FR-SEO-01] which pages are indexed", () => {
  beforeEach(() => {
    state.decision = "allow";
    state.locale = "en";
  });

  const routes = [...PAGES.keys()];

  it("counts every page extension of the build as a page, and no development page", () => {
    expect(["page.tsx", "page.ts", "page.jsx", "page.js"].filter(isPageFile)).toHaveLength(4);
    expect(["page.dev.tsx", "page.test.tsx", "layout.tsx", "apage.tsx"].filter(isPageFile)).toEqual(
      [],
    );
  });

  it("finds the pages of the build", () => {
    expect(routes).toContain("/");
    expect(routes).toContain("/sign-in");
    expect(routes.some((route) => route.startsWith("/dev"))).toBe(false);
  });

  it.each(routes)("%s has a row in the indexing table", (route) => {
    expect(INDEXED.has(route) || NOT_INDEXED.has(route), route).toBe(true);
  });

  it.each([...NOT_INDEXED])("%s asks not to be indexed", async (route) => {
    expect(isIndexed(await metadataOf(route))).toBe(false);
  });

  it.each([...NOT_INDEXED].filter((route) => route.startsWith("/admin")))(
    "%s asks not to be indexed at every stage of the admin door",
    async (route) => {
      for (const decision of ["not_found", "setup", "verify"] as const) {
        state.decision = decision;
        expect(isIndexed(await metadataOf(route)), decision).toBe(false);
      }
    },
  );

  it.each([...INDEXED])("%s may be indexed when its content reads", async (route) => {
    expect(isIndexed(await metadataOf(route))).toBe(true);
  });

  it("/leaderboard asks not to be indexed on the Arabic page too, with its own title and description", async () => {
    for (const locale of ["en", "ar"] as const) {
      state.locale = locale;
      const metadata = await metadataOf("/leaderboard");
      expect(isIndexed(metadata), locale).toBe(false);
      expect(metadata.title).toBe(catalogs[locale].leaderboard.title);
      expect(metadata.description).toBe(catalogs[locale].leaderboard.description);
    }
  });

  it("the not-found page asks not to be indexed", async () => {
    const page = (await import("./not-found")) as PageModule;
    const metadata = await page.generateMetadata?.({ params: Promise.resolve({}) });
    expect(metadata).toBeDefined();
    expect(isIndexed(metadata ?? {})).toBe(false);
  });
});

// docs/spec/14-launch-gaps-plan.md section 1.4: every public page, in both
// languages, carries the social preview tags built from its own title,
// description and canonical address; the pages that are not indexed carry
// none (they get the icons alone, from the src/app icon files).
describe("[FR-SEO-01] the social preview tags", () => {
  beforeEach(() => {
    state.decision = "allow";
    state.locale = "en";
    state.instructions = "Print a line.";
  });

  type Loose = Record<string, unknown>;
  const loose = (value: unknown) => (value ?? {}) as Loose;

  /** The title as the document shows it: a plain title takes the site's template. */
  function documentTitle(metadata: Metadata, locale: "en" | "ar"): string {
    const title = metadata.title;
    if (typeof title === "string")
      return catalogs[locale].shell.titleTemplate.replace("%s", () => title);
    const absolute = loose(title)["absolute"];
    if (typeof absolute !== "string") throw new Error("a public page's title is a string");
    return absolute;
  }

  const cases = [...INDEXED].flatMap((route) =>
    (["en", "ar"] as const).map((locale) => [route, locale] as const),
  );

  it.each(cases)("%s in %s carries every tag, from its own values", async (route, locale) => {
    state.locale = locale;
    const metadata = await metadataOf(route);
    const og = loose(metadata.openGraph);
    const twitter = loose(metadata.twitter);
    const canonical = loose(metadata.alternates)["canonical"];
    const imageAlt = catalogs[locale].catalog.home.title;

    expect(typeof metadata.description).toBe("string");
    expect(metadata.description).not.toBe("");
    expect(og["title"]).toBe(documentTitle(metadata, locale));
    expect(og["description"]).toBe(metadata.description);
    expect(typeof canonical).toBe("string");
    expect(og["url"]).toBe(canonical);
    expect(og["siteName"]).toBe("Heap Academy");
    expect(og["type"]).toBe("website");
    expect(og["locale"]).toBe(locale === "ar" ? "ar_SA" : "en_US");
    expect(og["alternateLocale"]).toBe(locale === "ar" ? "en_US" : "ar_SA");
    expect(og["images"]).toEqual([
      { url: "/opengraph-image.png", type: "image/png", width: 1200, height: 630, alt: imageAlt },
    ]);
    expect(twitter["card"]).toBe("summary_large_image");
    expect(twitter["title"]).toBe(og["title"]);
    expect(twitter["description"]).toBe(metadata.description);
    expect(twitter["images"]).toEqual([
      { url: "/twitter-image.png", width: 1200, height: 630, alt: imageAlt },
    ]);
  });

  it("resolves every relative address against the production origin", async () => {
    const layout = (await import("./layout")) as PageModule;
    const metadata = await layout.generateMetadata?.({ params: Promise.resolve({}) });
    expect(String(metadata?.metadataBase)).toBe("https://heapacademy.dev/");
  });

  it("gives a lesson page the first paragraph of its instructions as its description", async () => {
    state.instructions = "## Say hello\n\n`print()` shows **one** line.\n\nMore.";
    expect((await metadataOf("/learn/[course]/[lesson]")).description).toBe(
      "print() shows one line.",
    );
  });

  it("falls back to the lesson's message when its instructions start with no paragraph", async () => {
    state.instructions = '```python\nprint("Hello")\n```';
    expect((await metadataOf("/learn/[course]/[lesson]")).description).toBe(
      "Say hello: a short Python lesson in Python basics, with an editor and tests in your browser.",
    );
    state.locale = "ar";
    expect((await metadataOf("/learn/[course]/[lesson]")).description).toBe(
      "Say hello: درس Python قصير من Python basics، تكتب كوده وتختبره في متصفحك.",
    );
  });

  it.each([...NOT_INDEXED])("%s carries no social preview tag", async (route) => {
    for (const locale of ["en", "ar"] as const) {
      state.locale = locale;
      const metadata = await metadataOf(route);
      expect(metadata.openGraph, `${route} ${locale}`).toBeUndefined();
      expect(metadata.twitter, `${route} ${locale}`).toBeUndefined();
    }
  });

  it("the not-found page carries no social preview tag", async () => {
    const page = (await import("./not-found")) as PageModule;
    const metadata = (await page.generateMetadata?.({ params: Promise.resolve({}) })) ?? {};
    expect(metadata.openGraph).toBeUndefined();
    expect(metadata.twitter).toBeUndefined();
  });
});
