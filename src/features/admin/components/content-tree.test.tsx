// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contentTree as words } from "@/messages/admin";
import type { ContentTree as Tree } from "../types";
import { ContentTree, type ContentTreeProps } from "./content-tree";
import { useLeaveWarning } from "./leave-warning";

// The content tree (docs/spec/10-redesign-plan.md section 5.1; FR-ADM-03):
// status in words beside the color, Show archived, adding a chapter or a
// lesson as a draft that opens, and reordering with the keyboard, saved at
// the item's place among all its siblings and put back when refused.

const navigation = vi.hoisted(() => ({ pathname: "/admin" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const COURSE = "00000000-0000-4000-8000-000000000c01";
const OTHER_COURSE = "00000000-0000-4000-8000-000000000c02";
const CHAPTER = "00000000-0000-4000-8000-000000000d01";
const L1 = "00000000-0000-4000-8000-000000000e01";
const L2 = "00000000-0000-4000-8000-000000000e02";
const L3 = "00000000-0000-4000-8000-000000000e03";

const tree: Tree = {
  ok: true,
  courses: [
    {
      id: COURSE,
      title: "Python basics",
      status: "published",
      chapters: [
        {
          id: CHAPTER,
          title: "First steps",
          lessons: [
            { id: L1, title: "Print", status: "published" },
            { id: L2, title: "Old names", status: "archived" },
            { id: L3, title: "Ask", status: "draft" },
          ],
        },
      ],
    },
    { id: OTHER_COURSE, title: "Retired", status: "archived", chapters: [] },
  ],
};

/**
 * jsdom lays nothing out, and dnd-kit finds the next place by the items'
 * boxes, so each row gets a box by its place in its list.
 */
function layOut() {
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function box(this: Element) {
    const row = this.closest("li");
    const index =
      row?.parentElement === null || row === null
        ? 0
        : [...row.parentElement.children].indexOf(row);
    const top = index * 48;
    return {
      x: 0,
      y: top,
      top,
      left: 0,
      right: 300,
      bottom: top + 44,
      width: 300,
      height: 44,
      toJSON: () => ({}),
    };
  };
  return () => {
    Element.prototype.getBoundingClientRect = original;
  };
}

let restore: () => void = () => undefined;

/** The open row sits 244 px below the bottom of the tree's scrolling list. */
function belowTheEdge(currentId?: string) {
  restore();
  const original = Element.prototype.getBoundingClientRect;
  const box = (top: number, height: number) =>
    ({
      x: 0,
      y: top,
      top,
      left: 0,
      right: 300,
      bottom: top + height,
      width: 300,
      height,
      toJSON: () => ({}),
    }) as DOMRect;
  Element.prototype.getBoundingClientRect = function rect(this: Element) {
    const current =
      this.getAttribute("aria-current") === "page" &&
      (currentId === undefined || this.getAttribute("href")?.endsWith(currentId) === true);
    if (current) return box(700, 44);
    if (this.className.includes("overflow-y-auto")) return box(100, 400);
    return box(0, 44);
  };
  restore = () => {
    Element.prototype.getBoundingClientRect = original;
  };
}
beforeEach(() => {
  restore = layOut();
  navigation.pathname = `/admin/lessons/${L1}`;
});
afterEach(() => {
  cleanup();
  restore();
});

const ok = <Value,>(value: Value) => Promise.resolve({ ok: true as const, value });

function setup(props: Partial<ContentTreeProps> = {}) {
  const all = {
    tree,
    reorder: vi.fn(() => ok(null)),
    saveChapter: vi.fn(() => ok({ id: "00000000-0000-4000-8000-000000000d09" })),
    createLesson: vi.fn(() => ok({ id: "00000000-0000-4000-8000-000000000e09" })),
    refresh: vi.fn(),
    navigate: vi.fn(),
    ...props,
  };
  render(<ContentTree {...all} />);
  return all;
}

const lessonNames = () =>
  within(screen.getByRole("link", { name: /^Print/ }).closest("ol") as HTMLElement)
    .getAllByRole("link")
    .map((link) => link.textContent);

describe("ContentTree [FR-ADM-03]", () => {
  it("shows each course with its status, chapters numbered with their lesson count, and the open lesson", () => {
    setup();
    const nav = screen.getByRole("navigation", { name: words.label });
    expect(within(nav).getByText(words.status.published, { selector: "span" })).toBeTruthy();
    expect(screen.getByText(words.chapterLine(1, "First steps"))).toBeTruthy();
    expect(screen.getByText(words.lessonCount(3))).toBeTruthy();
    // The course of the open lesson is expanded, and the lesson is the current page.
    const current = screen.getByRole("link", { name: `Print, ${words.status.published}` });
    expect(current.getAttribute("aria-current")).toBe("page");
    // A draft says so in words, not by its dot's color alone.
    expect(screen.getByRole("link", { name: `Ask, ${words.status.draft}` })).toBeTruthy();
  });

  it("hides archived courses and lessons until Show archived is ticked", async () => {
    setup();
    expect(screen.queryByText("Old names")).toBeNull();
    expect(screen.queryByText("Retired")).toBeNull();
    await userEvent.click(screen.getByRole("checkbox", { name: words.showArchived }));
    expect(screen.getByRole("link", { name: `Old names, ${words.status.archived}` })).toBeTruthy();
    expect(screen.getByText("Retired")).toBeTruthy();
  });

  it("collapses and expands a course", async () => {
    setup();
    const toggle = screen.getByRole("button", { name: words.showCourse("Python basics") });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    await userEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("says when the tree could not be read, and when there is no course", () => {
    setup({ tree: { ok: false } });
    expect(screen.getByText(words.loadFailed)).toBeTruthy();
    cleanup();
    setup({ tree: { ok: true, courses: [] } });
    expect(screen.getByText(words.empty)).toBeTruthy();
    expect(screen.getByRole("link", { name: words.addCourseLabel }).getAttribute("href")).toBe(
      "/admin/courses/new",
    );
  });

  it("moves a lesson with the keyboard and saves its place among all its lessons, hidden ones too", async () => {
    const { reorder, refresh } = setup();
    const user = userEvent.setup();
    screen.getByRole("button", { name: words.reorder("Print") }).focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await user.keyboard(" ");
    await waitFor(() => expect(reorder).toHaveBeenCalledTimes(1));
    // Print drops after Ask; the archived lesson keeps its place before Ask.
    expect(reorder).toHaveBeenCalledWith({ kind: "lesson", chapterId: CHAPTER, id: L1, to: 2 });
    expect(lessonNames()[0]).toContain("Ask");
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("moves a course with the keyboard and saves its place among all courses, archived ones too", async () => {
    const third = "00000000-0000-4000-8000-000000000c03";
    const withThree: Tree = {
      ok: true,
      courses: [
        ...(tree.ok ? tree.courses : []),
        { id: third, title: "Loops", status: "draft", chapters: [] },
      ],
    };
    const { reorder } = setup({ tree: withThree });
    const user = userEvent.setup();
    screen.getByRole("button", { name: words.reorder("Python basics") }).focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await user.keyboard(" ");
    await waitFor(() => expect(reorder).toHaveBeenCalledTimes(1));
    // Python basics drops after Loops; the archived course keeps its place before it.
    expect(reorder).toHaveBeenCalledWith({ kind: "course", id: COURSE, to: 2 });
  });

  it("moves a chapter with the keyboard and saves its place in its course", async () => {
    const second = "00000000-0000-4000-8000-000000000d02";
    const base = tree.ok ? tree.courses : [];
    const [first, ...rest] = base;
    if (first === undefined) throw new Error("the fixture has a course");
    const withTwo: Tree = {
      ok: true,
      courses: [
        { ...first, chapters: [...first.chapters, { id: second, title: "Loops", lessons: [] }] },
        ...rest,
      ],
    };
    const { reorder } = setup({ tree: withTwo });
    const user = userEvent.setup();
    screen.getByRole("button", { name: words.reorder("First steps") }).focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await user.keyboard(" ");
    await waitFor(() => expect(reorder).toHaveBeenCalledTimes(1));
    expect(reorder).toHaveBeenCalledWith({ kind: "chapter", courseId: COURSE, id: CHAPTER, to: 1 });
  });

  it("scrolls the open item into the list's view when it is below the edge", () => {
    restore();
    const original = Element.prototype.getBoundingClientRect;
    const box = (top: number, height: number) =>
      ({
        x: 0,
        y: top,
        top,
        left: 0,
        right: 300,
        bottom: top + height,
        width: 300,
        height,
        toJSON: () => ({}),
      }) as DOMRect;
    Element.prototype.getBoundingClientRect = function rect(this: Element) {
      if (this.getAttribute("aria-current") === "page") return box(700, 44);
      if (this.className.includes("overflow-y-auto")) return box(100, 400);
      return box(0, 44);
    };
    restore = () => {
      Element.prototype.getBoundingClientRect = original;
    };
    setup();
    const list = screen.getByRole("link", { name: /^Print/ }).closest(".overflow-y-auto");
    // The row's bottom at 744 is 244 px under the list's bottom at 500.
    expect(list?.scrollTop).toBe(244);
  });

  it("leaves the list where it is when another course is opened", async () => {
    const third = "00000000-0000-4000-8000-000000000c03";
    const withThree: Tree = {
      ok: true,
      courses: [
        ...(tree.ok ? tree.courses : []),
        { id: third, title: "Loops", status: "draft", chapters: [] },
      ],
    };
    belowTheEdge();
    setup({ tree: withThree });
    const list = screen.getByRole("link", { name: /^Print/ }).closest(".overflow-y-auto");
    if (!(list instanceof HTMLElement)) throw new Error("the tree has a scrolling list");
    list.scrollTop = 0;
    await userEvent.click(screen.getByRole("button", { name: words.showCourse("Loops") }));
    expect(list.scrollTop).toBe(0);
  });

  it("scrolls to the open item when the tree read again first holds it", () => {
    const copy = "00000000-0000-4000-8000-000000000e09";
    navigation.pathname = `/admin/lessons/${copy}`;
    belowTheEdge(copy);
    const props = {
      tree,
      reorder: vi.fn(() => ok(null)),
      saveChapter: vi.fn(() => ok({ id: "00000000-0000-4000-8000-000000000d09" })),
      createLesson: vi.fn(() => ok({ id: copy })),
      refresh: vi.fn(),
      navigate: vi.fn(),
    };
    const { rerender } = render(<ContentTree {...props} />);
    const base = tree.ok ? tree.courses : [];
    const [first, ...rest] = base;
    if (first === undefined) throw new Error("the fixture has a course");
    const [chapter] = first.chapters;
    if (chapter === undefined) throw new Error("the fixture has a chapter");
    const withCopy: Tree = {
      ok: true,
      courses: [
        {
          ...first,
          chapters: [
            {
              ...chapter,
              lessons: [...chapter.lessons, { id: copy, title: "Print", status: "draft" }],
            },
          ],
        },
        ...rest,
      ],
    };
    rerender(<ContentTree {...props} tree={withCopy} />);
    const list = screen
      .getByRole("link", { name: `Print, ${words.status.draft}` })
      .closest(".overflow-y-auto");
    expect(list?.scrollTop).toBe(244);
  });

  it("puts a drop back when it could not be saved, and says to try again", async () => {
    setup({
      reorder: vi.fn(() => Promise.resolve({ ok: false as const, error: "unavailable" })),
    });
    const user = userEvent.setup();
    screen.getByRole("button", { name: words.reorder("Print") }).focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await user.keyboard(" ");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain(words.moveFailed));
  });

  it("puts a refused drop back, and says so", async () => {
    const { reorder } = setup({
      reorder: vi.fn(() => Promise.resolve({ ok: false as const, error: "cannot_move" })),
    });
    const user = userEvent.setup();
    screen.getByRole("button", { name: words.reorder("Print") }).focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await user.keyboard(" ");
    await waitFor(() => expect(reorder).toHaveBeenCalledTimes(1));
    // The order changed somewhere else, so the tree says to reload.
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain(words.moveStale));
    expect(lessonNames()[0]).toContain("Print");
  });

  it("adds a lesson as a draft with the default title, then opens it", async () => {
    const { createLesson, navigate } = setup();
    await userEvent.click(
      screen.getByRole("button", { name: words.addLessonLabel("First steps") }),
    );
    expect(createLesson).toHaveBeenCalledWith({
      courseId: COURSE,
      chapterId: CHAPTER,
      title: words.newLessonTitle,
    });
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith("/admin/lessons/00000000-0000-4000-8000-000000000e09"),
    );
  });

  it("adds a chapter with the default title, then opens it to be renamed", async () => {
    const { saveChapter, navigate } = setup();
    await userEvent.click(
      screen.getByRole("button", { name: words.addChapterLabel("Python basics") }),
    );
    expect(saveChapter).toHaveBeenCalledWith({
      courseId: COURSE,
      title: words.newChapterTitle,
      summary: "",
      titleAr: null,
      summaryAr: null,
    });
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        `/admin/courses/${COURSE}?tab=chapters&rename=00000000-0000-4000-8000-000000000d09`,
      ),
    );
  });

  it("[FR-ADM-10] asks before adding over an editor's unsaved changes, and adds nothing when the owner stays", async () => {
    const confirm = vi.fn(() => false);
    function UnsavedEditor() {
      useLeaveWarning(true, "Unsaved", confirm);
      return null;
    }
    const createLesson = vi.fn(() => ok({ id: L3 }));
    render(<UnsavedEditor />);
    setup({ createLesson });
    await userEvent.click(
      screen.getByRole("button", { name: words.addLessonLabel("First steps") }),
    );
    expect(confirm).toHaveBeenCalledWith("Unsaved");
    expect(createLesson).not.toHaveBeenCalled();
  });

  it("says when a draft could not be added", async () => {
    setup({
      createLesson: vi.fn(() => Promise.resolve({ ok: false as const, error: "unavailable" })),
    });
    await userEvent.click(
      screen.getByRole("button", { name: words.addLessonLabel("First steps") }),
    );
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(words.addLessonFailed),
    );
  });

  it("says when a chapter could not be added", async () => {
    setup({
      saveChapter: vi.fn(() => Promise.resolve({ ok: false as const, error: "unavailable" })),
    });
    await userEvent.click(
      screen.getByRole("button", { name: words.addChapterLabel("Python basics") }),
    );
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(words.addChapterFailed),
    );
  });
});

describe("ContentTree drag announcements [NFR-A11Y-03]", () => {
  it("names the item and its place as it is picked up, moved, and put back", async () => {
    setup();
    const user = userEvent.setup();
    screen.getByRole("button", { name: words.reorder("Print") }).focus();
    await user.keyboard(" ");
    await waitFor(() => expect(document.body.textContent).toContain(words.pickedUp("Print", 0, 2)));
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(document.body.textContent).toContain(words.movedTo("Print", 1, 2)));
    await act(async () => {
      await user.keyboard("{Escape}");
    });
    await waitFor(() => expect(document.body.textContent).toContain(words.cancelled("Print")));
  });
});
