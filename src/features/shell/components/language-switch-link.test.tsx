// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type * as Navigation from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogs, MessagesProvider } from "@/messages/testing";
import type { Locale } from "@/messages/locale";
import { LanguageSwitchLink } from "./language-switch-link";

const navigation = vi.hoisted(() => ({ pathname: "/", search: "" }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof Navigation>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

afterEach(cleanup);

function renderAt(locale: Locale, pathname: string, search = "") {
  navigation.pathname = pathname;
  navigation.search = search;
  return render(
    <MessagesProvider locale={locale}>
      <LanguageSwitchLink />
    </MessagesProvider>,
  );
}

describe("the language switch", () => {
  it("[NFR-I18N-03] leads from an English page to the same page in Arabic, with its query", () => {
    renderAt("en", "/courses/python-basics", "x=1");
    const link = screen.getByRole("link", { name: catalogs.en.shell.languageSwitch });
    expect(link.getAttribute("href")).toBe("/ar/courses/python-basics?x=1");
    expect(link.getAttribute("hreflang")).toBe("ar");
    expect(link.getAttribute("lang")).toBe("ar");
  });

  it("[NFR-I18N-03] leads from an Arabic page to the English one through /en, which records the choice", () => {
    renderAt("ar", "/ar");
    const link = screen.getByRole("link", { name: catalogs.ar.shell.languageSwitch });
    expect(link.getAttribute("href")).toBe("/en");
    expect(link.getAttribute("hreflang")).toBe("en");
  });

  it("[NFR-I18N-03] is absent where the page exists in English only", () => {
    for (const pathname of ["/admin/courses", "/dev/workspace", "/admin"]) {
      const { container } = renderAt("en", pathname);
      expect(container.querySelector("a"), pathname).toBeNull();
      cleanup();
    }
  });
});
