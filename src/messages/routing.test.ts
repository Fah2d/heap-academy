import { describe, expect, it } from "vitest";
import { isLocalizedPath, localizedPath, pathWithoutLocale, switchLocalePath } from "./routing";

describe("locale addresses", () => {
  it("[NFR-I18N-03] keeps English addresses unprefixed and puts Arabic under /ar", () => {
    expect(localizedPath("en", "/courses")).toBe("/courses");
    expect(localizedPath("ar", "/courses")).toBe("/ar/courses");
    expect(localizedPath("ar", "/")).toBe("/ar");
  });

  it("[NFR-I18N-03] finds the page's own path under a locale prefix", () => {
    expect(pathWithoutLocale("/ar/learn/a/b")).toBe("/learn/a/b");
    expect(pathWithoutLocale("/ar")).toBe("/");
    expect(pathWithoutLocale("/courses")).toBe("/courses");
    expect(pathWithoutLocale("/arabic")).toBe("/arabic");
  });

  it("[NFR-I18N-03] switches language on the same page, query kept, always with a prefix", () => {
    expect(switchLocalePath("/courses", "?x=1", "ar")).toBe("/ar/courses?x=1");
    expect(switchLocalePath("/ar/courses", "", "en")).toBe("/en/courses");
    expect(switchLocalePath("/", "", "ar")).toBe("/ar");
    expect(switchLocalePath("/ar", "", "en")).toBe("/en");
  });

  it("[NFR-I18N-03] leaves the admin area, route handlers, crawler files and files in public/ outside the locale segment", () => {
    for (const path of ["/admin", "/admin/courses/x", "/api/health", "/auth/callback", "/dev/x"]) {
      expect(isLocalizedPath(path), path).toBe(false);
    }
    for (const path of [
      "/robots.txt",
      "/sitemap.xml",
      "/favicon.ico",
      "/third-party/google/sign-in-with-google-dark.svg",
      "/ar/file.txt",
    ])
      expect(isLocalizedPath(path), path).toBe(false);
    for (const path of ["/", "/courses", "/ar/sign-in", "/administrator", "/third-partyx"]) {
      expect(isLocalizedPath(path), path).toBe(true);
    }
  });
});
