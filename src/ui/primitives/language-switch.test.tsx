// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageSwitch } from "@/ui";

// If the switch used Next.js's link, this mock would mark it: it must not.
vi.mock("next/link", () => ({
  default: () => <a data-client-navigation="">client link</a>,
}));

afterEach(cleanup);

describe("LanguageSwitch", () => {
  it("[NFR-I18N-03] is a real anchor that loads the other language's document", () => {
    render(<LanguageSwitch href="/ar/courses" label="العربية" locale="ar" />);
    const link = screen.getByRole("link", { name: "العربية" });
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/ar/courses");
    expect(link.hasAttribute("data-client-navigation")).toBe(false);
  });

  it("[NFR-I18N-03] names the target language with hreflang and lang", () => {
    render(<LanguageSwitch href="/courses" label="English" locale="en" />);
    const link = screen.getByRole("link", { name: "English" });
    expect(link.getAttribute("hreflang")).toBe("en");
    expect(link.getAttribute("lang")).toBe("en");
  });

  it("[NFR-A11Y-06] is a 44 px target styled as a header link", () => {
    render(<LanguageSwitch href="/ar" label="العربية" locale="ar" />);
    const classes = screen.getByRole("link").className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining([
        "min-h-target",
        "min-w-target",
        "text-text-muted",
        "hover:text-text",
      ]),
    );
  });
});
