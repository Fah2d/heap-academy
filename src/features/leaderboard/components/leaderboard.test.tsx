// @vitest-environment jsdom
import { cleanup, render as renderInPage, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Navigation from "next/navigation";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONTACT_ADDRESS } from "@/messages/legal";
import { catalogs, MessagesProvider, translator } from "@/messages/testing";
import type { PanelState, ShownList, ShownRow } from "../types";
import { LeaderboardView } from "./leaderboard-view";
import { type MembershipActions, MembershipPanel } from "./membership-panel";

// The leaderboard page's states (docs/spec/15-leaderboard-and-frames-plan.md
// sections 2.3 and 2.4): the list, empty and failed; the viewer's own row in
// the list and below it; and the join panel for each kind of viewer, with
// joining, leaving and each answer.

const refresh = vi.fn();
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof Navigation>()),
  useRouter: () => ({ refresh }),
}));

const words = catalogs.en.leaderboard;
const SIGN_IN = "/sign-in?returnTo=%2Fleaderboard";
const t = translator();

function render(ui: ReactElement) {
  return renderInPage(ui, { wrapper: MessagesProvider });
}
function renderArabic(ui: ReactElement) {
  return renderInPage(<MessagesProvider locale="ar">{ui}</MessagesProvider>);
}

/** Testing Library's text matching turns a no-break space into a space. */
const plain = (text: string) => text.replaceAll(" ", " ");

const row = (place: number, over: Partial<ShownRow> = {}): ShownRow => ({
  place,
  name: `Learner ${place}`,
  xp: 1000 - place,
  picture: `/api/leaderboard/picture/${place.toString(16).padStart(32, "0")}`,
  frame: null,
  isViewer: false,
  ...over,
});
const fifty: ShownList = {
  ok: true,
  rows: Array.from({ length: 50 }, (_, index) => row(index + 1)),
  own: null,
};

beforeEach(() => {
  refresh.mockReset();
});
afterEach(cleanup);

describe("[FR-LDB-01] the leaderboard page", () => {
  it("[FR-LDB-01] draws the heading, the lede, the panel, the list and the contact line, in that order", () => {
    render(<LeaderboardView list={fifty} panel={<p>panel</p>} />);
    const heading = screen.getByRole("heading", { level: 1, name: words.heading });
    const lede = screen.getByText(`${words.lede} ${words.ledeSpend}`);
    const panel = screen.getByText("panel");
    const list = screen.getByRole("list", { name: words.listLabel });
    const contact = screen.getByText(/See a name or a picture/);
    const order = [heading, lede, panel, list, contact];
    for (let index = 1; index < order.length; index += 1) {
      const before = order[index - 1] as Node;
      expect(
        before.compareDocumentPosition(order[index] as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(contact.textContent).toBe(
      `See a name or a picture that should not be here? Write to ${CONTACT_ADDRESS}.`,
    );
    expect(within(contact).getByText(CONTACT_ADDRESS).getAttribute("dir")).toBe("ltr");
    expect(within(contact).getByRole("link").getAttribute("href")).toBe(
      `mailto:${CONTACT_ADDRESS}`,
    );
  });

  it("[FR-LDB-01] 50 rows: each place, picture, name and XP; the first three set apart; the first ten pictures load at once", () => {
    render(<LeaderboardView list={fifty} panel={null} />);
    const items = within(screen.getByRole("list", { name: words.listLabel })).getAllByRole(
      "listitem",
    );
    expect(items).toHaveLength(50);
    const first = items[0] as HTMLElement;
    expect(within(first).getByText(t("leaderboard.place", { place: 1 })).className).toContain(
      "sr-only",
    );
    expect(within(first).getByText("Learner 1").tagName).toBe("BDI");
    expect(within(first).getByText(plain(t("leaderboard.xp", { xp: 999 })))).toBeTruthy();
    const image = first.querySelector("img");
    expect(image?.getAttribute("alt")).toBe("");
    expect(image?.getAttribute("width")).toBe("40");
    expect(image?.getAttribute("height")).toBe("40");
    const placeOf = (item: HTMLElement) => item.firstElementChild?.className ?? "";
    expect(placeOf(items[2] as HTMLElement)).toContain("font-semibold");
    expect(placeOf(items[3] as HTMLElement)).toContain("text-text-dim");
    expect(items[9]?.querySelector("img")?.getAttribute("loading")).toBe("eager");
    expect(items[10]?.querySelector("img")?.getAttribute("loading")).toBe("lazy");
    expect(first.getAttribute("aria-current")).toBeNull();
  });

  it("[FR-FRM-03] [FR-FRM-04] the lede says spending XP does not change a place", () => {
    render(<LeaderboardView list={fifty} panel={null} />);
    expect(screen.getByText(new RegExp(words.ledeSpend))).toBeTruthy();
  });

  it("[FR-FRM-03] each row draws the frame its learner wears, and a bare row keeps the ring's room", () => {
    render(
      <LeaderboardView
        list={{
          ok: true,
          rows: [row(1, { frame: "dash-lime" }), row(2), row(3, { frame: "ring-gold" })],
          own: null,
        }}
        panel={null}
      />,
    );
    const boxes = within(screen.getByRole("list", { name: words.listLabel }))
      .getAllByRole("listitem")
      .map((item) => item.querySelector(".avatar-frame"));
    expect(boxes.map((box) => box?.getAttribute("data-size"))).toEqual(["row", "row", "row"]);
    expect(boxes.map((box) => box?.getAttribute("data-frame") ?? null)).toEqual([
      "dash-lime",
      null,
      "ring-gold",
    ]);
  });

  it("[FR-LDB-01] one row, with no picture: the initial", () => {
    render(
      <LeaderboardView
        list={{ ok: true, rows: [row(1, { picture: undefined })], own: null }}
        panel={null}
      />,
    );
    const items = within(screen.getByRole("list", { name: words.listLabel })).getAllByRole(
      "listitem",
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.querySelector("img")).toBeNull();
  });

  it("[FR-LDB-01] empty: says nobody has joined, and draws no list", () => {
    render(<LeaderboardView list={{ ok: true, rows: [], own: null }} panel={null} />);
    expect(screen.getByText(words.empty)).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("[FR-LDB-01] could not load: an error notice with Try again in the list's place, and the rest of the page", () => {
    render(<LeaderboardView list={{ ok: false }} panel={<p>panel</p>} />);
    expect(screen.getByText(words.loadFailed)).toBeTruthy();
    expect(screen.getByText(words.errorLabel, { exact: false })).toBeTruthy();
    expect(screen.getByRole("button", { name: catalogs.en.system.errorPage.retry })).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("panel")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("[FR-LDB-01] the viewer in the list: marked by a word, the current marker and aria-current, not by colour alone", () => {
    const list: ShownList = {
      ok: true,
      rows: [row(1), row(2, { name: "Sam", isViewer: true })],
      own: null,
    };
    render(<LeaderboardView list={list} panel={null} />);
    const mine = screen.getByRole("listitem", { current: true });
    expect(within(mine).getByText("Sam")).toBeTruthy();
    expect(within(mine).getByText(words.you)).toBeTruthy();
    expect(mine.className).toContain("bg-surface-2");
    expect(mine.className).toContain("border-s-accent");
    expect(screen.queryByRole("heading", { name: words.yourPlace })).toBeNull();
  });

  it("[FR-LDB-01] the viewer below the 50: their row under its own heading, with its real place", () => {
    render(
      <LeaderboardView
        list={{ ...fifty, own: row(73, { name: "Sam", isViewer: true, xp: 5 }) }}
        panel={null}
      />,
    );
    const heading = screen.getByRole("heading", { level: 2, name: words.yourPlace });
    const own = screen.getByRole("list", { name: words.yourPlace });
    expect(heading.compareDocumentPosition(own) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const mine = within(own).getByRole("listitem", { current: true });
    expect(within(mine).getByText(t("leaderboard.place", { place: 73 }))).toBeTruthy();
    expect(within(mine).getByText(words.you)).toBeTruthy();
  });

  it.each([
    ["Arabic", "نورة عبدالرحمن بن سعيد آل الشيخ القحطاني"],
    ["Latin", "Alexandra Montgomery-Wellington Smithers"],
    ["mixed", "Sam سامي Johnson جونسون Abdul-Rahman نور"],
  ])("[FR-LDB-01] [T-07] a 40-character %s name is isolated and cut to its row", (_, name) => {
    expect([...name].length).toBe(40);
    render(
      <LeaderboardView list={{ ok: true, rows: [row(1, { name })], own: null }} panel={null} />,
    );
    const shown = screen.getByText(name);
    expect(shown.tagName).toBe("BDI");
    expect(shown.className.split(/\s+/)).toEqual(expect.arrayContaining(["truncate", "min-w-0"]));
  });

  it("[T-07] draws a name holding markup as text", () => {
    const markup = "<img src=x onerror=alert(1)>";
    render(
      <LeaderboardView
        list={{ ok: true, rows: [row(1, { name: markup, picture: undefined })], own: null }}
        panel={null}
      />,
    );
    expect(screen.getByText(markup).tagName).toBe("BDI");
    expect(document.querySelector("img")).toBeNull();
  });

  it("[NFR-I18N-03] in Arabic: the Arabic words, and Western digits", () => {
    renderArabic(
      <LeaderboardView list={{ ok: true, rows: [row(1, { xp: 1250 })], own: null }} panel={null} />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: catalogs.ar.leaderboard.heading }),
    ).toBeTruthy();
    expect(screen.getByText("1,250 XP")).toBeTruthy();
    expect(screen.getByText("المركز 1")).toBeTruthy();
  });
});

describe("[FR-LDB-02] the join panel", () => {
  const ok = async () => ({ ok: true as const, value: null });
  const actions = (over: Partial<MembershipActions> = {}): MembershipActions => ({
    join: vi.fn(ok),
    leave: vi.fn(ok),
    ...over,
  });
  const notJoined: PanelState = {
    kind: "not-joined",
    name: "Sam",
    picture: "/api/avatar?v=abc",
    frame: "ring-violet",
    profileHref: "/profile",
  };

  it("[FR-AUTH-04] a guest: asked to sign in, and brought back to the leaderboard", () => {
    render(
      <MembershipPanel
        signInHref={SIGN_IN}
        state={{ kind: "guest", signInHref: "/sign-in?returnTo=%2Fleaderboard" }}
        actions={actions()}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe(words.guest);
    expect(
      screen.getByRole("link", { name: catalogs.en.account.signIn }).getAttribute("href"),
    ).toBe("/sign-in?returnTo=%2Fleaderboard");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("[FR-LDB-02] not joined: their picture and name, and one primary button that opens the dialog", async () => {
    const given = actions();
    render(<MembershipPanel signInHref={SIGN_IN} state={notJoined} actions={given} />);
    // The picture and name, beside the live region: a name is not news.
    expect(screen.getByText("Sam").tagName).toBe("BDI");
    expect(within(screen.getByRole("status")).queryByText("Sam")).toBeNull();
    expect(document.querySelector("img")?.getAttribute("src")).toMatch(/\/api\/avatar\?v=abc$/);
    const join = screen.getByRole("button", { name: words.join.action });
    expect(join.className).toContain("bg-accent");
    await userEvent.click(join);
    const dialog = screen.getByRole("alertdialog", { name: words.join.title });
    expect(dialog.textContent).toContain(words.join.body);
    expect(within(dialog).getByText("Sam").tagName).toBe("BDI");
    expect(dialog.querySelector("img")?.getAttribute("src")).toMatch(/\/api\/avatar\?v=abc$/);
    // [FR-FRM-03] in the frame the learner wears, as everyone will see it.
    expect(dialog.querySelector(".avatar-frame")?.getAttribute("data-frame")).toBe("ring-violet");
    expect(within(dialog).getByRole("link", { name: words.join.edit }).getAttribute("href")).toBe(
      "/profile",
    );
    expect(given.join).not.toHaveBeenCalled();
  });

  it("[FR-LDB-02] joining: sends nothing but the join, and reads the page again so the row shows at once", async () => {
    const given = actions();
    render(<MembershipPanel signInHref={SIGN_IN} state={notJoined} actions={given} />);
    await userEvent.click(screen.getByRole("button", { name: words.join.action }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: words.join.action }),
    );
    await waitFor(() => {
      expect(refresh).toHaveBeenCalledOnce();
    });
    expect(given.join).toHaveBeenCalledWith({});
    expect(given.leave).not.toHaveBeenCalled();
  });

  it("[FR-LDB-02] joining, cancelled: nothing is sent", async () => {
    const given = actions();
    render(<MembershipPanel signInHref={SIGN_IN} state={notJoined} actions={given} />);
    await userEvent.click(screen.getByRole("button", { name: words.join.action }));
    await userEvent.click(screen.getByRole("button", { name: words.cancel }));
    expect(given.join).not.toHaveBeenCalled();
  });

  it.each([
    ["rate_limited", words.rateLimited],
    ["not_signed_in", words.signedOut],
    ["unavailable", words.saveFailed],
    ["invalid_input", words.saveFailed],
  ])("[FR-LDB-02] a join that answers %s says so, and changes nothing", async (error, text) => {
    render(
      <MembershipPanel
        signInHref={SIGN_IN}
        state={notJoined}
        actions={actions({ join: async () => ({ ok: false, error }) })}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: words.join.action }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: words.join.action }),
    );
    await waitFor(() => {
      expect(screen.getByText(text)).toBeTruthy();
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("[FR-LDB-02] [FR-AUTH-04] a join after the sign-in ended offers a way to sign in and come back", async () => {
    render(
      <MembershipPanel
        signInHref={SIGN_IN}
        state={notJoined}
        actions={actions({ join: async () => ({ ok: false, error: "not_signed_in" }) })}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: words.join.action }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: words.join.action }),
    );
    const alert = await screen.findByRole("alert");
    // The notice fills its live region a frame after the region is drawn.
    await waitFor(() => {
      expect(alert.textContent).toContain(words.signedOut);
    });
    expect(
      within(alert).getByRole("link", { name: catalogs.en.account.signIn }).getAttribute("href"),
    ).toBe(SIGN_IN);
    // Sign in is then the one way on: Join, which can only fail again, is gone.
    expect(screen.queryByRole("button", { name: words.join.action })).toBeNull();
  });

  it("[FR-LDB-02] a join that throws says it could not save", async () => {
    render(
      <MembershipPanel
        signInHref={SIGN_IN}
        state={notJoined}
        actions={actions({ join: () => Promise.reject(new Error("network")) })}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: words.join.action }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: words.join.action }),
    );
    await waitFor(() => {
      expect(screen.getByText(words.saveFailed)).toBeTruthy();
    });
  });

  it("[FR-LDB-02] listed: their name and place, and a quiet leave control behind a dialog", async () => {
    const given = actions();
    render(
      <MembershipPanel
        signInHref={SIGN_IN}
        state={{ kind: "listed", name: "Sam", place: 7 }}
        actions={given}
      />,
    );
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("You are on the leaderboard as Sam, in place 7.");
    expect(within(status).getByText("Sam").tagName).toBe("BDI");
    const leave = screen.getByRole("button", { name: words.leave.action });
    expect(leave.className).not.toContain("bg-accent");
    await userEvent.click(leave);
    const dialog = screen.getByRole("alertdialog", { name: words.leave.title });
    expect(dialog.textContent).toContain(words.leave.body);
    await userEvent.click(within(dialog).getByRole("button", { name: words.leave.action }));
    await waitFor(() => {
      expect(screen.getByText(words.leave.done)).toBeTruthy();
    });
    expect(given.leave).toHaveBeenCalledWith({});
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("[FR-LDB-02] joined with no XP: says to complete a lesson, with the leave control", () => {
    render(
      <MembershipPanel signInHref={SIGN_IN} state={{ kind: "need-xp" }} actions={actions()} />,
    );
    expect(screen.getByRole("status").textContent).toBe(words.join.needXp);
    expect(screen.getByRole("button", { name: words.leave.action })).toBeTruthy();
    expect(screen.queryByRole("button", { name: words.join.action })).toBeNull();
  });

  it("[FR-LDB-02] joined with a name that cannot be shown: says so, with a link to the profile and the leave control", () => {
    render(
      <MembershipPanel
        signInHref={SIGN_IN}
        state={{ kind: "name-hidden", profileHref: "/profile" }}
        actions={actions()}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain(
      "characters the leaderboard cannot show",
    );
    expect(screen.getByRole("link", { name: "profile" }).getAttribute("href")).toBe("/profile");
    expect(screen.getByRole("button", { name: words.leave.action })).toBeTruthy();
  });

  it("[T-26] removed: says so with the contact address, and offers no join", () => {
    render(
      <MembershipPanel signInHref={SIGN_IN} state={{ kind: "blocked" }} actions={actions()} />,
    );
    expect(screen.getByRole("status").textContent).toBe(
      `You were removed from the leaderboard. If you think this is a mistake, write to ${CONTACT_ADDRESS}.`,
    );
    expect(screen.getByRole("link", { name: CONTACT_ADDRESS }).getAttribute("href")).toBe(
      `mailto:${CONTACT_ADDRESS}`,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("[FR-LDB-02] a standing that cannot be read: an error notice, and nothing to press", () => {
    render(
      <MembershipPanel signInHref={SIGN_IN} state={{ kind: "unavailable" }} actions={actions()} />,
    );
    expect(screen.getByText(words.standingFailed)).toBeTruthy();
    expect(screen.getByText(`${words.errorLabel}:`, { exact: false })).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    // The notice alone, not inside the panel's box.
    expect(document.querySelector(".rounded-panel.bg-surface.p-5")).toBeNull();
  });

  it("[NFR-I18N-03] in Arabic: the listed sentence with the place in Western digits", () => {
    renderArabic(
      <MembershipPanel
        signInHref={SIGN_IN}
        state={{ kind: "listed", name: "سامي", place: 12 }}
        actions={actions()}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe("أنت في اللوحة باسم سامي، في المركز 12.");
  });
});
