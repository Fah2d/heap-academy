// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leaderboardAdmin as words } from "@/messages/admin";
import { type AdminLeaderboardView, LeaderboardAdmin } from "./leaderboard-admin";

// The Learners page's Leaderboard section (docs/spec/15-leaderboard-and-
// frames-plan.md section 2.7): the first 50 with "Remove from leaderboard"
// behind a confirmation, the removed learners with "Allow again", the
// initial only for a removed learner, and each answer announced.

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const SAM = "a".repeat(64);
const NOOR = "b".repeat(64);
const RAMI = "c".repeat(64);

const view: AdminLeaderboardView = {
  ok: true,
  listed: [
    {
      key: SAM,
      name: "Sam",
      xp: 1250,
      place: 1,
      picture: "/api/leaderboard/picture/abc",
      frame: "split-sky-rose",
    },
    { key: NOOR, name: "نورة", xp: 30, place: 2, picture: undefined, frame: null },
  ],
  removed: [{ key: RAMI, name: "Rami", xp: 90, picture: undefined, frame: null }],
};

beforeEach(() => {
  refresh.mockReset();
});
afterEach(cleanup);

describe("[FR-LDB-04] the owner's leaderboard section", () => {
  it("[FR-LDB-04] lists the first 50 with place, picture, name and XP, and the removed learners", () => {
    render(<LeaderboardAdmin view={view} setBlock={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 2, name: words.heading })).toBeTruthy();
    const listed = screen.getByRole("table", { name: words.listedCaption });
    const sam = within(listed).getByRole("row", { name: /Sam/ });
    expect(
      within(sam)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["1", "", "1,250 XP", words.remove + words.removeLabel("Sam")]);
    expect(sam.querySelector("img")?.getAttribute("src")).toMatch(
      /\/api\/leaderboard\/picture\/abc$/,
    );
    const removed = screen.getByRole("table", { name: words.removedCaption });
    const rami = within(removed).getByRole("row", { name: /Rami/ });
    expect(rami.querySelector("img")).toBeNull();
    expect(within(rami).getByRole("button", { name: words.allowLabel("Rami") })).toBeTruthy();
  });

  it("[T-26] removes a learner only after the confirmation, then reads the page again", async () => {
    const setBlock = vi.fn(async () => ({ ok: true as const, value: null }));
    render(<LeaderboardAdmin view={view} setBlock={setBlock} />);
    await userEvent.click(screen.getByRole("button", { name: words.removeLabel("Sam") }));
    expect(setBlock).not.toHaveBeenCalled();
    const dialog = screen.getByRole("alertdialog", { name: words.removeTitle("Sam") });
    await userEvent.click(within(dialog).getByRole("button", { name: words.remove }));
    await waitFor(() => {
      expect(screen.getByText(words.removedDone("Sam"))).toBeTruthy();
    });
    expect(setBlock).toHaveBeenCalledWith({ learner: SAM, blocked: true });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("[FR-LDB-04] allows a removed learner again in one step", async () => {
    const setBlock = vi.fn(async () => ({ ok: true as const, value: null }));
    render(<LeaderboardAdmin view={view} setBlock={setBlock} />);
    await userEvent.click(screen.getByRole("button", { name: words.allowLabel("Rami") }));
    await waitFor(() => {
      expect(screen.getByText(words.allowedDone("Rami"))).toBeTruthy();
    });
    expect(setBlock).toHaveBeenCalledWith({ learner: RAMI, blocked: false });
  });

  it.each([
    ["unavailable", words.saveFailed],
    ["not_found", words.notFound],
  ])(
    "says what went wrong when the change answers %s, and reads nothing again",
    async (error, text) => {
      const setBlock = vi.fn(async () => ({ ok: false as const, error }));
      render(<LeaderboardAdmin view={view} setBlock={setBlock} />);
      await userEvent.click(screen.getByRole("button", { name: words.allowLabel("Rami") }));
      await waitFor(() => {
        expect(screen.getByText(text)).toBeTruthy();
      });
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("[FR-LDB-04] says when nobody is listed or removed, and when the leaderboard cannot be read", () => {
    render(<LeaderboardAdmin view={{ ok: true, listed: [], removed: [] }} setBlock={vi.fn()} />);
    expect(screen.getByText(words.noneListed)).toBeTruthy();
    expect(screen.getByText(words.noneRemoved)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    cleanup();
    render(<LeaderboardAdmin view={{ ok: false }} setBlock={vi.fn()} />);
    expect(screen.getByText(words.loadFailed)).toBeTruthy();
  });

  it("[T-07] draws a name as text, isolated", () => {
    const markup = "<img src=x onerror=alert(1)>";
    render(
      <LeaderboardAdmin
        view={{
          ok: true,
          listed: [{ key: SAM, name: markup, xp: 1, place: 1, picture: undefined, frame: null }],
          removed: [],
        }}
        setBlock={vi.fn()}
      />,
    );
    const name = screen.getByText(markup);
    expect(name.tagName).toBe("BDI");
    expect(document.querySelector("img")).toBeNull();
  });

  it("[FR-FRM-03] [FR-LDB-04] draws a listed learner's frame, and a removed learner's initial alone", () => {
    render(<LeaderboardAdmin view={view} setBlock={vi.fn()} />);
    const [sam, noor] = screen.getAllByRole("row").slice(1);
    expect(sam?.querySelector(".avatar-frame")?.getAttribute("data-frame")).toBe("split-sky-rose");
    expect(noor?.querySelector(".avatar-frame")?.hasAttribute("data-frame")).toBe(false);
    const rami = screen.getByRole("rowheader", { name: "Rami" }).closest("tr");
    expect(rami?.querySelector(".avatar-frame")).toBeNull();
  });
});
