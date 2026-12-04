// @vitest-environment jsdom
import { cleanup, render as renderInPage, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type * as Navigation from "next/navigation";
import { catalogs, MessagesProvider } from "@/messages/testing";
import { AccountControl } from "./account-control";
import { ProfileNavLink } from "./profile-nav-link";

const account = catalogs.en.account;

// `viewer` is a server module; its guard throws outside a server build.
vi.mock("server-only", () => ({}));
const { pageIdentity } = vi.hoisted(() => ({ pageIdentity: vi.fn() }));
vi.mock("@/infrastructure/auth/page-identity", () => ({ pageIdentity }));
vi.mock("../server/actions", () => ({ signOut: vi.fn() }));
vi.mock("@/features/progress", () => ({
  SignedInProgressSync: () => <span data-testid="sync" />,
  deviceProgress: () => ({ clear: vi.fn() }),
}));
vi.mock("next-intl/server", async () => {
  const { serverMessages } = await import("@/messages/testing");
  return serverMessages();
});
// The rest of the module stays real: next-intl's navigation is built from it.
const navigation = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof Navigation>()),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  navigation.pathname = "/";
});

/** The control as a page draws it: inside the messages its client parts read. */
function render(ui: ReactElement) {
  return renderInPage(ui, { wrapper: MessagesProvider });
}

describe("[FR-PRG-02] the progress sync runs for a signed-in learner only", () => {
  it("is not rendered for a visitor", async () => {
    pageIdentity.mockResolvedValue(null);
    render(await AccountControl());
    expect(screen.queryByTestId("sync")).toBeNull();
  });

  it("is rendered beside Sign out for a signed-in learner", async () => {
    pageIdentity.mockResolvedValue({ userId: "u" });
    render(await AccountControl());
    expect(screen.getByTestId("sync")).toBeTruthy();
    expect(screen.getByRole("button", { name: account.signOut })).toBeTruthy();
    expect(screen.getByRole("link", { name: account.profile }).getAttribute("href")).toBe(
      "/profile",
    );
    // FR-AUTH-05: Sign out is in the header at every width, so it stays
    // reachable when the profile page cannot load (WP-10.2 security review 2).
    expect(
      screen.getByRole("button", { name: account.signOut }).closest("[class*='hidden']"),
    ).toBeNull();
  });
});

describe("Profile in the header on an Arabic page", () => {
  it("[NFR-I18N-03] links to the Arabic profile, and is current on it", () => {
    navigation.pathname = "/ar/profile";
    renderInPage(
      <MessagesProvider locale="ar">
        <ProfileNavLink />
      </MessagesProvider>,
    );
    const link = screen.getByRole("link", { name: catalogs.ar.account.profile });
    expect(link.getAttribute("href")).toBe("/ar/profile");
    expect(link.getAttribute("aria-current")).toBe("page");
  });
});
