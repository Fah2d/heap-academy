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
  SITE_ORIGIN: "http://x.test",
}));
vi.mock("@/features/shell", () => ({
  fontVariables: (locale: string) => `fonts-${locale}`,
  LanguageSwitchLink: () => <a href="/ar">switch</a>,
  // The bar draws its own links (docs/spec/15-leaderboard-and-frames-plan.md
  // section 2.2); shell.test.tsx checks them with the real one.
  SiteBar: () => <nav>site bar</nav>,
  SiteFooter: () => <p>site footer</p>,
  SiteShell: ({
    bar,
    languageSwitch,
    footer,
    children,
  }: {
    bar: ReactNode;
    languageSwitch: ReactNode;
    footer: ReactNode;
    children: ReactNode;
  }) => (
    <>
      <header>{bar}</header>
      <aside>{languageSwitch}</aside>
      {children}
      <footer>{footer}</footer>
    </>
  ),
}));
// Async server component with its own test; renderToString cannot wait for it.
vi.mock("@/features/system", () => ({ CspNonceMeta: () => null }));

const { default: RootLayout } = await import("./layout");
const { useDeviceCompletions } = await import("@/features/progress");

// What the workspace's footer slot renders: nothing.
function EmptySlot() {
  return null;
}

function Probe() {
  return <p>{[...(useDeviceCompletions() ?? [])].join(" ")}</p>;
}

describe("the root layout", () => {
  it("[FR-PRG-02] hands the account's lessons to the page it renders", async () => {
    expect(
      renderToString(await RootLayout({ children: <Probe />, bar: null, footer: null })),
    ).toContain(`<p>${LESSON}</p>`);
  });

  // Next.js renders a not-found page without the `bar` slot, so the header
  // would lose the wordmark and the site's pages (WP-8.2).
  it("[NFR-A11Y-03] keeps the site's bar when the page has no bar of its own", async () => {
    const html = renderToString(await RootLayout({ children: null, bar: undefined, footer: null }));
    expect(html).toContain("<header><nav>site bar</nav></header>");
  });

  it("[NFR-A11Y-03] shows the page's own bar when it has one", async () => {
    const html = renderToString(
      await RootLayout({ children: null, bar: <p>lesson bar</p>, footer: null }),
    );
    expect(html).toContain("<header><p>lesson bar</p></header>");
  });

  // The workspace's footer slot renders nothing (docs/spec/13-lesson-declutter-plan.md
  // section 2.7); a not-found page has no slot, and keeps the footer.
  it("[FR-SYS-03] keeps the site's footer when the page has no footer slot", async () => {
    const html = renderToString(await RootLayout({ children: null, bar: null, footer: undefined }));
    expect(html).toContain("<footer><p>site footer</p></footer>");
  });

  it("[FR-SYS-03] draws what the footer slot gives, and nothing when it gives nothing", async () => {
    const slot = renderToString(
      await RootLayout({ children: null, bar: null, footer: <p>slot footer</p> }),
    );
    expect(slot).toContain("<footer><p>slot footer</p></footer>");
    const empty = renderToString(
      await RootLayout({ children: null, bar: null, footer: <EmptySlot /> }),
    );
    expect(empty).toContain("<footer></footer>");
  });

  it("[NFR-I18N-03] sets English, left to right, on an English page", async () => {
    intl.locale = "en";
    const html = renderToString(await RootLayout({ children: null, bar: null, footer: null }));
    expect(html).toMatch(/<html lang="en" dir="ltr" class="fonts-en">/);
    expect(html).toContain('<aside><a href="/ar">switch</a></aside>');
  });

  it("[NFR-I18N-03] sets Arabic, right to left, with the Arabic font, on an Arabic page", async () => {
    intl.locale = "ar";
    const html = renderToString(await RootLayout({ children: null, bar: null, footer: null }));
    intl.locale = "en";
    expect(html).toMatch(/<html lang="ar" dir="rtl" class="fonts-ar">/);
  });
});
