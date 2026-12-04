import type * as NextIntl from "next-intl";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: () => Promise.resolve() }));
// What next-intl's server side gives the layout on a page: the locale from
// the proxy, and the provider that hands the messages to client components.
const intl = vi.hoisted(() => ({ locale: "en" as "en" | "ar" }));
vi.mock("next-intl/server", async () => {
  const { serverMessages } = await import("@/messages/testing");
  return serverMessages(() => intl.locale);
});
vi.mock("next-intl", async (original) => {
  const actual = await original<typeof NextIntl>();
  const { MessagesProvider } = await import("@/messages/testing");
  return {
    ...actual,
    NextIntlClientProvider: ({ children }: { children: ReactNode }) => (
      <MessagesProvider locale={intl.locale}>{children}</MessagesProvider>
    ),
  };
});

const LESSON = "00000000-0000-4000-8000-00000000000a";

vi.mock("@/features/auth", () => ({
  AccountControl: () => null,
  accountLessons: () => Promise.resolve([LESSON]),
  guestInvitation: () => Promise.resolve(null),
}));
vi.mock("@/features/catalog", () => ({
  CoursesNavLink: () => <a href="/courses">courses</a>,
  SITE_ORIGIN: "http://x.test",
}));
vi.mock("@/features/shell", () => ({
  fontVariables: (locale: string) => `fonts-${locale}`,
  LanguageSwitchLink: () => <a href="/ar">switch</a>,
  SiteBar: ({ navigation }: { navigation: ReactNode }) => <nav>site bar {navigation}</nav>,
  SiteShell: ({
    bar,
    languageSwitch,
    children,
  }: {
    bar: ReactNode;
    languageSwitch: ReactNode;
    children: ReactNode;
  }) => (
    <>
      <header>{bar}</header>
      <aside>{languageSwitch}</aside>
      {children}
    </>
  ),
}));
// Async server component with its own test; renderToString cannot wait for it.
vi.mock("@/features/system", () => ({ CspNonceMeta: () => null }));

const { default: RootLayout } = await import("./layout");
const { useDeviceCompletions } = await import("@/features/progress");

function Probe() {
  return <p>{[...(useDeviceCompletions() ?? [])].join(" ")}</p>;
}

describe("the root layout", () => {
  it("[FR-PRG-02] hands the account's lessons to the page it renders", async () => {
    expect(renderToString(await RootLayout({ children: <Probe />, bar: null }))).toContain(
      `<p>${LESSON}</p>`,
    );
  });

  // Next.js renders a not-found page without the `bar` slot, so the header
  // would lose the wordmark and the site's pages (WP-8.2).
  it("[NFR-A11Y-03] keeps the site's bar when the page has no bar of its own", async () => {
    const html = renderToString(await RootLayout({ children: null, bar: undefined }));
    expect(html).toContain('<header><nav>site bar <a href="/courses">courses</a></nav></header>');
  });

  it("[NFR-A11Y-03] shows the page's own bar when it has one", async () => {
    const html = renderToString(await RootLayout({ children: null, bar: <p>lesson bar</p> }));
    expect(html).toContain("<header><p>lesson bar</p></header>");
  });

  it("[NFR-I18N-03] sets English, left to right, on an English page", async () => {
    intl.locale = "en";
    const html = renderToString(await RootLayout({ children: null, bar: null }));
    expect(html).toMatch(/<html lang="en" dir="ltr" class="fonts-en">/);
    expect(html).toContain('<aside><a href="/ar">switch</a></aside>');
  });

  it("[NFR-I18N-03] sets Arabic, right to left, with the Arabic font, on an Arabic page", async () => {
    intl.locale = "ar";
    const html = renderToString(await RootLayout({ children: null, bar: null }));
    intl.locale = "en";
    expect(html).toMatch(/<html lang="ar" dir="rtl" class="fonts-ar">/);
  });
});
