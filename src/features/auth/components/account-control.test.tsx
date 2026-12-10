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
const { pageIdentity, readIdentity } = vi.hoisted(() => ({
  pageIdentity: vi.fn(),
  readIdentity: vi.fn(),
}));
vi.mock("@/infrastructure/auth/page-identity", () => ({ pageIdentity }));
vi.mock("@/infrastructure/db/session-client", () => ({ createSessionClient: async () => ({}) }));
vi.mock("@/infrastructure/db/profile-store", () => ({
  supabaseProfileStore: () => ({ readIdentity }),
}));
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

/** The learner's name in the link: the last isolated text, after the picture's initial. */
const nameIn = (element: Element | null) => [...(element?.querySelectorAll("bdi") ?? [])].at(-1);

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
    readIdentity.mockResolvedValue(null);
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
        <ProfileNavLink profile={null} />
      </MessagesProvider>,
    );
    const link = screen.getByRole("link", { name: catalogs.ar.account.profile });
    expect(link.getAttribute("href")).toBe("/ar/profile");
    expect(link.getAttribute("aria-current")).toBe("page");
  });
});

describe("[FR-PRF-02] the learner's picture and name in the header", () => {
  const PICTURE = `00000000-0000-4000-8000-000000000001/${"a".repeat(32)}.webp`;

  it("reads the caller's own name and picture, and links them to the profile", async () => {
    pageIdentity.mockResolvedValue({ userId: "u1" });
    readIdentity.mockResolvedValue({ displayName: "Sam", avatarPath: PICTURE });
    render(await AccountControl());
    expect(readIdentity).toHaveBeenCalledWith("u1");
    const link = screen.getByRole("link", { name: "Sam, Profile" });
    expect(link.getAttribute("href")).toBe("/profile");
    const picture = link.querySelector("img");
    expect(picture?.getAttribute("alt")).toBe("");
    expect(picture?.getAttribute("src")).toContain(`/api/avatar?v=${"a".repeat(32)}`);
    expect(nameIn(link)?.textContent).toBe("Sam");
  });

  it("shows the initial when the learner has no picture", async () => {
    pageIdentity.mockResolvedValue({ userId: "u1" });
    readIdentity.mockResolvedValue({ displayName: "سامي", avatarPath: null });
    render(await AccountControl());
    const link = screen.getByRole("link", { name: "سامي, Profile" });
    expect(link.querySelector("img")).toBeNull();
    expect(link.querySelector("[aria-hidden='true']")?.textContent).toBe("س");
  });

  it("[NFR-A11Y-05] hides the name under 640 px and keeps it in the link's name", () => {
    renderInPage(
      <MessagesProvider>
        <ProfileNavLink profile={{ name: "Sam", picture: undefined, frame: null }} />
      </MessagesProvider>,
    );
    const name = nameIn(screen.getByRole("link", { name: "Sam, Profile" }));
    expect(name?.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["max-sm:hidden", "truncate", "max-inline-header-name"]),
    );
  });

  it("[NFR-A11Y-01] names the link from its content, starting with the shown name", () => {
    renderInPage(
      <MessagesProvider>
        <ProfileNavLink profile={{ name: "Sam", picture: undefined, frame: null }} />
      </MessagesProvider>,
    );
    const link = screen.getByRole("link", { name: "Sam, Profile" });
    // An aria-label would replace the content, initial included, so voice
    // control could not be sure the shown words are in it (WCAG 2.5.3).
    expect(link.hasAttribute("aria-label")).toBe(false);
    expect(nameIn(link)?.getAttribute("aria-hidden")).toBe("true");
  });

  it("[NFR-I18N-03] names the link in Arabic under /ar", () => {
    navigation.pathname = "/ar/profile";
    renderInPage(
      <MessagesProvider locale="ar">
        <ProfileNavLink profile={{ name: "نورة", picture: undefined, frame: null }} />
      </MessagesProvider>,
    );
    const link = screen.getByRole("link", { name: "نورة، الملف الشخصي" });
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  it("[T-07] draws a name holding markup as text", () => {
    const payload = '<img src=x onerror="alert(1)">';
    const { container } = renderInPage(
      <MessagesProvider>
        <ProfileNavLink profile={{ name: payload, picture: undefined, frame: null }} />
      </MessagesProvider>,
    );
    expect(nameIn(container)?.textContent).toBe(payload);
    expect(container.querySelector("img")).toBeNull();
  });

  it("[FR-FRM-03] draws the learner's picture in the frame they wear, and the link's name is unchanged", () => {
    renderInPage(
      <MessagesProvider>
        <ProfileNavLink profile={{ name: "Sam", picture: undefined, frame: "split-sky-rose" }} />
      </MessagesProvider>,
    );
    const link = screen.getByRole("link", { name: "Sam, Profile" });
    expect(link.querySelector(".avatar-frame")?.getAttribute("data-frame")).toBe("split-sky-rose");
  });

  it("[FR-FRM-03] keeps the room of a ring with no frame, so putting one on moves nothing", () => {
    renderInPage(
      <MessagesProvider>
        <ProfileNavLink profile={{ name: "Sam", picture: undefined, frame: null }} />
      </MessagesProvider>,
    );
    const box = screen.getByRole("link", { name: "Sam, Profile" }).querySelector(".avatar-frame");
    expect(box).not.toBeNull();
    expect(box?.hasAttribute("data-frame")).toBe(false);
  });
});
