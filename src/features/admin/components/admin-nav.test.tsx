// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { adminNav as words } from "@/messages/admin";
import { AdminNav } from "./admin-nav";

// The dashboard's header (docs/spec/10-redesign-plan.md section 5): Content
// and Learners, the current one marked for assistive technology.

const navigation = vi.hoisted(() => ({ pathname: "/admin" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));

afterEach(cleanup);

describe("AdminNav", () => {
  it.each([
    ["/admin", words.content],
    ["/admin/lessons/00000000-0000-4000-8000-000000000e01", words.content],
    ["/admin/learners", words.learners],
  ])("on %s marks %s as the current page", (pathname, current) => {
    navigation.pathname = pathname;
    render(<AdminNav />);
    const nav = screen.getByRole("navigation", { name: words.label });
    expect(nav.querySelector("[aria-current='page']")?.textContent).toBe(current);
    expect(screen.getByRole("link", { name: words.content }).getAttribute("href")).toBe("/admin");
    expect(screen.getByRole("link", { name: words.learners }).getAttribute("href")).toBe(
      "/admin/learners",
    );
  });
});
