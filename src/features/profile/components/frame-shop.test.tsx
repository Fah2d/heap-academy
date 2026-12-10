// @vitest-environment jsdom
import { cleanup, render as renderInPage, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as Navigation from "next/navigation";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catalogs, MessagesProvider, translator } from "@/messages/testing";
import { type FrameActions, FrameShop, type ShopCard } from "./frame-shop";

// The shop on the profile (docs/spec/15-leaderboard-and-frames-plan.md section
// 3.4): every card state, the buy dialog, each answer, and Arabic.

const refresh = vi.fn();
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof Navigation>()),
  useRouter: () => ({ refresh }),
}));

const words = catalogs.en.profile.frames;
const SIGN_IN = "/sign-in?returnTo=%2Fprofile";
const t = translator();

function render(ui: ReactElement, locale: "en" | "ar" = "en") {
  return renderInPage(<MessagesProvider locale={locale}>{ui}</MessagesProvider>);
}

const ok = () => Promise.resolve({ ok: true as const, value: null });
const actions = (over: Partial<FrameActions> = {}): FrameActions => ({
  buyFrame: vi.fn(ok),
  wearFrame: vi.fn(ok),
  ...over,
});

/** One card in each state. */
const cards: ShopCard[] = [
  { id: "ring-sky", price: 30, offer: { kind: "wearing" } },
  { id: "ring-mint", price: 30, offer: { kind: "owned" } },
  { id: "double-silver", price: 60, offer: { kind: "can-buy", left: 5 } },
  { id: "split-sky-rose", price: 120, offer: { kind: "short", missing: 55 } },
];

function shop(given: FrameActions = actions(), shown: ShopCard[] | null = cards) {
  return (
    <FrameShop name="Sam" picture={undefined} cards={shown} actions={given} signInHref={SIGN_IN} />
  );
}

const card = (name: string) => {
  const item = screen.getByText(name).closest("li");
  if (item === null) throw new Error(`no card ${name}`);
  return item;
};

beforeEach(() => {
  refresh.mockReset();
});
afterEach(cleanup);

describe("[FR-FRM-01] the shop", () => {
  it("[FR-FRM-01] is a section headed Frames, with its line, and a card per frame", () => {
    render(shop());
    expect(screen.getByRole("heading", { level: 2, name: words.heading })).toBeTruthy();
    expect(screen.getByText(words.intro)).toBeTruthy();
    expect(
      within(screen.getByRole("list", { name: words.heading })).getAllByRole("listitem"),
    ).toHaveLength(4);
  });

  it("[FR-FRM-03] each card draws the learner's own picture or initial at 56 px in its frame, and its name and price", () => {
    render(shop());
    const sky = card(words.name["ring-sky"]);
    const box = sky.querySelector(".avatar-frame");
    expect(box?.getAttribute("data-frame")).toBe("ring-sky");
    expect(box?.getAttribute("data-size")).toBe("shop");
    expect(box?.textContent).toBe("S");
    expect(sky.textContent).toContain(t("profile.frames.price", { price: 30 }));
  });

  it("[FR-FRM-03] wearing: the word with the pass icon, and a quiet Take off", () => {
    render(shop());
    const sky = card(words.name["ring-sky"]);
    expect(within(sky).getByText(words.wearing).querySelector("svg")).not.toBeNull();
    const off = within(sky).getByRole("button", { name: words.takeOff });
    expect(off.className).not.toContain("border-border-control");
  });

  it("[FR-FRM-03] owned: a secondary Wear", () => {
    render(shop());
    const wear = within(card(words.name["ring-mint"])).getByRole("button", { name: words.wear });
    expect(wear.className).toContain("border-border-control");
  });

  it("[FR-FRM-03] each button is described by its card's frame name", () => {
    render(shop());
    const buy = within(card(words.name["double-silver"])).getByRole("button", { name: words.buy });
    const described = document.getElementById(buy.getAttribute("aria-describedby") ?? "");
    expect(described?.textContent).toBe(words.name["double-silver"]);
    const wear = within(card(words.name["ring-mint"])).getByRole("button", { name: words.wear });
    expect(document.getElementById(wear.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      words.name["ring-mint"],
    );
  });

  it("[FR-FRM-02] can buy: a secondary Buy", () => {
    render(shop());
    const buy = within(card(words.name["double-silver"])).getByRole("button", { name: words.buy });
    expect(buy.className).toContain("border-border-control");
  });

  it("[FR-FRM-02] short: the missing XP in --text-dim, and no button", () => {
    render(shop());
    const split = card(words.name["split-sky-rose"]);
    const need = within(split).getByText(t("profile.frames.need", { missing: 55 }));
    expect(need.className).toContain("text-text-dim");
    expect(within(split).queryByRole("button")).toBeNull();
  });

  it("[FR-FRM-02] has no primary button, and a new account has every card short", () => {
    const fresh: ShopCard[] = cards.map((item) => ({
      ...item,
      offer: { kind: "short", missing: item.price },
    }));
    const { container } = render(shop(actions(), fresh));
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(container.querySelector(".bg-accent")).toBeNull();
  });

  it("[FR-FRM-01] says the frames could not be read", () => {
    render(shop(actions(), null));
    expect(screen.getByText(words.loadFailed)).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("[NFR-I18N-03] is drawn in Arabic under /ar, numbers in Western digits", () => {
    render(shop(), "ar");
    const ar = catalogs.ar.profile.frames;
    expect(screen.getByRole("heading", { level: 2, name: ar.heading })).toBeTruthy();
    expect(screen.getByText(ar.name["ring-sky"])).toBeTruthy();
    const split = card(ar.name["split-sky-rose"]);
    expect(split.textContent).toContain(translator("ar")("profile.frames.need", { missing: 55 }));
    expect(split.textContent).toMatch(/ 55\u00A0XP /);
  });
});

describe("[FR-FRM-02] buying", () => {
  it("[FR-FRM-02] asks first, with the price and the XP that will be left, and sends nothing on Cancel", async () => {
    const given = actions();
    render(shop(given));
    await userEvent.click(screen.getByRole("button", { name: words.buy }));
    const dialog = screen.getByRole("alertdialog", {
      name: t("profile.frames.buyTitle", { frame: words.name["double-silver"], price: 60 }),
    });
    expect(dialog.textContent).toContain(t("profile.frames.buyBody", { left: 5 }));
    await userEvent.click(within(dialog).getByRole("button", { name: words.cancel }));
    expect(given.buyFrame).not.toHaveBeenCalled();
  });

  it("[FR-FRM-02] buys the frame, says it is worn, and reads the page again", async () => {
    const given = actions();
    render(shop(given));
    await userEvent.click(screen.getByRole("button", { name: words.buy }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: words.buy }),
    );
    expect(given.buyFrame).toHaveBeenCalledWith({ frame: "double-silver" });
    await waitFor(() => {
      expect(
        screen.getByText(t("profile.frames.bought", { frame: words.name["double-silver"] })),
      ).toBeTruthy();
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it.each([
    ["not_enough_xp", words.notEnough],
    ["rate_limited", words.rateLimited],
    ["unavailable", words.saveFailed],
    ["stale", words.saveFailed],
  ])(
    "[FR-FRM-02] %s: says so, and reads the page again for the fresh balance",
    async (error, text) => {
      const given = actions({ buyFrame: vi.fn(async () => ({ ok: false as const, error })) });
      render(shop(given));
      await userEvent.click(screen.getByRole("button", { name: words.buy }));
      await userEvent.click(
        within(screen.getByRole("alertdialog")).getByRole("button", { name: words.buy }),
      );
      await waitFor(() => {
        expect(screen.getByRole("alert").textContent).toContain(text);
      });
      expect(refresh).toHaveBeenCalledOnce();
    },
  );

  it("[FR-AUTH-04] a sign-in that ended: says so, offers Sign in back to the profile, and locks the cards", async () => {
    const given = actions({
      buyFrame: vi.fn(async () => ({ ok: false as const, error: "not_signed_in" })),
    });
    render(shop(given));
    await userEvent.click(screen.getByRole("button", { name: words.buy }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: words.buy }),
    );
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(words.signedOut);
    });
    const alert = screen.getByRole("alert");
    expect(
      within(alert).getByRole("link", { name: catalogs.en.account.signIn }).getAttribute("href"),
    ).toBe(SIGN_IN);
    expect(
      within(card(words.name["ring-mint"]))
        .getByRole("button", { name: words.wear })
        .getAttribute("disabled"),
    ).not.toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("[FR-FRM-02] a buy that does not answer stays pending, and the other cards wait", async () => {
    const given = actions({ buyFrame: vi.fn(() => new Promise<never>(() => undefined)) });
    render(shop(given));
    await userEvent.click(screen.getByRole("button", { name: words.buy }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: words.buy }),
    );
    await waitFor(() => {
      expect(
        within(card(words.name["double-silver"])).getByRole("button").getAttribute("data-pending"),
      ).toBe("true");
    });
    // The pressed button says it is saving; the others wait, faint.
    expect(within(card(words.name["double-silver"])).getByRole("button").textContent).toBe(
      words.saving,
    );
    expect(
      within(card(words.name["ring-mint"]))
        .getByRole("button", { name: words.wear })
        .getAttribute("disabled"),
    ).not.toBeNull();
  });
});

describe("[FR-FRM-03] wearing", () => {
  it("[FR-FRM-03] Wear sends the frame, says it is worn, and reads the page again", async () => {
    const given = actions();
    render(shop(given));
    await userEvent.click(screen.getByRole("button", { name: words.wear }));
    expect(given.wearFrame).toHaveBeenCalledWith({ frame: "ring-mint" });
    await waitFor(() => {
      expect(
        screen.getByText(t("profile.frames.nowWearing", { frame: words.name["ring-mint"] })),
      ).toBeTruthy();
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("[FR-FRM-03] Take off sends no frame, and says it is off", async () => {
    const given = actions();
    render(shop(given));
    await userEvent.click(screen.getByRole("button", { name: words.takeOff }));
    expect(given.wearFrame).toHaveBeenCalledWith({ frame: null });
    await waitFor(() => {
      expect(screen.getByText(words.tookOff)).toBeTruthy();
    });
  });

  it("[FR-FRM-03] a wear that fails says nothing changed", async () => {
    const given = actions({
      wearFrame: vi.fn(async () => ({ ok: false as const, error: "unavailable" })),
    });
    render(shop(given));
    await userEvent.click(screen.getByRole("button", { name: words.wear }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(words.saveFailed);
    });
  });

  it("[FR-FRM-03] a thrown call is a failure, not a crash", async () => {
    const given = actions({ wearFrame: vi.fn(() => Promise.reject(new Error("network"))) });
    render(shop(given));
    await userEvent.click(screen.getByRole("button", { name: words.takeOff }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(words.saveFailed);
    });
  });
});
