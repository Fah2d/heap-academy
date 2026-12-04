// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Breadcrumb } from "@/ui";

// jsdom has no Next.js router; the mock marks the links it renders.
vi.mock("next/link", () => ({
  default: ({ children, ...props }: { children: ReactNode; href: string }) => (
    <a data-client-navigation="" {...props}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

const items = [
  { label: "Courses", href: "/courses" },
  { label: "Python basics", href: "/courses/python-basics" },
  { label: "Variables", href: "/courses/python-basics/variables" },
];

describe("Breadcrumb", () => {
  it("[ADR-0014] is a named navigation landmark with an ordered list", () => {
    render(<Breadcrumb label="Breadcrumb" items={items} />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(nav).getByRole("list").tagName).toBe("OL");
    expect(within(nav).getAllByRole("listitem")).toHaveLength(3);
  });

  it("[ADR-0014] marks the last item as the current page and does not link it", () => {
    render(<Breadcrumb label="Breadcrumb" items={items} />);
    const current = screen.getByText("Variables");
    expect(current.getAttribute("aria-current")).toBe("page");
    expect(current.closest("a")).toBeNull();
    expect(screen.getByRole("link", { name: "Courses" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Python basics" }).getAttribute("href")).toBe(
      "/courses/python-basics",
    );
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("[NFR-I18N-02] hides the separators, which read the same in both directions", () => {
    const { container } = render(<Breadcrumb label="Breadcrumb" items={items} />);
    const separators = [...container.querySelectorAll('[aria-hidden="true"]')];
    expect(separators.map((node) => node.textContent)).toEqual(["/", "/"]);
  });

  it("[NFR-A11Y-06] gives each link the 44 px target", () => {
    render(<Breadcrumb label="Breadcrumb" items={items} />);
    expect(screen.getByRole("link", { name: "Courses" }).className).toContain("min-h-target");
  });
});
