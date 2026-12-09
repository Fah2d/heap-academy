// @vitest-environment jsdom
import { cleanup, render as renderInPage, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import type { Locale } from "@/messages/locale";
import { catalogs, MessagesProvider, translator } from "@/messages/testing";
import { updateProfile } from "../server/actions";
import type { CourseProgressRow } from "../server/profile";
import { DisplayName } from "./display-name";
import { ProfilePage } from "./profile-page";
import { ProfileView } from "./profile-view";
import { TimeZoneReporter } from "./time-zone-reporter";

const words = catalogs.en.profile;
const t = translator();

/** A view inside the messages its client components read. */
function render(ui: ReactElement) {
  return renderInPage(ui, { wrapper: MessagesProvider });
}

/** The same view in Arabic, as it is drawn under /ar. */
function renderArabic(ui: ReactElement) {
  return renderInPage(<MessagesProvider locale="ar">{ui}</MessagesProvider>);
}

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
  pageIdentity: vi.fn(),
  read: vi.fn(),
  publishedCourses: vi.fn(),
  deletion: vi.fn(() => false),
  standing: vi.fn(async (): Promise<unknown> => null),
  /** The locale of the request the page is rendered for. */
  locale: "en" as Locale,
}));
vi.mock("next-intl/server", async () => {
  const { serverMessages } = await import("@/messages/testing");
  return serverMessages(() => mocks.locale);
});
vi.mock("../server/delete-account", () => ({ accountDeletionAvailable: mocks.deletion }));
vi.mock("@/content", () => ({ publishedCourses: mocks.publishedCourses }));
vi.mock("@/features/auth", () => ({
  SignOutForm: () => <button type="submit">sign-out-form</button>,
  signOut: vi.fn(),
}));
vi.mock("@/features/catalog", () => ({ coursePath: (slug: string) => `/courses/${slug}` }));
vi.mock("@/features/leaderboard", () => ({ LEADERBOARD_PATH: "/leaderboard" }));
vi.mock("@/infrastructure/db/leaderboard-store", () => ({
  supabaseLeaderboardStore: () => ({ standing: mocks.standing }),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@/infrastructure/auth/page-identity", () => ({ pageIdentity: mocks.pageIdentity }));
vi.mock("@/infrastructure/db/session-client", () => ({ createSessionClient: async () => ({}) }));
vi.mock("@/infrastructure/db/profile-store", () => ({
  supabaseProfileStore: () => ({ read: mocks.read }),
}));
vi.mock("../server/actions", () => ({
  updateProfile: vi.fn(),
  deleteAccount: vi.fn(),
  updateAvatar: vi.fn(),
  removeAvatar: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.locale = "en";
  mocks.standing.mockResolvedValue(null);
});
afterEach(cleanup);

const summary = {
  displayName: "Sam",
  timeZone: "UTC",
  avatarPath: null,
  xp: 35,
  lessons: 2,
  completedLessonIds: ["l1", "l2"],
  currentStreak: 1,
  longestStreak: 4,
};

function view(shown: typeof summary, courses: CourseProgressRow[] = []) {
  return (
    <ProfileView
      summary={shown}
      courses={courses}
      coursePath={(slug) => `/courses/${slug}`}
      updateProfile={vi.fn()}
      pictureActions={{ updateAvatar: vi.fn(), removeAvatar: vi.fn() }}
      signOut={<button type="submit">out</button>}
    />
  );
}

describe("[FR-PRF-01] the profile", () => {
  it("shows the name, XP, and both streaks", () => {
    render(view(summary));
    expect(screen.getByRole("heading", { level: 1, name: words.heading })).toBeTruthy();
    for (const text of ["Sam", "35 XP", "1 day", "4 days"]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.queryByText(words.empty)).toBeNull();
  });

  it("says what to do on a new account", () => {
    render(view({ ...summary, xp: 0, lessons: 0 }));
    expect(screen.getByText(words.empty)).toBeTruthy();
    expect(screen.getByRole("link", { name: words.coursesLink }).getAttribute("href")).toBe(
      "/courses",
    );
  });

  it("lists each started course with its count, and the account section", () => {
    render(
      view(summary, [{ slug: "basics", title: "Basics", lang: "en", completed: 2, total: 5 }]),
    );
    expect(screen.getByRole("heading", { level: 2, name: words.coursesHeading })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Basics" }).getAttribute("href")).toBe(
      "/courses/basics",
    );
    expect(screen.getByText(t("catalog.common.progress", { completed: 2, total: 5 }))).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: words.accountHeading })).toBeTruthy();
    expect(screen.getByRole("button", { name: "out" })).toBeTruthy();
  });

  it("[FR-PRG-05] names the time zone the streak's days are counted in, left to right", () => {
    renderArabic(view({ ...summary, timeZone: "Asia/Riyadh" }));
    const zone = screen.getByText("Asia/Riyadh");
    expect(zone.tagName).toBe("BDI");
    expect(zone.getAttribute("dir")).toBe("ltr");
  });

  it("draws each started course's progress as a bar", () => {
    render(
      view(summary, [{ slug: "basics", title: "Basics", lang: "en", completed: 2, total: 5 }]),
    );
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("2");
    expect(bar.getAttribute("aria-valuemax")).toBe("5");
  });

  it("says a new account has no completed lesson under a heading", () => {
    render(view({ ...summary, xp: 0, lessons: 0 }));
    expect(screen.getByRole("heading", { level: 2, name: words.emptyTitle })).toBeTruthy();
  });

  it("has no course list before a course is started", () => {
    render(view(summary));
    expect(screen.queryByRole("heading", { name: words.coursesHeading })).toBeNull();
  });

  it("fails to the error page when the courses cannot be read", async () => {
    mocks.pageIdentity.mockResolvedValue({ userId: "u1" });
    mocks.read.mockResolvedValue({
      displayName: "Sam",
      timeZone: "UTC",
      avatarPath: null,
      completions: [],
    });
    mocks.publishedCourses.mockResolvedValue({ ok: false });
    await expect(ProfilePage()).rejects.toThrow("profile: courses could not be read");
  });

  it("draws the learner's started courses and the sign-out form", async () => {
    vi.mocked(updateProfile).mockResolvedValue({ ok: true, value: { changed: false } });
    mocks.pageIdentity.mockResolvedValue({ userId: "u1" });
    mocks.read.mockResolvedValue({
      displayName: "Sam",
      timeZone: "UTC",
      avatarPath: null,
      completions: [{ lessonId: "l1", xp: 10, completedAt: 0 }],
    });
    mocks.publishedCourses.mockResolvedValue({
      ok: true,
      value: [{ slug: "basics", title: "Basics", lessons: [{ id: "l1" }, { id: "l2" }] }],
    });
    render(await ProfilePage());
    expect(screen.getByRole("link", { name: "Basics" })).toBeTruthy();
    expect(screen.getByText(t("catalog.common.progress", { completed: 1, total: 2 }))).toBeTruthy();
    expect(screen.getByRole("button", { name: "sign-out-form" })).toBeTruthy();
  });

  // docs/spec/15-leaderboard-and-frames-plan.md section 2.6.
  it.each([
    ["listed", { onLeaderboard: true, blocked: false, xp: 10, place: 4, nameShown: true }, true],
    [
      "joined with no XP",
      { onLeaderboard: true, blocked: false, xp: 0, place: null, nameShown: true },
      false,
    ],
    [
      "not joined",
      { onLeaderboard: false, blocked: false, xp: 10, place: null, nameShown: true },
      false,
    ],
    [
      "removed",
      { onLeaderboard: true, blocked: true, xp: 10, place: null, nameShown: true },
      false,
    ],
    ["unreadable", null, false],
  ])(
    "[FR-PRF-01] [FR-LDB-02] says the name and picture show on the leaderboard only when they do: %s",
    async (_, standing, shown) => {
      mocks.pageIdentity.mockResolvedValue({ userId: "u1" });
      mocks.read.mockResolvedValue({
        displayName: "Sam",
        timeZone: "UTC",
        avatarPath: null,
        completions: [],
      });
      mocks.publishedCourses.mockResolvedValue({ ok: true, value: [] });
      mocks.standing.mockResolvedValue(standing);
      render(await ProfilePage());
      const link = screen.queryByRole("link", {
        name: catalogs.en.leaderboard.heading.toLowerCase(),
      });
      expect(link !== null).toBe(shown);
      if (link !== null) {
        expect(link.getAttribute("href")).toBe("/leaderboard");
        expect(link.closest("p")?.textContent).toBe(
          "Your name and picture show on the leaderboard.",
        );
      }
    },
  );

  it("[FR-LDB-02] [NFR-I18N-03] the leaderboard line keeps the Arabic prefix", () => {
    renderArabic(
      <ProfileView
        summary={summary}
        courses={[]}
        coursePath={(slug) => `/courses/${slug}`}
        updateProfile={vi.fn()}
        pictureActions={{ updateAvatar: vi.fn(), removeAvatar: vi.fn() }}
        signOut={<button type="submit">out</button>}
        leaderboardPath="/leaderboard"
      />,
    );
    expect(screen.getByRole("link", { name: "لوحة المتصدرين" }).getAttribute("href")).toBe(
      "/ar/leaderboard",
    );
  });

  it.each([true, false])(
    "[FR-PRF-03] offers account deletion only where it can be done (%s)",
    async (available) => {
      mocks.deletion.mockReturnValue(available);
      vi.mocked(updateProfile).mockResolvedValue({ ok: true, value: { changed: false } });
      mocks.pageIdentity.mockResolvedValue({ userId: "u1" });
      mocks.read.mockResolvedValue({
        displayName: "Sam",
        timeZone: "UTC",
        avatarPath: null,
        completions: [],
      });
      mocks.publishedCourses.mockResolvedValue({ ok: true, value: [] });
      render(await ProfilePage());
      expect(screen.queryByRole("button", { name: words.deleteAccount }) !== null).toBe(available);
    },
  );

  it("sends a visitor to sign in and back, reading nothing", async () => {
    mocks.pageIdentity.mockResolvedValue(null);
    await expect(ProfilePage()).rejects.toThrow("redirect:/sign-in?returnTo=%2Fprofile");
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it("[NFR-I18N-03] sends a visitor on an Arabic page to the Arabic sign-in, and back to the Arabic profile", async () => {
    mocks.locale = "ar";
    mocks.pageIdentity.mockResolvedValue(null);
    await expect(ProfilePage()).rejects.toThrow("redirect:/ar/sign-in?returnTo=%2Far%2Fprofile");
    expect(mocks.read).not.toHaveBeenCalled();
  });

  it("[NFR-I18N-03] keeps the Arabic prefix on the course list link of a new account", () => {
    renderArabic(view({ ...summary, xp: 0, lessons: 0 }));
    expect(
      screen.getByRole("link", { name: catalogs.ar.profile.coursesLink }).getAttribute("href"),
    ).toBe("/ar/courses");
  });

  it("[NFR-I18N-03] keeps the Arabic prefix on each started course's link", () => {
    renderArabic(
      view(summary, [{ slug: "basics", title: "Basics", lang: "en", completed: 2, total: 5 }]),
    );
    expect(screen.getByRole("link", { name: "Basics" }).getAttribute("href")).toBe(
      "/ar/courses/basics",
    );
  });

  it("[NFR-I18N-04] marks an English course title as English on an Arabic page, and leaves an Arabic one to the page", () => {
    renderArabic(
      view(summary, [
        { slug: "basics", title: "Basics", lang: "en", completed: 2, total: 5 },
        { slug: "intro", title: "مقدمة", lang: "ar", completed: 1, total: 3 },
      ]),
    );
    const english = screen.getByText("Basics", { exact: true });
    expect(english.getAttribute("lang")).toBe("en");
    expect(english.getAttribute("dir")).toBe("ltr");
    expect(screen.getByText("مقدمة", { exact: true }).hasAttribute("lang")).toBe(false);
  });

  it("fails to the error page when the profile cannot be read", async () => {
    mocks.pageIdentity.mockResolvedValue({ userId: "u1" });
    mocks.read.mockResolvedValue(null);
    await expect(ProfilePage()).rejects.toThrow("profile: could not be read");
    expect(mocks.read).toHaveBeenCalledWith("u1");
  });
});

describe("[FR-PRF-02] the browser's time zone", () => {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;

  it("is sent when it differs, and the page is rendered again", async () => {
    const update = vi.fn(async () => ({ ok: true as const, value: { changed: true } }));
    render(<TimeZoneReporter stored="Nowhere/Never" updateProfile={update} />);
    expect(update).toHaveBeenCalledWith({ timeZone: zone });
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
  });

  it("is not sent when it is the stored one", () => {
    const update = vi.fn(async () => ({ ok: true as const, value: { changed: true } }));
    render(<TimeZoneReporter stored={zone} updateProfile={update} />);
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    ["is refused", async () => ({ ok: false as const })],
    ["finds the same zone", async () => ({ ok: true as const, value: { changed: false } })],
    ["fails", async () => Promise.reject(new Error("offline"))],
  ])("changes nothing on screen when the change %s", async (_name, answer) => {
    const update = vi.fn(answer);
    render(<TimeZoneReporter stored="Nowhere/Never" updateProfile={update} />);
    await Promise.resolve();
    await Promise.resolve();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("is sent once, though a new render passes a new action", () => {
    const answer = async () => ({ ok: true as const, value: { changed: false } });
    const first = vi.fn(answer);
    const second = vi.fn(answer);
    const view = render(<TimeZoneReporter stored="Asia/Calcutta" updateProfile={first} />);
    view.rerender(<TimeZoneReporter stored="Asia/Calcutta" updateProfile={second} />);
    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();
  });
});

describe("[FR-PRF-02] changing the display name", () => {
  async function edit(
    text: string,
    answer: () => Promise<{ ok: true } | { ok: false; error: string }>,
  ) {
    const user = userEvent.setup();
    const update = vi.fn(answer);
    render(<DisplayName name="Sam" updateProfile={update} />);
    await user.click(screen.getByRole("button", { name: words.changeName }));
    const field = screen.getByRole("textbox", { name: words.nameLabel });
    await user.clear(field);
    if (text !== "") await user.type(field, text);
    await user.click(screen.getByRole("button", { name: words.saveName }));
    return update;
  }

  it("sends the trimmed name, closes, and returns focus", async () => {
    const update = await edit("  Alex  ", async () => ({ ok: true }));
    expect(update).toHaveBeenCalledWith({ displayName: "Alex" });
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
    const open = await screen.findByRole("button", { name: words.changeName });
    expect(document.activeElement).toBe(open);
    expect(screen.getByText("Alex")).toBeTruthy();
  });

  it("says why an empty name is wrong and sends nothing", async () => {
    const update = await edit("", async () => ({ ok: true }));
    expect(screen.getByText(words.nameProblem.empty)).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    ["is refused", async () => ({ ok: false as const, error: "unavailable" }), words.saveFailed],
    ["cannot be sent", async () => Promise.reject(new Error("offline")), words.saveFailed],
    [
      "has no sign-in",
      async () => ({ ok: false as const, error: "not_signed_in" }),
      words.signedOut,
    ],
  ])("keeps the form and says so when the change %s", async (_name, answer, sentence) => {
    await edit("Alex", answer);
    expect(await screen.findByText(sentence)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: words.nameLabel })).toHaveProperty("value", "Alex");
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("keeps the stored name on Cancel", async () => {
    const user = userEvent.setup();
    const update = vi.fn();
    render(<DisplayName name="Sam" updateProfile={update} />);
    await user.click(screen.getByRole("button", { name: words.changeName }));
    await user.click(screen.getByRole("button", { name: words.cancel }));
    expect(screen.getByText("Sam")).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
  });
});

describe("[T-07] a display name holding markup", () => {
  const payload = '<img src=x onerror="alert(1)">';

  it("is shown and edited as text, never as markup", async () => {
    const user = userEvent.setup();
    const { container } = render(view({ ...summary, displayName: payload }));
    expect(screen.getByText(payload)).toBeTruthy();
    expect(container.querySelector("img, script")).toBeNull();
    await user.click(screen.getByRole("button", { name: words.changeName }));
    expect(screen.getByRole("textbox", { name: words.nameLabel })).toHaveProperty("value", payload);
    expect(container.querySelector("img, script")).toBeNull();
  });
});
