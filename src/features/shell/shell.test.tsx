// @vitest-environment jsdom
import { act, cleanup, render as renderInPage, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { type ReactElement, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as Navigation from "next/navigation";
import { gallery } from "@/messages/gallery";
import { privacy, terms } from "@/messages/legal";
import { pageTitle } from "@/messages/shell";
import { catalogs, MessagesProvider } from "@/messages/testing";
import type { ErrorReporter } from "@/domain/client-error";
import { ErrorView, errorReference } from "./components/error-view";
import { GlobalErrorBody } from "./components/global-error-body";
import { LegalPage } from "./components/legal-page";
import { NotFoundView } from "./components/not-found-view";
import { PrimitiveGallery } from "./components/primitive-gallery";
// fonts.ts runs only under the Next.js compiler, so the test imports the
// modules directly rather than through index.ts.
import { FOOTER_LINKS, SiteFooter } from "./components/site-footer";
import { MainNavigation } from "./components/main-navigation";
import { LessonBar, SiteBar, SiteShell } from "./components/site-shell";
import { COURSES_PATH, LEADERBOARD_PATH } from "./main-pages";
import { SITE_LINKS, type SiteLinks } from "./site-links";

const { shell, system } = catalogs.en;
const { errorPage, notFound } = system;

/** A view inside the messages its components read. */
function render(ui: ReactElement) {
  return renderInPage(ui, { wrapper: MessagesProvider });
}

/** The same view in Arabic, as it is drawn under /ar. */
function renderArabic(ui: ReactElement) {
  return renderInPage(<MessagesProvider locale="ar">{ui}</MessagesProvider>);
}

const arabic = catalogs.ar;

// The footer reads the current address to mark its current link. The rest of
// the module stays real: next-intl's navigation is built from it, and its
// `usePathname` reads this one.
const navigation = vi.hoisted(() => ({ pathname: "/courses" }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof Navigation>()),
  usePathname: () => navigation.pathname,
}));

// The address check below loads the catalog's and the leaderboard's
// indexes, which are server modules.
vi.mock("server-only", () => ({}));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "", className: "" }) }));

beforeEach(() => {
  navigation.pathname = "/courses";
});
afterEach(cleanup);

/** A community address on a host the owner allowed, for the tests that set one. */
const COMMUNITY = "https://join.heapacademy.dev/";
const NO_LINKS: SiteLinks = { community: null, youtube: null, tiktok: null, instagram: null };

const REQUEST_ID = "9b2f6c1e-4a7d-4e0b-8f3a-2d5c7e9a1b4f";

function serverError(digest: string): Error {
  return Object.assign(new Error("An error occurred in the Server Components render."), { digest });
}

describe("not-found page", () => {
  it("[FR-SYS-01] says what happened and offers the home page", () => {
    render(<NotFoundView />);
    expect(screen.getByRole("heading", { level: 1, name: notFound.heading })).toBeTruthy();
    expect(screen.getByText(notFound.body)).toBeTruthy();
    expect(screen.getByRole("link", { name: notFound.homeLink }).getAttribute("href")).toBe("/");
  });

  it("[NFR-I18N-03] offers the Arabic home page on an Arabic page", () => {
    navigation.pathname = "/ar/nothing-here";
    renderArabic(<NotFoundView />);
    expect(
      screen.getByRole("link", { name: arabic.system.notFound.homeLink }).getAttribute("href"),
    ).toBe("/ar");
  });
});

describe("error page", () => {
  it("[FR-SYS-01] says what happened and lets the learner try again", async () => {
    const retry = vi.fn();
    render(
      <ErrorView
        error={new Error("boom")}
        retry={retry}
        report={() => Promise.resolve(undefined)}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: errorPage.heading })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: errorPage.retry }));
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: errorPage.homeLink }).getAttribute("href")).toBe("/");
  });

  it("[NFR-I18N-03] offers the Arabic home page on an Arabic page", () => {
    navigation.pathname = "/ar/courses";
    renderArabic(<ErrorView error={serverError("2741609137")} retry={() => undefined} />);
    expect(
      screen.getByRole("link", { name: arabic.system.errorPage.homeLink }).getAttribute("href"),
    ).toBe("/ar");
  });

  it("[FR-SYS-01] offers no way back to the home page when the home page is what failed", () => {
    navigation.pathname = "/";
    render(<ErrorView error={new Error("boom")} retry={() => undefined} />);
    expect(screen.getByRole("button", { name: errorPage.retry })).toBeTruthy();
    expect(screen.queryByRole("link", { name: errorPage.homeLink })).toBeNull();
  });

  it("[FR-SYS-01] [NFR-OBS-01] shows the server's digest as the reference", () => {
    render(<ErrorView error={serverError("2741609137")} retry={() => undefined} />);
    const reference = screen.getByText("2741609137");
    expect(reference.tagName).toBe("CODE");
    expect(reference.closest("p")?.textContent).toBe(`${errorPage.referenceLabel} 2741609137`);
    expect(screen.getByText(errorPage.referenceHint)).toBeTruthy();
  });

  it("[FR-SYS-01] [NFR-OBS-01] does not report a server error, which the server has logged", () => {
    const report = vi.fn<ErrorReporter>(() => Promise.resolve(REQUEST_ID));
    render(<ErrorView error={serverError("2741609137")} retry={() => undefined} report={report} />);
    expect(report).not.toHaveBeenCalled();
  });

  it("[FR-SYS-01] [NFR-OBS-01] [NFR-OBS-02] reports a browser error once, then shows the server's request ID", async () => {
    window.history.replaceState(null, "", "/courses/python?email=ada%40example.com#top");
    const report = vi.fn<ErrorReporter>(() => Promise.resolve(REQUEST_ID));
    render(
      <StrictMode>
        <ErrorView
          error={new Error("thrown in the browser")}
          retry={() => undefined}
          report={report}
        />
      </StrictMode>,
    );
    const reference = await screen.findByText(REQUEST_ID);
    expect(reference.tagName).toBe("CODE");
    expect(reference.closest("p")?.textContent).toBe(`${errorPage.referenceLabel} ${REQUEST_ID}`);
    expect(screen.getByText(errorPage.referenceHint)).toBeTruthy();
    expect(report).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledWith({ code: "unexpected-exception", route: "/courses/python" });
  });

  it("[FR-SYS-01] lets the reference wrap only after its hyphens, and copies it unchanged", async () => {
    render(
      <ErrorView
        error={new Error("thrown in the browser")}
        retry={() => undefined}
        report={() => Promise.resolve(REQUEST_ID)}
      />,
    );
    const reference = await screen.findByText(REQUEST_ID);
    expect(reference.textContent).toBe(REQUEST_ID);
    expect(reference.innerHTML).toBe(REQUEST_ID.split("-").join("-<wbr>"));
    expect(reference.className.split(/\s+/)).not.toContain("break-all");
  });

  it("[FR-SYS-01] shows no reference while the report is on its way, or when it fails", async () => {
    let settle: (reference: string | undefined) => void = () => undefined;
    const report = vi.fn<ErrorReporter>(
      () =>
        new Promise((resolve) => {
          settle = resolve;
        }),
    );
    render(
      <ErrorView
        error={new Error("thrown in the browser")}
        retry={() => undefined}
        report={report}
      />,
    );
    expect(screen.queryByText(errorPage.referenceLabel, { exact: false })).toBeNull();
    await act(async () => {
      settle(undefined);
      await Promise.resolve();
    });
    expect(report).toHaveBeenCalledOnce();
    expect(screen.queryByText(errorPage.referenceLabel, { exact: false })).toBeNull();
    expect(screen.queryByText(errorPage.referenceHint)).toBeNull();
  });

  it("[FR-SYS-01] [NFR-OBS-01] reports a new error again and never shows the reference of the one before", async () => {
    const answers = [Promise.resolve(REQUEST_ID), new Promise<string | undefined>(() => undefined)];
    const report = vi.fn<ErrorReporter>(() => answers.shift() ?? Promise.resolve(undefined));
    const { rerender } = render(
      <ErrorView error={new Error("first")} retry={() => undefined} report={report} />,
    );
    await screen.findByText(REQUEST_ID);
    rerender(<ErrorView error={new Error("second")} retry={() => undefined} report={report} />);
    expect(report).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(REQUEST_ID)).toBeNull();
  });

  it("[FR-SYS-01] [NFR-OBS-01] takes the digest as the reference, and invents nothing", () => {
    expect(errorReference(serverError("123"))).toBe("123");
    expect(errorReference(serverError(""))).toBeUndefined();
    expect(errorReference("a thrown string")).toBeUndefined();
    expect(errorReference(new Error("x"))).toBeUndefined();
  });
});

describe("site shell", () => {
  it("[NFR-A11Y-03] puts the skip link first and points it at the main landmark", async () => {
    render(
      <SiteShell bar={<SiteBar />} account={<a href="/sign-in">Account</a>}>
        <p>Content</p>
      </SiteShell>,
    );
    await userEvent.tab();
    const skip = screen.getByRole("link", { name: shell.skipLink });
    expect(document.activeElement).toBe(skip);
    expect(skip.getAttribute("href")).toBe("#main");
    expect(screen.getByRole("main").id).toBe("main");
  });

  it("[ADR-0031] shows the wordmark as live text linking home, and a banner landmark", () => {
    render(
      <SiteShell bar={<SiteBar />} account={<a href="/sign-in">Account</a>}>
        <p>Content</p>
      </SiteShell>,
    );
    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.getByRole("link", { name: shell.productName }).getAttribute("href")).toBe("/");
  });

  it("[NFR-I18N-03] links the wordmark to the Arabic home page on an Arabic page", () => {
    navigation.pathname = "/ar/courses";
    renderArabic(
      <SiteShell bar={<SiteBar />} account={null}>
        <p>Content</p>
      </SiteShell>,
    );
    expect(screen.getByRole("link", { name: arabic.shell.productName }).getAttribute("href")).toBe(
      "/ar",
    );
  });

  it("[FR-AUTH-05] puts the account control in a labelled navigation landmark in the header", () => {
    render(
      <SiteShell bar={<SiteBar />} account={<a href="/sign-in">Account</a>}>
        <p>Content</p>
      </SiteShell>,
    );
    const nav = screen.getByRole("navigation", { name: shell.accountNavigation });
    expect(screen.getByRole("banner").contains(nav)).toBe(true);
    expect(nav.textContent).toBe("Account");
  });

  // docs/spec/15-leaderboard-and-frames-plan.md section 2.2: two links, Courses then Leaderboard.
  it("[FR-CAT-01] [FR-LDB-01] puts the site's own pages in a main navigation landmark after the wordmark", () => {
    render(
      <SiteShell bar={<SiteBar />} account={<a href="/sign-in">Account</a>}>
        <p>Content</p>
      </SiteShell>,
    );
    const nav = screen.getByRole("navigation", { name: shell.mainNavigation });
    expect(screen.getByRole("banner").contains(nav)).toBe(true);
    const inNav = within(nav).getAllByRole("link");
    expect(inNav.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [catalogs.en.catalog.common.coursesLink, "/courses"],
      [shell.leaderboardLink, "/leaderboard"],
    ]);
    const links = screen.getAllByRole("link").map((link) => link.textContent);
    expect(links.indexOf(catalogs.en.catalog.common.coursesLink)).toBe(
      links.indexOf(shell.productName) + 1,
    );
  });
});

// Moved from the catalog's tests with CoursesNavLink, which this replaced
// (docs/spec/15-leaderboard-and-frames-plan.md section 2.2).
describe("the main navigation", () => {
  const current = () =>
    screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page")
      .map((link) => link.textContent);

  it("[FR-CAT-01] marks Courses as the current page on the course list only", () => {
    navigation.pathname = "/courses";
    render(<MainNavigation />);
    expect(current()).toEqual([catalogs.en.catalog.common.coursesLink]);
    cleanup();
    navigation.pathname = "/courses/python-basics";
    render(<MainNavigation />);
    expect(current()).toEqual([]);
  });

  it("[FR-LDB-01] marks Leaderboard as the current page on the leaderboard only", () => {
    navigation.pathname = "/leaderboard";
    render(<MainNavigation />);
    expect(current()).toEqual([shell.leaderboardLink]);
    cleanup();
    navigation.pathname = "/profile";
    render(<MainNavigation />);
    expect(current()).toEqual([]);
  });

  it("[NFR-I18N-03] links to the Arabic pages, and marks the current one", () => {
    navigation.pathname = "/ar/leaderboard";
    renderArabic(<MainNavigation />);
    expect(
      screen.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      [arabic.catalog.common.coursesLink, "/ar/courses"],
      [arabic.shell.leaderboardLink, "/ar/leaderboard"],
    ]);
    expect(current()).toEqual([arabic.shell.leaderboardLink]);
  });

  it("[FR-CAT-01] [FR-LDB-01] uses the same addresses as the catalog and the leaderboard", async () => {
    const catalog = await import("@/features/catalog");
    const leaderboard = await import("@/features/leaderboard");
    expect(COURSES_PATH).toBe(catalog.COURSES_PATH);
    expect(LEADERBOARD_PATH).toBe(leaderboard.LEADERBOARD_PATH);
  });
});

describe("lesson bar", () => {
  const bar = (
    <LessonBar
      breadcrumbLabel="Where this lesson is"
      course={{ href: "/courses/python", title: "Python" }}
      chapter={{ title: "Input and output" }}
      place="Lesson 2 of 4"
      title="Say hello"
      progress={<p>1/4</p>}
    />
  );

  it("[FR-WSP-01] is one compact bar in the banner: the breadcrumb, the lesson's title as the h1, the account control", () => {
    render(
      <SiteShell bar={bar} account={<a href="/sign-in">Account</a>}>
        <p>Content</p>
      </SiteShell>,
    );
    const banner = screen.getByRole("banner");
    const crumbs = within(banner).getByRole("navigation", { name: "Where this lesson is" });
    expect(within(crumbs).getByRole("link", { name: "Python" }).getAttribute("href")).toBe(
      "/courses/python",
    );
    expect(crumbs.textContent).toContain("Input and output");
    expect(crumbs.textContent).toContain("Lesson 2 of 4");
    // The separator goes with the chapter, so a wrapped breadcrumb never ends
    // a line on it: the course's item holds only its link.
    const [course, chapter] = within(crumbs).getAllByRole("listitem");
    expect(course?.textContent).toBe("Python");
    expect(chapter?.querySelector("[aria-hidden='true']")?.textContent).toBe("/");
    expect(within(banner).getByRole("heading", { level: 1 }).textContent).toBe("Say hello");
    expect(within(banner).getByText("1/4")).toBeTruthy();
    expect(within(banner).getByRole("navigation", { name: shell.accountNavigation })).toBeTruthy();
    // The wordmark row is replaced, not stacked above the bar.
    expect(screen.queryByRole("link", { name: shell.productName })).toBeNull();
    expect(screen.queryByRole("navigation", { name: shell.mainNavigation })).toBeNull();
  });

  it("[NFR-I18N-04] marks an English course, chapter and title on an Arabic page", () => {
    const english = { lang: "en" as const, dir: "ltr" as const };
    renderArabic(
      <LessonBar
        breadcrumbLabel="موقع هذا الدرس"
        course={{ href: "/ar/courses/python", title: "Python", language: english }}
        chapter={{ title: "Input and output", language: english }}
        place="الدرس 2 من 4"
        title="Say hello"
        titleLanguage={english}
      />,
    );
    expect(screen.getByRole("link", { name: "Python" }).getAttribute("lang")).toBe("en");
    expect(screen.getByText("Input and output").getAttribute("dir")).toBe("ltr");
    // The heading keeps the page's direction; only the title's text is English.
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.getAttribute("dir")).toBeNull();
    expect(heading.querySelector("span")?.getAttribute("lang")).toBe("en");
    expect(heading.querySelector("span")?.getAttribute("dir")).toBe("ltr");
  });
});

describe("site footer", () => {
  it("[FR-SYS-03] is the contentinfo landmark, after main, with the privacy and terms links", () => {
    render(
      <SiteShell bar={<SiteBar />} account={null}>
        <p>Content</p>
      </SiteShell>,
    );
    const footer = screen.getByRole("contentinfo");
    const main = screen.getByRole("main");
    expect(main.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(main.contains(footer)).toBe(false);
    // The links out sit in their own nav (docs/spec/14-launch-gaps-plan.md section 3.2).
    const links = within(footer)
      .getAllByRole("link")
      .filter((link) => link.closest("nav") === null);
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [shell.footer.privacy, "/privacy"],
      [shell.footer.terms, "/terms"],
    ]);
    for (const link of links) expect(link.getAttribute("aria-current")).toBeNull();
  });

  it("[FR-SYS-03] ends with the links out that are set, in their own nav, each opening a new tab", () => {
    render(<SiteFooter />);
    const footer = screen.getByRole("contentinfo");
    const follow = within(footer).getByRole("navigation", { name: shell.footer.follow });
    const links = within(follow).getAllByRole("link");
    // The community address is not set yet (plan section 4, O-2).
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [shell.footer.youtube, SITE_LINKS.youtube],
      [shell.footer.tiktok, SITE_LINKS.tiktok],
      [shell.footer.instagram, SITE_LINKS.instagram],
    ]);
    for (const link of links) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link.getAttribute("aria-label")).toBe(
        shell.newTab.replace("{label}", link.textContent ?? ""),
      );
    }
    // The legal links come first.
    const privacyLink = within(footer).getByRole("link", { name: shell.footer.privacy });
    expect(
      privacyLink.compareDocumentPosition(follow) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("[FR-SYS-03] shows the community link first when it is set", () => {
    render(<SiteFooter links={{ ...SITE_LINKS, community: COMMUNITY }} />);
    const follow = screen.getByRole("navigation", { name: shell.footer.follow });
    expect(
      within(follow)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      [shell.footer.community, COMMUNITY],
      [shell.footer.youtube, SITE_LINKS.youtube],
      [shell.footer.tiktok, SITE_LINKS.tiktok],
      [shell.footer.instagram, SITE_LINKS.instagram],
    ]);
  });

  it("[FR-SYS-03] shows the community link alone when it is the only one set", () => {
    render(<SiteFooter links={{ ...NO_LINKS, community: COMMUNITY }} />);
    const follow = screen.getByRole("navigation", { name: shell.footer.follow });
    expect(
      within(follow)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([shell.footer.community]);
  });

  it("[FR-SYS-03] draws no nav and no room for one when no link out is set", () => {
    render(<SiteFooter links={NO_LINKS} />);
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).queryByRole("navigation")).toBeNull();
    expect(
      within(footer)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([shell.footer.privacy, shell.footer.terms]);
    // Only the legal list is in the footer's row.
    expect(footer.firstElementChild?.children).toHaveLength(1);
  });

  it("[NFR-I18N-03] names the links out and their nav in Arabic on an Arabic page", () => {
    renderArabic(<SiteFooter links={{ ...SITE_LINKS, community: COMMUNITY }} />);
    const follow = screen.getByRole("navigation", { name: arabic.shell.footer.follow });
    expect(
      within(follow)
        .getAllByRole("link")
        .map((link) => link.getAttribute("aria-label")),
    ).toEqual(
      [
        arabic.shell.footer.community,
        arabic.shell.footer.youtube,
        arabic.shell.footer.tiktok,
        arabic.shell.footer.instagram,
      ].map((label) => arabic.shell.newTab.replace("{label}", label)),
    );
  });

  it("[FR-SYS-03] links only to pages that exist under src/app", () => {
    for (const { href } of FOOTER_LINKS) {
      expect(
        existsSync(join(process.cwd(), "src", "app", "[locale]", href, "page.tsx")),
        href,
      ).toBe(true);
    }
  });

  it("[FR-SYS-03] marks the link of the page that is open", () => {
    navigation.pathname = "/terms";
    render(<SiteFooter />);
    const footer = screen.getByRole("contentinfo");
    expect(
      within(footer).getByRole("link", { name: shell.footer.terms }).getAttribute("aria-current"),
    ).toBe("page");
    expect(
      within(footer).getByRole("link", { name: shell.footer.privacy }).getAttribute("aria-current"),
    ).toBeNull();
  });

  it("[NFR-I18N-03] links to the Arabic pages on an Arabic page, and marks the one that is open", () => {
    navigation.pathname = "/ar/privacy";
    renderArabic(<SiteFooter />);
    const links = within(screen.getByRole("contentinfo"))
      .getAllByRole("link")
      .filter((link) => link.closest("nav") === null);
    expect(
      links.map((link) => [
        link.textContent,
        link.getAttribute("href"),
        link.getAttribute("aria-current"),
      ]),
    ).toEqual([
      [arabic.shell.footer.privacy, "/ar/privacy", "page"],
      [arabic.shell.footer.terms, "/ar/terms", null],
    ]);
  });

  // The lesson workspace's footer slot gives nothing (docs/spec/13-lesson-declutter-plan.md
  // section 2.7; src/app/footer-slot.test.tsx covers which pages do).
  it("[FR-SYS-03] draws no footer when the page's footer slot gives none", () => {
    render(
      <SiteShell bar={<SiteBar />} account={null} footer={null}>
        <p>Content</p>
      </SiteShell>,
    );
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.queryByRole("contentinfo")).toBeNull();
  });

  it("[FR-SYS-03] is on the page that replaces a failed root layout", () => {
    render(<GlobalErrorBody error={new Error("layout failed")} retry={() => undefined} />);
    expect(screen.getByRole("heading", { level: 1, name: errorPage.heading })).toBeTruthy();
    const footer = screen.getByRole("contentinfo");
    expect(screen.getByRole("main").contains(footer)).toBe(false);
    // With the links out that are set (docs/spec/14-launch-gaps-plan.md section 3.2).
    expect(
      within(footer)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/privacy", "/terms", SITE_LINKS.youtube, SITE_LINKS.tiktok, SITE_LINKS.instagram]);
  });
});

describe("legal pages", () => {
  for (const content of [privacy, terms]) {
    it(`[FR-SYS-03] shows the ${content.title} with its date and every section in order`, () => {
      const { container } = render(<LegalPage content={content} />);
      expect(screen.getByRole("heading", { level: 1, name: content.title })).toBeTruthy();
      const time = container.querySelector("time");
      expect(time?.getAttribute("dateTime")).toBe(content.updated.iso);
      expect(time?.closest("p")?.textContent).toBe(
        `${content.updated.label} ${content.updated.text}`,
      );
      expect(screen.getByText(content.intro)).toBeTruthy();
      const headings = screen.getAllByRole("heading", { level: 2 });
      expect(headings.map((heading) => heading.textContent)).toEqual(
        content.sections.map((section) => section.heading),
      );
      // Only the page's own landmarks: the sections are not regions.
      expect(screen.queryAllByRole("region")).toEqual([]);
      for (const section of content.sections) {
        const heading = screen.getByRole("heading", { level: 2, name: section.heading });
        const body = heading.closest("section");
        if (body === null) throw new Error(`${section.heading} is not in a section`);
        for (const block of section.blocks) {
          if (block.kind === "paragraph") {
            expect(within(body).getByText(block.text).tagName).toBe("P");
          } else if (block.kind === "list") {
            const items = within(body)
              .getAllByRole("listitem")
              .map((item) => item.textContent);
            for (const item of block.items) expect(items).toContain(item);
          } else {
            const link = within(body).getByRole("link", { name: block.label });
            expect(link.getAttribute("href")).toBe(block.href);
            expect(link.closest("p")?.textContent).toBe(
              `${block.before}${block.label}${block.after}`,
            );
          }
        }
      }
    });
  }
});

describe("legal pages in Arabic", () => {
  it("[NFR-I18N-03] writes the date line in English, inside the English text, so it reads in order", () => {
    navigation.pathname = "/ar/privacy";
    const { container } = renderArabic(<LegalPage content={privacy} />);
    const line = container.querySelector("time")?.closest("p");
    // The date of docs/spec/15-leaderboard-and-frames-plan.md section 2.8's change.
    expect(line?.textContent).toBe("Last updated 9 December 2026");
    expect(line?.closest("[lang]")?.getAttribute("lang")).toBe("en");
  });

  it("[NFR-I18N-03] keeps a link to another page of the site in Arabic", () => {
    navigation.pathname = "/ar/terms";
    renderArabic(<LegalPage content={terms} />);
    const links = terms.sections
      .flatMap((section) => section.blocks)
      .flatMap((block) => (block.kind === "link" && block.href.startsWith("/") ? [block] : []));
    expect(links.length).toBeGreaterThan(0);
    for (const block of links) {
      expect(screen.getByRole("link", { name: block.label }).getAttribute("href")).toBe(
        `/ar${block.href}`,
      );
    }
  });
});

describe("page title", () => {
  it("[FR-SYS-01] builds the error pages' title from the one template", () => {
    expect(pageTitle(shell.titleTemplate, errorPage.title)).toBe(
      `${errorPage.title} | ${shell.productName}`,
    );
    expect(shell.titleTemplate).toContain("%s");
  });

  it("[ADR-0014] keeps a dollar sign in a title as written", () => {
    expect(pageTitle(shell.titleTemplate, "Cost: $' and $&")).toBe(
      `Cost: $' and $& | ${shell.productName}`,
    );
  });
});

describe("primitive gallery", () => {
  it("[ADR-0014] shows the button with an icon and the full-width button", () => {
    render(<PrimitiveGallery />);
    const withIcon = screen
      .getAllByRole("button", { name: gallery.run })
      .filter((button) => button.querySelector('[aria-hidden="true"] svg') !== null);
    // Run is a secondary action (DESIGN.md section 4.5), so it is shown only as one.
    expect(withIcon).toHaveLength(1);
    expect(withIcon[0]?.className.split(/\s+/)).not.toContain("bg-accent");
    const fullWidth = screen
      .getAllByRole("button", { name: gallery.check })
      .filter((button) => button.className.split(/\s+/).includes("w-full"));
    expect(fullWidth).toHaveLength(1);
  });
});
