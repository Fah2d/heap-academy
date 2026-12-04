// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { courseEditor, structure } from "@/messages/admin";
import type { EditorChapter } from "../types";
import { LessonRows } from "./lesson-rows";

// A chapter's lessons in the course editor (FR-ADM-03, docs/spec/03-experience.md
// section 7.3): each opens its editor and moves with the keyboard.

afterEach(() => {
  cleanup();
});

const FIRST = "00000000-0000-4000-8000-000000000e01";
const SECOND = "00000000-0000-4000-8000-000000000e02";
const chapter: EditorChapter = {
  id: "00000000-0000-4000-8000-000000000d01",
  title: "First steps",
  summary: "",
  titleAr: null,
  summaryAr: null,
  loadedAt: "2026-11-22T08:00:00.000001+00:00",
  lessons: [
    { id: FIRST, title: "Print", status: "published", completions: 1250 },
    { id: SECOND, title: "Ask", status: "draft", completions: 0 },
  ],
};
const ok = <Value,>(value: Value) => Promise.resolve({ ok: true as const, value });

describe("LessonRows [FR-ADM-03]", () => {
  it("numbers each lesson, links it to its editor, and shows its status", () => {
    render(<LessonRows chapter={chapter} chapterNumber={2} reorder={vi.fn()} refresh={vi.fn()} />);
    const list = screen.getByRole("list", {
      name: courseEditor.chapterLessonsLabel("First steps"),
    });
    const rows = within(list).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent?.slice(0, 3))).toEqual(["2.1", "2.2"]);
    expect(screen.getByRole("link", { name: "Ask" }).getAttribute("href")).toBe(
      `/admin/lessons/${SECOND}`,
    );
    expect(within(rows[0]!).getByText(courseEditor.lessonStatus.published)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: structure.moveUp("Print") }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("[FR-ADM-13] shows how many learners completed each lesson", () => {
    render(<LessonRows chapter={chapter} chapterNumber={1} reorder={vi.fn()} refresh={vi.fn()} />);
    const rows = within(
      screen.getByRole("list", { name: courseEditor.chapterLessonsLabel("First steps") }),
    ).getAllByRole("listitem");
    expect(within(rows[0]!).getByText("1,250 completions")).toBeTruthy();
    expect(within(rows[1]!).getByText("0 completions")).toBeTruthy();
    expect(courseEditor.completions(1)).toBe("1 completion");
  });

  it("moves a lesson in its chapter and reads the course again", async () => {
    const reorder = vi.fn(() => ok(null));
    const refresh = vi.fn();
    render(<LessonRows chapter={chapter} chapterNumber={1} reorder={reorder} refresh={refresh} />);
    await userEvent.click(screen.getByRole("button", { name: structure.moveDown("Print") }));
    expect(reorder).toHaveBeenCalledWith({
      kind: "lesson",
      chapterId: chapter.id,
      id: FIRST,
      direction: "down",
    });
    expect(refresh).toHaveBeenCalledOnce();
    expect(screen.getByRole("status").textContent).toBe(structure.moved);
  });

  it("explains a refused move and reads nothing again", async () => {
    const refresh = vi.fn();
    render(
      <LessonRows
        chapter={chapter}
        chapterNumber={1}
        reorder={() => Promise.resolve({ ok: false, error: "cannot_move" })}
        refresh={refresh}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: structure.moveUp("Ask") }));
    expect(await screen.findByText(structure.failure.cannot_move)).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("says when the chapter has no lessons", () => {
    render(
      <LessonRows
        chapter={{ ...chapter, lessons: [] }}
        chapterNumber={1}
        reorder={vi.fn()}
        refresh={vi.fn()}
      />,
    );
    expect(screen.getByText(courseEditor.chapterLessonsEmpty)).toBeTruthy();
  });
});
