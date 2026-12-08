// @vitest-environment jsdom
import { cleanup, render as renderInPage, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as Navigation from "next/navigation";
import { catalogGallery } from "@/messages/gallery";
import { catalogs, MessagesProvider, translator } from "@/messages/testing";

// The home page, the course list and the course page (WP-5.1;
// docs/spec/03-experience.md sections 5.1 to 5.3), rendered from what
// `src/content` answers.

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: () => Promise.resolve() }));
vi.mock("next-intl/server", async () => {
  const { serverMessages } = await import("@/messages/testing");
  return serverMessages();
});

const { catalog: words, shell, system } = catalogs.en;
const { common: catalogCommon, courseList, coursePage, home } = words;
const t = translator();

/** A page inside the messages its components read. */
function render(ui: ReactElement) {
  return renderInPage(ui, { wrapper: MessagesProvider });
}

/** The same page in Arabic, as it is drawn under /ar. */
function renderArabic(ui: ReactElement) {
  return renderInPage(<MessagesProvider locale="ar">{ui}</MessagesProvider>);
}

const arabic = catalogs.ar.catalog;

const NOT_FOUND = "NEXT_NOT_FOUND";
const CONTENT_UNAVAILABLE = /could not be read/;
// The rest of the module stays real: next-intl's navigation is built from it.
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof Navigation>()),
  notFound: () => {
    throw new Error(NOT_FOUND);
  },
  usePathname: () => state.pathname,
}));

const state = vi.hoisted(() => ({
  pathname: "/",
  /** What the device answers; undefined until it has answered. */
  completed: undefined as ReadonlySet<string> | undefined,
  courses: { ok: true, value: [] } as unknown,
  course: { ok: true, value: null } as unknown,
  courseCalls: [] as string[],
}));

vi.mock("@/content", () => ({
  publishedCourses: () => Promise.resolve(state.courses),
  publishedCourse: (slug: string) => {
    state.courseCalls.push(slug);
    return Promise.resolve(state.course);
  },
}));

vi.mock("@/features/progress", () => ({ useDeviceCompletions: () => state.completed }));
vi.mock("@/infrastructure/http/nonce", () => ({ requestNonce: () => Promise.resolve("nonce") }));
// The home page takes the links out from the shell's index
// (docs/spec/14-launch-gaps-plan.md section 3.1), which also loads the
// site's fonts: only the Next.js compiler can, so the loader is a stand-in.
vi.mock("next/font/local", () => ({ default: () => ({ variable: "", className: "" }) }));

const { HomePage, HomeView } = await import("./components/home-page");
const { CourseListPage } = await import("./components/course-list-page");
const { CoursePage } = await import("./components/course-page");
const { CoursesNavLink } = await import("./components/courses-nav-link");
const { CatalogStateGallery } = await import("./components/catalog-state-gallery");
const { courseListMetadata, courseMetadata, homeMetadata } = await import("./server/metadata");

/**
 * A message as Testing Library reads the page: it turns the no-break space
 * that keeps a number with "XP" into a space before it compares.
 */
const spaced = (text: string) => text.replace(/\s/g, " ");

/** A lesson ID for these tests. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const BASICS_LESSONS = Array.from({ length: 12 }, (_, index) => ({
  id: id(index + 1),
  slug: `lesson-${String(index + 1)}`,
}));

const TWO_COURSES = [
  {
    slug: "python-basics",
    title: "Python basics",
    summary: "Print, names and numbers.",
    lang: "en" as const,
    track: "python",
    level: "beginner",
    soon: false,
    lessonCount: 12,
    lessons: BASICS_LESSONS,
  },
  {
    slug: "loops",
    title: "Loops",
    summary: "Repeat work with for and while.",
    lang: "en" as const,
    track: "python",
    level: "beginner",
    soon: false,
    lessonCount: 1,
    lessons: [{ id: id(100), slug: "for" }],
  },
];

/** The two announced courses, as the content query gives them in English. */
const SOON_COURSES = [
  {
    slug: "machine-learning",
    title: "Machine Learning",
    summary: "Use Python to teach a program to find patterns in data and make predictions.",
    lang: "en" as const,
    track: "machine-learning",
    level: "beginner",
    soon: true,
    lessonCount: 0,
    lessons: [],
  },
  {
    slug: "java",
    title: "Java",
    summary: "Write your first Java programs: variables, choices, loops, and methods.",
    lang: "en" as const,
    track: "java",
    level: "beginner",
    soon: true,
    lessonCount: 0,
    lessons: [],
  },
];

/** Outcomes as the content query gives them, all in English. */
function english(...texts: string[]) {
  return texts.map((text) => ({ text, lang: "en" as const }));
}

const COURSE = {
  slug: "python-basics",
  title: "Python basics",
  summary: "Print, names and numbers.",
  lang: "en" as const,
  track: "python",
  level: "beginner",
  outcomes: english("Print text", "Store a value in a name"),
  chapters: [
    {
      id: "8d0f3a52-6f0e-4a57-9a54-4b1e2c3d4e5f",
      title: "First steps",
      summary: "Your first program.",
      lang: "en" as const,
      lessons: [
        { id: id(201), slug: "hello", title: "Say hello", lang: "en" as const, xp: 10 },
        { id: id(202), slug: "names", title: "Names", lang: "en" as const, xp: 10 },
      ],
    },
    {
      id: "9e1a4b63-7a1f-4b68-8b65-5c2f3d4e5f60",
      title: "Numbers",
      summary: "",
      lang: "en" as const,
      lessons: [{ id: id(203), slug: "sums", title: "Sums", lang: "en" as const, xp: 20 }],
    },
  ],
};

function params(course: string) {
  return Promise.resolve({ course });
}

beforeEach(() => {
  state.pathname = "/";
  state.completed = undefined;
  state.courses = { ok: true, value: [] };
  state.course = { ok: true, value: null };
  state.courseCalls = [];
});

afterEach(cleanup);

describe("the home page", () => {
  it("[FR-LND-02] says what the product is in one sentence, as the one heading", async () => {
    render(await HomePage());
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings.map((h) => h.textContent)).toEqual([home.heading]);
  });

  it("[FR-LND-02] [FR-CAT-04] says that no course is open yet when only soon courses exist, above their cards", async () => {
    state.courses = { ok: true, value: SOON_COURSES };
    render(await HomePage());
    const sentence = screen.getByText(courseList.onlySoon);
    expect(screen.queryByText(courseList.empty)).toBeNull();
    const list = screen.getByRole("list", { name: home.coursesHeading });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    // The sentence comes before the cards.
    expect(sentence.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("[FR-LND-02] lists the published courses with their real lesson counts, each linking into the course", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await HomePage());
    const list = screen.getByRole("list", { name: home.coursesHeading });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByRole("link", { name: "Python basics" }).getAttribute("href")).toBe(
      "/courses/python-basics",
    );
    expect(within(rows[0]!).getByText("12 lessons")).toBeTruthy();
    expect(within(rows[1]!).getByText("1 lesson")).toBeTruthy();
    expect(within(rows[1]!).getByText("Repeat work with for and while.")).toBeTruthy();
  });

  it("[FR-LND-02] [FR-CAT-01] lists the soon courses after the published ones, and begins at the first published course", async () => {
    state.courses = { ok: true, value: [...TWO_COURSES, ...SOON_COURSES] };
    render(await HomePage());
    const list = screen.getByRole("list", { name: home.coursesHeading });
    expect(
      within(list)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "Python basics",
      "Loops",
      `${catalogCommon.soon}${catalogCommon.soonSeparator}Machine Learning`,
      `${catalogCommon.soon}${catalogCommon.soonSeparator}Java`,
    ]);
    expect(
      within(list)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).not.toEqual(expect.arrayContaining([expect.stringMatching(/java|machine-learning/)]));
    // The hero and the closing section (docs/spec/14-launch-gaps-plan.md section 3.3).
    expect(
      screen
        .getAllByRole("link", { name: catalogCommon.action.begin })
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/learn/python-basics/lesson-1", "/learn/python-basics/lesson-1"]);
  });

  it("[FR-LND-02] explains how a lesson works in its three steps, in order", async () => {
    render(await HomePage());
    expect(screen.getByRole("heading", { level: 2, name: home.howHeading })).toBeTruthy();
    const steps = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(steps).toEqual([home.steps.read.title, home.steps.write.title, home.steps.check.title]);
    expect(screen.getByText(home.steps.check.body)).toBeTruthy();
  });

  it("[FR-LND-02] leads to the first lesson of the first course and to every course", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await HomePage());
    const hero = screen.getByRole("region", { name: home.heading });
    expect(
      within(hero).getByRole("link", { name: catalogCommon.action.begin }).getAttribute("href"),
    ).toBe("/learn/python-basics/lesson-1");
    expect(screen.getByRole("link", { name: home.allCourses }).getAttribute("href")).toBe(
      "/courses",
    );
    expect(screen.getByText(home.free)).toBeTruthy();
  });

  it("[FR-CAT-04] offers no first lesson when nothing is published, only the course list", async () => {
    render(await HomePage());
    expect(screen.queryByRole("link", { name: catalogCommon.action.begin })).toBeNull();
    expect(screen.getByRole("link", { name: home.allCourses })).toBeTruthy();
  });

  it("[FR-CAT-04] says honestly that nothing is published, with no placeholder card", async () => {
    render(await HomePage());
    const courses = screen.getByRole("region", { name: home.coursesHeading });
    expect(within(courses).getByText(courseList.empty)).toBeTruthy();
    expect(within(courses).queryByRole("listitem")).toBeNull();
  });

  it("[FR-SEO-01] fails to the error page when the read fails, so it answers 500 and not 200", async () => {
    state.courses = { ok: false };
    await expect(HomePage()).rejects.toThrow(CONTENT_UNAVAILABLE);
  });

  it("[FR-LND-03] shows no number that is not a lesson count or a step's place", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    const { container } = render(await HomePage());
    const numbers = (container.textContent ?? "").match(/\d+/g) ?? [];
    expect(numbers).toEqual(["12", "1", "01", "02", "03"]);
  });
});

describe("the home page's closing section", () => {
  const COMMUNITY = "https://join.heapacademy.dev/";
  const NO_LINKS = { community: null, youtube: null, tiktok: null, instagram: null };
  const closing = () => screen.getByRole("region", { name: home.closing.heading });
  const newTab = (label: string) => shell.newTab.replace("{label}", label);

  it("[FR-LND-02] comes after how a lesson works, last on the page, with its heading and paragraph", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await HomePage());
    const how = screen.getByRole("region", { name: home.howHeading });
    expect(how.compareDocumentPosition(closing()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
        .at(-1),
    ).toBe(home.closing.heading);
    const body = within(closing()).getByText(home.closing.body);
    expect([...body.classList]).toEqual(
      expect.arrayContaining(["max-inline-closing", "text-base", "text-text-dim"]),
    );
  });

  it("[FR-LND-02] leads to the hero's first lesson as the primary link", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await HomePage());
    const begin = within(closing()).getByRole("link", { name: catalogCommon.action.begin });
    expect(begin.getAttribute("href")).toBe("/learn/python-basics/lesson-1");
    expect(begin.classList.contains("bg-accent")).toBe(true);
  });

  it("[FR-SYS-03] shows no community link while its address is not set, and the social links that are", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await HomePage());
    expect(within(closing()).queryByRole("link", { name: /community/i })).toBeNull();
    const follow = within(closing()).getByRole("list", { name: home.closing.follow });
    const links = within(follow).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [shell.footer.youtube, "https://www.youtube.com/@heap_dev"],
      [shell.footer.tiktok, "https://www.tiktok.com/@heap.dev"],
      [shell.footer.instagram, "https://www.instagram.com/heap.dev"],
    ]);
    for (const link of links) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link.getAttribute("aria-label")).toBe(newTab(link.textContent ?? ""));
    }
  });

  it("[FR-SYS-03] shows the community as a secondary link beside the first lesson when it is set", () => {
    render(
      <HomeView courses={TWO_COURSES} nonce="" links={{ ...NO_LINKS, community: COMMUNITY }} />,
    );
    const community = within(closing()).getByRole("link", {
      name: newTab(home.closing.community),
    });
    expect(community.getAttribute("href")).toBe(COMMUNITY);
    expect(community.getAttribute("target")).toBe("_blank");
    expect(community.getAttribute("rel")).toBe("noopener noreferrer");
    expect(community.classList.contains("border-border-control")).toBe(true);
    const begin = within(closing()).getByRole("link", { name: catalogCommon.action.begin });
    expect(begin.parentElement).toBe(community.parentElement);
    // No social link is set, so no "Follow Heap" line.
    expect(within(closing()).queryByText(home.closing.follow)).toBeNull();
  });

  it("[FR-SYS-03] [FR-CAT-04] is absent when nothing is published, so it promises no lesson that is not there", () => {
    // WP-14.3 design review, M2: the footer still holds the links out.
    render(<HomeView courses={[]} nonce="" links={{ ...NO_LINKS, community: COMMUNITY }} />);
    expect(screen.queryByRole("region", { name: home.closing.heading })).toBeNull();
    expect(screen.queryByText(home.closing.body)).toBeNull();
    expect(screen.queryByRole("link", { name: newTab(home.closing.community) })).toBeNull();
  });

  it("[FR-LND-02] keeps the heading, paragraph and first lesson alone when no link out is set", () => {
    render(<HomeView courses={TWO_COURSES} nonce="" links={NO_LINKS} />);
    expect(
      within(closing())
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([catalogCommon.action.begin]);
    // No empty row is left where the links out would be.
    expect(closing().children).toHaveLength(3);
  });

  it("[NFR-I18N-03] is in Arabic on an Arabic page, with Arabic new-tab names", () => {
    renderArabic(
      <HomeView
        courses={TWO_COURSES}
        nonce=""
        links={{ ...NO_LINKS, community: COMMUNITY, youtube: "https://www.youtube.com/@heap_dev" }}
      />,
    );
    const section = screen.getByRole("region", { name: arabic.home.closing.heading });
    expect(within(section).getByText(arabic.home.closing.body)).toBeTruthy();
    expect(
      within(section)
        .getAllByRole("link")
        .map((link) => [link.getAttribute("href"), link.getAttribute("aria-label")]),
    ).toEqual([
      ["/ar/learn/python-basics/lesson-1", null],
      [COMMUNITY, catalogs.ar.shell.newTab.replace("{label}", arabic.home.closing.community)],
      [
        "https://www.youtube.com/@heap_dev",
        catalogs.ar.shell.newTab.replace("{label}", catalogs.ar.shell.footer.youtube),
      ],
    ]);
  });
});

describe("the course list", () => {
  it("[FR-CAT-01] lists each published course with its title, summary and lesson count", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await CourseListPage());
    expect(screen.getByRole("heading", { level: 1, name: courseList.heading })).toBeTruthy();
    const rows = within(screen.getByRole("list", { name: courseList.heading })).getAllByRole(
      "listitem",
    );
    expect(rows.map((row) => within(row).getByRole("heading", { level: 2 }).textContent)).toEqual([
      "Python basics",
      "Loops",
    ]);
    expect(within(rows[0]!).getByText("Print, names and numbers.")).toBeTruthy();
    const count = within(rows[0]!).getByText(t("catalog.common.lessonCount", { count: 12 }));
    // --text-dim: --text-faint falls under 4.5 to 1 over the track's fade
    // (tokens-contrast.test.ts measures the tokens, this pins the one used).
    expect(count.className).toContain("text-text-dim");
    expect(count.className).not.toContain("text-text-faint");
    expect(within(rows[1]!).getByRole("link", { name: "Loops" }).getAttribute("href")).toBe(
      "/courses/loops",
    );
  });

  /** Each course row's action as [label, address]. */
  function rowActions(): (string | null)[][] {
    const rows = within(screen.getByRole("list", { name: courseList.heading })).getAllByRole(
      "listitem",
    );
    return rows.map((row) => {
      const links = within(row).getAllByRole("link");
      expect(links).toHaveLength(2);
      // The visible label, then the course's title for a screen reader.
      const title = links[0]!.textContent ?? "";
      const name = links[1]!.textContent ?? "";
      expect(name.endsWith(t("catalog.common.actionCourse", { title: title }))).toBe(true);
      return [
        name.slice(0, -t("catalog.common.actionCourse", { title: title }).length),
        links[1]!.getAttribute("href"),
      ];
    });
  }

  it("[FR-CAT-02] begins each course before the device answers, with the lesson count only", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await CourseListPage());
    expect(rowActions()).toEqual([
      [catalogCommon.action.begin, "/learn/python-basics/lesson-1"],
      [catalogCommon.action.begin, "/learn/loops/for"],
    ]);
    expect(screen.queryByText(/completed$/)).toBeNull();
    expect(screen.getByText(t("catalog.common.lessonCount", { count: 12 }))).toBeTruthy();
    expect(screen.getByText(t("catalog.common.lessonCount", { count: 1 }))).toBeTruthy();
  });

  it("[FR-CAT-02] labels each course's action by progress: 0 percent, partial and 100 percent", async () => {
    state.courses = {
      ok: true,
      value: [...TWO_COURSES, { ...TWO_COURSES[1]!, slug: "loops-2", title: "Loops again" }],
    };
    state.completed = new Set([id(1), id(2), id(4), id(100)]);
    render(await CourseListPage());
    // Loops and its twin share their one lesson, so both are complete.
    expect(rowActions()).toEqual([
      [catalogCommon.action.continue, "/learn/python-basics/lesson-3"],
      [catalogCommon.action.review, "/learn/loops/for"],
      [catalogCommon.action.review, "/learn/loops-2/for"],
    ]);
    expect(
      screen.getByText(t("catalog.common.progress", { completed: 3, total: 12 })),
    ).toBeTruthy();
    expect(
      screen.getAllByText(t("catalog.common.progress", { completed: 1, total: 1 })),
    ).toHaveLength(2);
    cleanup();
    state.completed = new Set();
    render(await CourseListPage());
    expect(rowActions()[0]).toEqual([catalogCommon.action.begin, "/learn/python-basics/lesson-1"]);
    // With nothing completed the card gives the lesson count (plan section 3),
    // not "0 of 12".
    expect(screen.getByText(t("catalog.common.lessonCount", { count: 12 }))).toBeTruthy();
    expect(
      screen.queryByText(t("catalog.common.progress", { completed: 0, total: 12 })),
    ).toBeNull();
  });

  it("[NFR-I18N-03] keeps the Arabic prefix on each course's title and action", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    renderArabic(await CourseListPage());
    const list = screen.getByRole("list", { name: arabic.courseList.heading });
    expect(
      within(list)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/ar/courses/python-basics",
      "/ar/learn/python-basics/lesson-1",
      "/ar/courses/loops",
      "/ar/learn/loops/for",
    ]);
  });

  it("[FR-CAT-01] shows announced courses after the published ones as soon cards: mark, title, Soon and summary, and nothing to open", async () => {
    state.courses = { ok: true, value: [...TWO_COURSES, ...SOON_COURSES] };
    // A device with completions changes nothing on a soon card.
    state.completed = new Set([id(1)]);
    render(await CourseListPage());
    const list = screen.getByRole("list", { name: courseList.heading });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    const headings = within(list).getAllByRole("heading", { level: 2 });
    // "Soon" and the title are read together, in the heading, "Soon" first.
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "Python basics",
      "Loops",
      `${catalogCommon.soon}${catalogCommon.soonSeparator}Machine Learning`,
      `${catalogCommon.soon}${catalogCommon.soonSeparator}Java`,
    ]);
    for (const [index, course] of SOON_COURSES.entries()) {
      const row = rows[index + 2]!;
      expect(row.dataset["track"]).toBe(course.track);
      expect(row.hasAttribute("data-soon")).toBe(true);
      expect(row.hasAttribute("data-interactive")).toBe(false);
      expect(row.className).not.toContain("hover:");
      expect(row.querySelector(`svg[data-track-icon="${course.track}"]`)).not.toBeNull();
      expect(within(row).getByText(course.summary)).toBeTruthy();
      expect(within(row).queryAllByRole("link")).toEqual([]);
      expect(row.querySelector("a, button, [href], [tabindex]")).toBeNull();
      expect(within(row).queryByRole("progressbar")).toBeNull();
      expect(within(row).queryByText(catalogCommon.level.beginner)).toBeNull();
      expect(row.textContent).not.toMatch(/\d/);
    }
  });

  it("[FR-CAT-01] offers a track filter only for tracks with a published course", async () => {
    state.courses = { ok: true, value: [...TWO_COURSES, ...SOON_COURSES] };
    render(await CourseListPage());
    expect(screen.queryByRole("group", { name: courseList.filterLabel })).toBeNull();
  });

  it("[FR-CAT-04] says that no course is open yet when only soon courses exist, and still shows them", async () => {
    state.courses = { ok: true, value: SOON_COURSES };
    render(await CourseListPage());
    // Its own sentence: "There are no courses yet" would contradict the cards below.
    expect(screen.getByText(courseList.onlySoon)).toBeTruthy();
    expect(screen.queryByText(courseList.empty)).toBeNull();
    expect(
      within(screen.getByRole("list", { name: courseList.heading })).getAllByRole("listitem"),
    ).toHaveLength(2);
    expect(screen.queryByRole("link", { name: /Machine Learning|Java/ })).toBeNull();
  });

  it("[FR-CAT-01] [NFR-I18N-04] shows a soon card in Arabic with the Arabic Soon", async () => {
    state.courses = {
      ok: true,
      value: [
        {
          ...SOON_COURSES[0]!,
          title: "تعلّم الآلة",
          summary: "استخدم Python وعلّم البرنامج أن يكتشف الأنماط في البيانات ويتوقع النتائج.",
          lang: "ar" as const,
        },
      ],
    };
    renderArabic(await CourseListPage());
    const heading = screen.getByRole("heading", { level: 2, name: /تعلّم الآلة/ });
    expect(heading.textContent).toBe(
      `${arabic.common.soon}${arabic.common.soonSeparator}تعلّم الآلة`,
    );
    expect(arabic.common.soon).toBe("قريبًا");
    expect(arabic.common.soonSeparator).toBe("، ");
    // Arabic on an Arabic page: no language mark.
    expect(heading.querySelector("[lang]")).toBeNull();
  });

  it("[FR-CAT-01] shows each course's level, track tint and glyph", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await CourseListPage());
    const rows = within(screen.getByRole("list", { name: courseList.heading })).getAllByRole(
      "listitem",
    );
    expect(within(rows[0]!).getByText(catalogCommon.level.beginner)).toBeTruthy();
    expect(rows[0]!.dataset["track"]).toBe("python");
    expect(rows[0]!.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  });

  it("[FR-CAT-01] offers no track filter while every course is on one track", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await CourseListPage());
    expect(screen.queryByRole("group", { name: courseList.filterLabel })).toBeNull();
  });

  it("[FR-CAT-01] filters by track once a second track exists, All first", async () => {
    state.courses = {
      ok: true,
      value: [...TWO_COURSES, { ...TWO_COURSES[1]!, slug: "web", title: "Web", track: "web" }],
    };
    render(await CourseListPage());
    const filter = screen.getByRole("group", { name: courseList.filterLabel });
    const pills = within(filter).getAllByRole("button");
    expect(pills.map((pill) => pill.textContent)).toEqual([
      courseList.filterAll,
      catalogCommon.track.python,
      "web",
    ]);
    expect(pills[0]!.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(pills[2]!);
    const titles = () =>
      within(screen.getByRole("list", { name: courseList.heading }))
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent);
    expect(titles()).toEqual(["Web"]);
    expect(pills[2]!.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(pills[0]!);
    expect(titles()).toEqual(["Python basics", "Loops", "Web"]);
  });

  it("[FR-CAT-02] draws a progress bar only for a course the learner has started", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    state.completed = new Set([id(1), id(2), id(3)]);
    render(await CourseListPage());
    const bars = screen.getAllByRole("progressbar");
    expect(bars).toHaveLength(1);
    expect(bars[0]!.getAttribute("aria-valuenow")).toBe("3");
    expect(bars[0]!.getAttribute("aria-valuemax")).toBe("12");
    expect(
      bars[0]!.getAttribute("aria-labelledby") ?? bars[0]!.getAttribute("aria-label"),
    ).toBeTruthy();
  });

  it("[FR-CAT-02] offers to continue the first course in progress, at its next lesson", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    state.completed = new Set([id(1), id(2)]);
    render(await CourseListPage());
    const panel = screen.getByRole("region", { name: courseList.continueHeading });
    expect(within(panel).getByText("Python basics")).toBeTruthy();
    expect(
      within(panel).getByText(t("catalog.courseList.continuePlace", { lesson: 3, total: 12 })),
    ).toBeTruthy();
    expect(within(panel).getByRole("link").getAttribute("href")).toBe(
      "/learn/python-basics/lesson-3",
    );
  });

  it("[FR-CAT-02] has no continue panel before the device answers, or with nothing in progress", async () => {
    state.courses = { ok: true, value: TWO_COURSES };
    render(await CourseListPage());
    expect(screen.queryByRole("region", { name: courseList.continueHeading })).toBeNull();
    cleanup();
    // Loops is complete and Python basics not begun: nothing is in progress.
    state.completed = new Set([id(100)]);
    render(await CourseListPage());
    expect(screen.queryByRole("region", { name: courseList.continueHeading })).toBeNull();
  });

  it("[FR-CAT-04] says so in one sentence when no course is published", async () => {
    render(await CourseListPage());
    expect(screen.getByText(courseList.empty)).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("[FR-SEO-01] fails to the error page when the courses could not be read", async () => {
    state.courses = { ok: false };
    await expect(CourseListPage()).rejects.toThrow(CONTENT_UNAVAILABLE);
  });
});

describe("the course page", () => {
  it("[FR-CRS-01] shows the title, summary, size and the outcomes the owner wrote", async () => {
    state.course = { ok: true, value: COURSE };
    render(await CoursePage({ params: params("python-basics") }));
    expect(screen.getByRole("heading", { level: 1, name: "Python basics" })).toBeTruthy();
    expect(screen.getByText("Print, names and numbers.")).toBeTruthy();
    expect(
      screen.getByText(t("catalog.coursePage.size", { lessons: 3, chapters: 2 })),
    ).toBeTruthy();
    const outcomes = screen.getByRole("list", { name: coursePage.outcomesHeading });
    expect(
      within(outcomes)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Print text", "Store a value in a name"]);
  });

  it("[FR-CRS-01] shows every chapter in order with its lessons in order and their numbers", async () => {
    state.course = { ok: true, value: COURSE };
    render(await CoursePage({ params: params("python-basics") }));
    const chapterList = screen.getByRole("list", { name: coursePage.chaptersHeading });
    expect(within(chapterList).getAllByRole("heading", { level: 3 })).toHaveLength(2);
    const chapters = screen.getAllByRole("heading", { level: 3 });
    expect(chapters.map((h) => h.textContent)).toEqual([
      `${t("catalog.coursePage.chapterNumber", { chapter: 1 })} First steps`,
      `${t("catalog.coursePage.chapterNumber", { chapter: 2 })} Numbers`,
    ]);
    const first = screen.getByRole("list", {
      name: t("catalog.coursePage.chapterLessonsLabel", { title: "First steps" }),
    });
    expect(
      within(first)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["1.1 Say hello 10\u00a0XP", "1.2 Names 10\u00a0XP"]);
    const second = screen.getByRole("list", {
      name: t("catalog.coursePage.chapterLessonsLabel", { title: "Numbers" }),
    });
    expect(
      within(second)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["2.1 Sums 20\u00a0XP"]);
    expect(screen.getByText("Your first program.")).toBeTruthy();
  });

  it("[FR-CRS-01] leaves the outcome list out when the owner wrote none", async () => {
    state.course = { ok: true, value: { ...COURSE, outcomes: [] } };
    render(await CoursePage({ params: params("python-basics") }));
    expect(screen.queryByRole("heading", { name: coursePage.outcomesHeading })).toBeNull();
  });

  it("[FR-CRS-01] links each lesson to its workspace", async () => {
    state.course = { ok: true, value: COURSE };
    render(await CoursePage({ params: params("python-basics") }));
    const chapters = screen.getByRole("list", { name: coursePage.chaptersHeading });
    expect(
      within(chapters)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Say hello", "/learn/python-basics/hello"],
      ["Names", "/learn/python-basics/names"],
      ["Sums", "/learn/python-basics/sums"],
    ]);
  });

  /** The course page's one action, outside the chapters. */
  function courseAction() {
    const header = screen.getByRole("heading", { level: 1 }).closest("header");
    const links = within(header!).getAllByRole("link");
    expect(links).toHaveLength(1);
    return [links[0]!.textContent, links[0]!.getAttribute("href")];
  }

  /** Each lesson row's state word, or "" when it shows none. */
  function lessonStates(): string[] {
    const chapters = screen.getByRole("list", { name: coursePage.chaptersHeading });
    const words = Object.values(coursePage.lessonState);
    return within(chapters)
      .getAllByRole("listitem")
      .filter((row) => row.closest("ol")?.getAttribute("aria-label")?.startsWith("Lessons in"))
      .map((row) => words.find((word) => row.textContent?.endsWith(word)) ?? "");
  }

  it("[FR-CAT-02] begins at the first lesson, and claims no state before the device answers", async () => {
    state.course = { ok: true, value: COURSE };
    render(await CoursePage({ params: params("python-basics") }));
    expect(courseAction()).toEqual([catalogCommon.action.begin, "/learn/python-basics/hello"]);
    expect(lessonStates()).toEqual(["", "", ""]);
    // No row is the current item until the device has answered.
    expect(document.querySelector("[aria-current]")).toBeNull();
    expect(screen.queryByText(/completed$/)).toBeNull();
    expect(screen.queryByText(/XP earned$/)).toBeNull();
  });

  it("[FR-CAT-02] [FR-CRS-02] begins with nothing completed: the first lesson is next up", async () => {
    state.course = { ok: true, value: COURSE };
    state.completed = new Set([id(999)]);
    render(await CoursePage({ params: params("python-basics") }));
    expect(courseAction()).toEqual([catalogCommon.action.begin, "/learn/python-basics/hello"]);
    expect(lessonStates()).toEqual([
      coursePage.lessonState.next,
      coursePage.lessonState.open,
      coursePage.lessonState.open,
    ]);
    expect(screen.getByText(t("catalog.common.progress", { completed: 0, total: 3 }))).toBeTruthy();
    expect(
      screen.getByText(spaced(t("catalog.coursePage.xpEarned", { earned: 0, total: 40 }))),
    ).toBeTruthy();
  });

  it("[FR-CAT-02] [FR-CRS-02] [FR-CRS-05] continues to the next incomplete lesson", async () => {
    state.course = { ok: true, value: COURSE };
    state.completed = new Set([id(201), id(203)]);
    render(await CoursePage({ params: params("python-basics") }));
    expect(courseAction()).toEqual([catalogCommon.action.continue, "/learn/python-basics/names"]);
    // Not complete: no course-complete line, and the action is the primary one.
    expect(screen.queryByText(coursePage.courseCompleteShort)).toBeNull();
    const header = screen.getByRole("heading", { level: 1 }).closest("header");
    expect(within(header!).getByRole("link").className).toContain("bg-accent");
    expect(lessonStates()).toEqual([
      coursePage.lessonState.completed,
      coursePage.lessonState.next,
      coursePage.lessonState.completed,
    ]);
    // The next lesson is the current item, marked as DESIGN.md section 2 says.
    const current = screen
      .getAllByRole("listitem")
      .filter((row) => row.getAttribute("aria-current") === "step");
    expect(current.map((row) => row.textContent?.endsWith(coursePage.lessonState.next))).toEqual([
      true,
    ]);
    expect(current[0]?.className).toContain("border-s-accent");
    expect(screen.getByText(t("catalog.common.progress", { completed: 2, total: 3 }))).toBeTruthy();
    // The 10 XP and 20 XP lessons of 40 (FR-CRS-05).
    expect(
      screen.getByText(spaced(t("catalog.coursePage.xpEarned", { earned: 30, total: 40 }))),
    ).toBeTruthy();
  });

  it("[FR-CAT-02] [FR-CRS-02] reviews from the first lesson when every lesson is completed", async () => {
    state.course = { ok: true, value: COURSE };
    state.completed = new Set([id(201), id(202), id(203)]);
    render(await CoursePage({ params: params("python-basics") }));
    expect(courseAction()).toEqual([catalogCommon.action.review, "/learn/python-basics/hello"]);
    // docs/spec/14-launch-gaps-plan.md section 2.3: the course is complete,
    // said with the pass mark in --success, and the action is secondary.
    const header = screen.getByRole("heading", { level: 1 }).closest("header");
    const done = within(header!).getByText(coursePage.courseCompleteShort);
    expect(done.className).toContain("text-success");
    expect(done.querySelector("[aria-hidden='true'] svg")).not.toBeNull();
    const review = within(header!).getByRole("link", { name: catalogCommon.action.review });
    expect(review.className).toContain("border-border-control");
    expect(review.className).not.toContain("bg-accent");
    expect(lessonStates()).toEqual(Array(3).fill(coursePage.lessonState.completed));
    expect(document.querySelector("[aria-current]")).toBeNull();
    expect(screen.getByText(t("catalog.common.progress", { completed: 3, total: 3 }))).toBeTruthy();
    expect(
      screen.getByText(spaced(t("catalog.coursePage.xpEarned", { earned: 40, total: 40 }))),
    ).toBeTruthy();
  });

  it("[FR-CRS-02] says each state in words, with the icons of pass and not started hidden from assistive technology", async () => {
    state.course = { ok: true, value: COURSE };
    state.completed = new Set([id(201)]);
    const { container } = render(await CoursePage({ params: params("python-basics") }));
    for (const word of Object.values(coursePage.lessonState)) {
      expect(screen.getByText(word)).toBeTruthy();
    }
    // Completed and Not started carry an icon; Next up is marked by its row
    // (DESIGN.md sections 2 and 8).
    const icons = container.querySelectorAll("svg");
    expect(icons.length).toBe(2);
    for (const icon of icons) expect(icon.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("[NFR-I18N-03] keeps the Arabic prefix on the course's action and each lesson link", async () => {
    state.course = { ok: true, value: COURSE };
    state.completed = new Set([id(201)]);
    renderArabic(await CoursePage({ params: params("python-basics") }));
    expect(courseAction()).toEqual([
      arabic.common.action.continue,
      "/ar/learn/python-basics/names",
    ]);
    const chapters = screen.getByRole("list", { name: arabic.coursePage.chaptersHeading });
    expect(
      within(chapters)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/ar/learn/python-basics/hello",
      "/ar/learn/python-basics/names",
      "/ar/learn/python-basics/sums",
    ]);
  });

  it("[FR-CAT-04] answers not found for a course that is not published", async () => {
    await expect(CoursePage({ params: params("drafts-only") })).rejects.toThrow(NOT_FOUND);
    expect(state.courseCalls).toEqual(["drafts-only"]);
  });

  it("[FR-SEO-01] fails to the error page when the course could not be read", async () => {
    state.course = { ok: false };
    await expect(CoursePage({ params: params("python-basics") })).rejects.toThrow(
      CONTENT_UNAVAILABLE,
    );
  });

  it("[NFR-I18N-03] [NFR-I18N-04] marks English course text on an Arabic page as English, left to right, and leaves Arabic text unmarked", async () => {
    state.course = {
      ok: true,
      value: {
        ...COURSE,
        outcomes: [
          { text: "اطبع نصًا", lang: "ar" },
          { text: "Store a value in a name", lang: "en" },
        ],
      },
    };
    renderArabic(await CoursePage({ params: params("python-basics") }));
    const title = screen.getByRole("heading", { level: 1, name: COURSE.title });
    expect([title.getAttribute("lang"), title.getAttribute("dir")]).toEqual(["en", "ltr"]);
    // The language is on each outcome's text, so its marker stays on the list's side.
    const arabicOutcome = screen.getByText("اطبع نصًا");
    const englishOutcome = screen.getByText("Store a value in a name");
    expect([arabicOutcome.getAttribute("lang"), arabicOutcome.getAttribute("dir")]).toEqual([
      null,
      null,
    ]);
    expect([englishOutcome.getAttribute("lang"), englishOutcome.getAttribute("dir")]).toEqual([
      "en",
      "ltr",
    ]);
    expect(englishOutcome.closest("li")?.hasAttribute("dir")).toBe(false);
    const lesson = screen.getByText("Say hello");
    expect(lesson.getAttribute("lang")).toBe("en");
  });

  it("[NFR-I18N-03] [NFR-I18N-04] marks nothing on an English page", async () => {
    state.course = { ok: true, value: COURSE };
    render(await CoursePage({ params: params("python-basics") }));
    const title = screen.getByRole("heading", { level: 1, name: COURSE.title });
    expect(title.getAttribute("lang")).toBeNull();
    expect(title.getAttribute("dir")).toBeNull();
  });

  it("[FR-CRS-01] leaves out an outcome that is only spaces", async () => {
    state.course = { ok: true, value: { ...COURSE, outcomes: english("Print text", "  ", "") } };
    render(await CoursePage({ params: params("python-basics") }));
    const outcomes = screen.getByRole("list", { name: coursePage.outcomesHeading });
    expect(
      within(outcomes)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Print text"]);
  });

  it("[FR-CRS-01] leaves the outcome list out when every outcome is only spaces", async () => {
    state.course = { ok: true, value: { ...COURSE, outcomes: english(" ", "\t") } };
    render(await CoursePage({ params: params("python-basics") }));
    expect(screen.queryByRole("heading", { name: coursePage.outcomesHeading })).toBeNull();
  });
});

describe("lesson addresses", () => {
  it("[FR-CAT-02] match the workspace's own address for a lesson", async () => {
    const { lessonPath } = await import("./paths");
    const { learnPath } = await import("@/features/workspace");
    expect(lessonPath("python-basics", "hello")).toBe(learnPath("python-basics", "hello"));
  });

  it("[FR-WSP-25] match the workspace's own address for a course page", async () => {
    const { coursePath } = await import("./paths");
    const workspace = await import("@/features/workspace");
    expect(coursePath("python-basics")).toBe(workspace.coursePath("python-basics"));
  });
});

describe("Courses in the header", () => {
  it("[FR-CAT-01] links to the course list", () => {
    render(<CoursesNavLink />);
    const link = screen.getByRole("link", { name: catalogCommon.coursesLink });
    expect(link.getAttribute("href")).toBe("/courses");
    expect(link.getAttribute("aria-current")).toBeNull();
  });

  it("[FR-CAT-01] is marked as the current page on the course list only", () => {
    state.pathname = "/courses";
    render(<CoursesNavLink />);
    expect(screen.getByRole("link").getAttribute("aria-current")).toBe("page");
    cleanup();
    state.pathname = "/courses/python-basics";
    render(<CoursesNavLink />);
    expect(screen.getByRole("link").getAttribute("aria-current")).toBeNull();
  });
});

describe("Courses in the header on an Arabic page", () => {
  it("[NFR-I18N-03] links to the Arabic course list, and is current on it", () => {
    state.pathname = "/ar/courses";
    renderArabic(<CoursesNavLink />);
    const link = screen.getByRole("link", { name: arabic.common.coursesLink });
    expect(link.getAttribute("href")).toBe("/ar/courses");
    expect(link.getAttribute("aria-current")).toBe("page");
  });
});

// docs/spec/14-launch-gaps-plan.md section 1.4: each public page also carries
// the social preview tags, built from these values; src/app/indexing.test.ts
// checks every tag on every public page in both languages.
const SHARE_TAGS = { openGraph: expect.any(Object), twitter: expect.any(Object) };

describe("titles, descriptions and canonical addresses [FR-SEO-01]", () => {
  it("gives the home page its own title, description and canonical address", async () => {
    expect(await homeMetadata()).toEqual({
      title: { absolute: home.title },
      description: shell.description,
      alternates: {
        canonical: "/",
        languages: { en: "/", ar: "/ar", "x-default": "/" },
      },
      ...SHARE_TAGS,
    });
  });

  it("gives the course list its own title, description and canonical address", async () => {
    expect(await courseListMetadata()).toEqual({
      title: courseList.title,
      description: courseList.description,
      alternates: {
        canonical: "/courses",
        languages: { en: "/courses", ar: "/ar/courses", "x-default": "/courses" },
      },
      ...SHARE_TAGS,
    });
  });

  it("gives a course page the course's title and summary, at its own address", async () => {
    state.course = { ok: true, value: COURSE };
    expect(await courseMetadata(params("python-basics"))).toEqual({
      title: "Python basics",
      description: "Print, names and numbers.",
      alternates: {
        canonical: "/courses/python-basics",
        languages: {
          en: "/courses/python-basics",
          ar: "/ar/courses/python-basics",
          "x-default": "/courses/python-basics",
        },
      },
      ...SHARE_TAGS,
    });
  });

  it("describes a course with no summary by its title", async () => {
    state.course = { ok: true, value: { ...COURSE, summary: "" } };
    const metadata = await courseMetadata(params("python-basics"));
    expect(metadata.description).toBe(
      t("catalog.coursePage.fallbackDescription", { title: "Python basics" }),
    );
  });

  it("keeps a missing course out of the index, with the not-found title", async () => {
    expect(await courseMetadata(params("nothing-here"))).toEqual({
      title: system.notFound.title,
      robots: { index: false },
    });
  });

  it("fails to the error page when the content could not be read, instead of a page with noindex", async () => {
    state.courses = { ok: false };
    state.course = { ok: false };
    await expect(homeMetadata()).rejects.toThrow(CONTENT_UNAVAILABLE);
    await expect(courseListMetadata()).rejects.toThrow(CONTENT_UNAVAILABLE);
    await expect(courseMetadata(params("python-basics"))).rejects.toThrow(CONTENT_UNAVAILABLE);
  });
});

describe("the catalog state gallery (development only)", () => {
  function duplicateIds(): string[] {
    const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  }

  it("lists each state as a link to its own address", () => {
    render(<CatalogStateGallery />);
    expect(screen.getByRole("heading", { level: 1, name: catalogGallery.title })).toBeTruthy();
    const links = within(screen.getByRole("list")).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [catalogGallery.homeEmpty, "/dev/catalog?state=home-empty"],
      [catalogGallery.listEmpty, "/dev/catalog?state=list-empty"],
      [catalogGallery.listRows, "/dev/catalog?state=list-rows"],
      [catalogGallery.listSoonOnly, "/dev/catalog?state=list-soon-only"],
      [catalogGallery.courseNoOutcomes, "/dev/catalog?state=course"],
    ]);
  });

  it("answers an unknown state with the list of states", () => {
    render(<CatalogStateGallery state="nothing" />);
    expect(screen.getByRole("heading", { level: 1, name: catalogGallery.title })).toBeTruthy();
  });

  it("draws the home page with no course as the whole page alone", () => {
    render(<CatalogStateGallery state="home-empty" />);
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
      home.heading,
    ]);
    expect(screen.getByText(courseList.empty)).toBeTruthy();
    expect(screen.getByText(home.steps.read.body)).toBeTruthy();
    expect(screen.queryByText(catalogGallery.title)).toBeNull();
    expect(duplicateIds()).toEqual([]);
  });

  it("draws the course list with no course as the whole page alone", () => {
    render(<CatalogStateGallery state="list-empty" />);
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
      courseList.heading,
    ]);
    expect(screen.getByText(courseList.empty)).toBeTruthy();
    expect(screen.queryByRole("listitem")).toBeNull();
    expect(duplicateIds()).toEqual([]);
  });

  it("draws the filled course list, with the longest title, as the whole page alone", () => {
    render(<CatalogStateGallery state="list-rows" />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("link", { name: catalogGallery.longCourse })).toBeTruthy();
    expect(screen.getByText(t("catalog.common.lessonCount", { count: 3 }))).toBeTruthy();
    expect(duplicateIds()).toEqual([]);
  });

  it("draws a course page with no outcomes as the whole page alone", () => {
    render(<CatalogStateGallery state="course" />);
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
      catalogGallery.sampleCourse,
    ]);
    expect(
      screen.getByText(t("catalog.coursePage.size", { lessons: 3, chapters: 2 })),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: coursePage.outcomesHeading })).toBeNull();
    expect(duplicateIds()).toEqual([]);
  });
});
