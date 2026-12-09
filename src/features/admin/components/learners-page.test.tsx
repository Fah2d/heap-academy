// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { learners as words } from "@/messages/admin";
import type { LearnerCounts } from "../types";

// The Learners page (FR-ADM-13; docs/spec/10-redesign-plan.md section 5.3):
// the guard first, then per course each lesson's completions in all and in
// the last seven days with the chapter rows and the course total, and the
// load-failed and empty states.

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  calls: [] as string[],
  result: { ok: false } as LearnerCounts,
  board: { ok: true, listed: [], removed: [] } as unknown,
  cached: { ok: true, value: [] } as unknown,
}));

// The Leaderboard section reads with the same session after the guard
// (docs/spec/15-leaderboard-and-frames-plan.md section 2.7); its states are
// in leaderboard-admin.test.tsx.
vi.mock("../server/leaderboard", () => ({
  adminLeaderboard: () => {
    state.calls.push("leaderboard");
    return Promise.resolve(state.board);
  },
}));
vi.mock("../server/leaderboard-actions", () => ({ setLeaderboardBlock: vi.fn() }));
vi.mock("@/content", () => ({
  publicLeaderboard: () => Promise.resolve(state.cached),
}));
vi.mock("@/content/picture-key", () => ({ pictureKey: (path: string) => `key-of-${path.length}` }));
vi.mock("@/features/leaderboard", () => ({
  pictureAddress: (name: string) => `/api/leaderboard/picture/${name}`,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

vi.mock("../server/gate", () => ({
  requireAdminStage: (stage: string) => {
    state.calls.push(`guard:${stage}`);
    return Promise.resolve();
  },
}));
vi.mock("@/infrastructure/db/session-client", () => ({
  createSessionClient: (mode: string) => {
    state.calls.push(`client:${mode}`);
    return Promise.resolve({});
  },
}));
vi.mock("../server/courses", () => ({
  readLearnerCounts: () => {
    state.calls.push("read");
    return Promise.resolve(state.result);
  },
}));

const { LearnersPage } = await import("./learners-page");

beforeEach(() => {
  state.calls = [];
});
afterEach(cleanup);

const counts: LearnerCounts = {
  ok: true,
  days: 7,
  courses: [
    {
      id: "00000000-0000-4000-8000-000000000c01",
      title: "Python basics",
      status: "published",
      completions: 1262,
      recent: 14,
      chapters: [
        {
          id: "00000000-0000-4000-8000-000000000d01",
          title: "First steps",
          lessons: [
            {
              id: "00000000-0000-4000-8000-000000000e01",
              title: "Print",
              status: "published",
              completions: 1250,
              recent: 12,
            },
            {
              id: "00000000-0000-4000-8000-000000000e02",
              title: "Ask",
              status: "archived",
              completions: 12,
              recent: 2,
            },
          ],
        },
        { id: "00000000-0000-4000-8000-000000000d02", title: "Empty", lessons: [] },
      ],
    },
    {
      id: "00000000-0000-4000-8000-000000000c02",
      title: "Loops",
      status: "draft",
      completions: 0,
      recent: 0,
      chapters: [],
    },
  ],
};

describe("LearnersPage [FR-ADM-13]", () => {
  // docs/spec/15-leaderboard-and-frames-plan.md section 0: no page sends a user ID.
  it("[FR-LDB-04] [T-26] hands the Leaderboard section no user ID and no picture path", async () => {
    const listed = "00000000-0000-4000-8000-000000002001";
    const removed = "00000000-0000-4000-8000-000000002004";
    state.result = counts;
    state.board = {
      ok: true,
      listed: [
        {
          userId: listed,
          displayName: "Sam",
          picturePath: `${listed}/${"a".repeat(32)}.webp`,
          xp: 30,
          place: 1,
        },
      ],
      removed: [{ userId: removed, displayName: "Rami", picturePath: null, xp: 10 }],
    };
    state.cached = { ok: true, value: [] };
    const page = await LearnersPage();
    const section = (page.props as { leaderboard: { props: { view: unknown } } }).leaderboard;
    const sent = JSON.stringify(section.props.view);
    expect(sent).toContain("Sam");
    expect(sent).toContain("Rami");
    expect(sent).not.toContain("00000000-0000-4000-8000-");
    expect(sent).not.toContain(".webp");
    state.board = { ok: true, listed: [], removed: [] };
  });

  it("[FR-LDB-04] draws a listed learner's picture exactly when the public address serves it", async () => {
    const id = "00000000-0000-4000-8000-000000002001";
    const path = `${id}/${"a".repeat(32)}.webp`;
    state.result = counts;
    state.board = {
      ok: true,
      listed: [{ userId: id, displayName: "Sam", picturePath: path, xp: 30, place: 1 }],
      removed: [],
    };
    const pictureOf = async () => {
      const page = await LearnersPage();
      const view = (
        page.props as {
          leaderboard: { props: { view: { listed: { picture: string | undefined }[] } } };
        }
      ).leaderboard.props.view;
      return view.listed[0]?.picture;
    };
    state.cached = { ok: true, value: [{ picturePath: path }] };
    expect(await pictureOf()).toBe(`/api/leaderboard/picture/key-of-${String(path.length)}`);
    // Not in the cached list yet (joined less than a minute ago), or the list is down: the initial.
    state.cached = { ok: true, value: [] };
    expect(await pictureOf()).toBeUndefined();
    state.cached = { ok: false };
    expect(await pictureOf()).toBeUndefined();
    state.board = { ok: true, listed: [], removed: [] };
  });

  it("runs the guard before it reads, through the admin's own session", async () => {
    state.result = counts;
    render(await LearnersPage());
    expect(state.calls).toEqual(["guard:allow", "client:read-only", "read", "leaderboard"]);
  });

  it("shows each lesson's completions in all and in the last seven days, and the course total", async () => {
    state.result = counts;
    render(await LearnersPage());
    expect(screen.getByRole("heading", { level: 1, name: words.title })).toBeTruthy();
    expect(screen.getByText(words.intro(7))).toBeTruthy();
    const table = screen.getByRole("table", { name: words.tableCaption("Python basics") });
    const head = within(table).getAllByRole("rowgroup")[0] as HTMLElement;
    expect(
      within(head)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([words.columnLesson, words.columnStatus, words.columnAll, words.columnRecent(7)]);
    const print = within(table).getByRole("row", { name: /^Print/ });
    expect(
      within(print)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual([words.status.published, "1,250", "12"]);
    // A chapter with no lessons has no row; a chapter with lessons heads them.
    expect(within(table).getByText(words.chapterRow(1, "First steps"))).toBeTruthy();
    expect(within(table).queryByText(words.chapterRow(2, "Empty"))).toBeNull();
    const total = within(table).getByRole("row", { name: new RegExp(`^${words.courseTotal}`) });
    expect(
      within(total)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["1,262", "14"]);
    // A course with no lessons says so instead of an empty table.
    expect(screen.getByText(words.noLessons)).toBeTruthy();
  });

  it("says when the counts could not be read, and when there is no course", async () => {
    state.result = { ok: false };
    render(await LearnersPage());
    expect(screen.getByText(words.loadFailed)).toBeTruthy();
    cleanup();
    state.result = { ok: true, days: 7, courses: [] };
    render(await LearnersPage());
    expect(screen.getByText(words.empty)).toBeTruthy();
  });
});
