// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExternalLink, LanguageSwitch, Link } from "@/ui";

// Next.js's link navigates on the client. jsdom has no router, so the mock
// marks what it renders, and the test can tell the two kinds of link apart.
vi.mock("next/link", () => ({
  default: ({ children, ...props }: { children: ReactNode; href: string }) => (
    <a data-client-navigation="" {...props}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

describe("Link", () => {
  it("[FR-AUTH-06] navigates on the client by default", () => {
    render(
      <Link href="/courses" variant="nav">
        Courses
      </Link>,
    );
    expect(
      screen.getByRole("link", { name: "Courses" }).hasAttribute("data-client-navigation"),
    ).toBe(true);
  });

  it("[FR-AUTH-06] makes a full-load link a plain anchor, so the page loads with its own headers", () => {
    render(
      <Link href="/sign-in?returnTo=%2F" variant="nav" current fullLoad>
        Sign in
      </Link>,
    );
    const link = screen.getByRole("link", { name: "Sign in" });
    expect(link.hasAttribute("data-client-navigation")).toBe(false);
    expect(link.getAttribute("href")).toBe("/sign-in?returnTo=%2F");
    expect(link.getAttribute("aria-current")).toBe("page");
    expect(link.classList.contains("border-accent")).toBe(true);
  });

  it("[NFR-A11Y-06] draws a muted link underlined in the muted color, never amber, with a 44 px target", () => {
    // docs/spec/13-lesson-declutter-plan.md section 1.5: previous and next.
    render(
      <Link href="/learn/python-basics/add" variant="muted">
        Next lesson
      </Link>,
    );
    const link = screen.getByRole("link", { name: "Next lesson" });
    expect([...link.classList]).toEqual(
      expect.arrayContaining(["min-h-target", "text-text-muted", "underline"]),
    );
    expect(link.className).not.toContain("accent");
  });

  it("[NFR-A11Y-06] draws a secondary link as a secondary button with a 44 px target", () => {
    render(
      <Link href="/admin/lessons/x/preview" variant="secondary">
        Preview
      </Link>,
    );
    const link = screen.getByRole("link", { name: "Preview" });
    expect(link.getAttribute("href")).toBe("/admin/lessons/x/preview");
    expect([...link.classList]).toEqual(
      expect.arrayContaining([
        "min-h-target",
        "min-w-target",
        "border-border-control",
        "no-underline",
      ]),
    );
  });

  it("[NFR-I18N-03] sets a header link in the nav size, the same as the language switch", () => {
    render(
      <>
        <Link href="/courses" variant="nav">
          Courses
        </Link>
        <LanguageSwitch href="/ar/courses" label="عربي" locale="ar" />
      </>,
    );
    expect(screen.getByRole("link", { name: "Courses" }).classList.contains("text-sm")).toBe(true);
    expect(screen.getByRole("link", { name: "عربي" }).classList.contains("text-sm")).toBe(true);
  });
});

describe("ExternalLink", () => {
  it("[FR-SYS-03] opens a link out in a new tab with no opener and no referrer, and says so after its text", () => {
    render(
      <ExternalLink href="https://docs.python.org/3/" newTabLabel="(opens in a new tab)">
        Python docs
      </ExternalLink>,
    );
    const link = screen.getByRole("link");
    // jsdom's name drops the space before the hidden words; the text keeps it.
    expect(link.textContent).toBe("Python docs (opens in a new tab)");
    expect(link.getAttribute("href")).toBe("https://docs.python.org/3/");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.hasAttribute("data-client-navigation")).toBe(false);
    expect([...link.classList]).toEqual(expect.arrayContaining(["text-accent", "underline"]));
    expect(link.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("[NFR-A11Y-06] draws the nav form in the footer's muted style, with a 44 px target, named by its whole message", () => {
    render(
      <ExternalLink
        href="https://www.youtube.com/@heap_dev"
        variant="nav"
        name="YouTube (opens in a new tab)"
      >
        YouTube
      </ExternalLink>,
    );
    const link = screen.getByRole("link", { name: "YouTube (opens in a new tab)" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.textContent).toBe("YouTube");
    expect([...link.classList]).toEqual(
      expect.arrayContaining([
        "min-h-target",
        "min-w-target",
        "text-sm",
        "text-text-muted",
        "no-underline",
      ]),
    );
    expect(link.className).not.toContain("text-accent");
    expect(link.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("[NFR-A11Y-06] draws the muted form underlined in the muted color, never amber, with a 44 px target", () => {
    render(
      <ExternalLink
        href="https://join.heapacademy.dev/"
        variant="muted"
        name="Community (opens in a new tab)"
      >
        Community
      </ExternalLink>,
    );
    const link = screen.getByRole("link", { name: "Community (opens in a new tab)" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect([...link.classList]).toEqual(
      expect.arrayContaining(["min-h-target", "text-text-muted", "underline"]),
    );
    expect(link.className).not.toContain("accent");
  });

  it("[NFR-A11Y-06] draws the secondary form as a secondary button with a 44 px target", () => {
    render(
      <ExternalLink
        href="https://join.heapacademy.dev/"
        variant="secondary"
        name="Join the community (opens in a new tab)"
      >
        Join the community
      </ExternalLink>,
    );
    const link = screen.getByRole("link", { name: "Join the community (opens in a new tab)" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect([...link.classList]).toEqual(
      expect.arrayContaining([
        "min-h-target",
        "min-w-target",
        "border-border-control",
        "no-underline",
      ]),
    );
  });
});
