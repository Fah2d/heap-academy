// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lessonSettings as words, structure } from "@/messages/admin";
import { LessonSettings, type LessonSettingsProps } from "./lesson-settings";

// A lesson's Settings tools (docs/spec/10-redesign-plan.md section 5.2;
// FR-ADM-03, FR-ADM-09, FR-ADM-12): Move up and Move down, Duplicate, Export
// JSON, and Delete for a draft no learner completed, each with its refusals.

afterEach(cleanup);

const LESSON = "00000000-0000-4000-8000-000000000e01";
const CHAPTER = "00000000-0000-4000-8000-000000000d01";
const ok = <Value,>(value: Value) => Promise.resolve({ ok: true as const, value });
const refuse = (error: string) => () => Promise.resolve({ ok: false as const, error });

function setup(props: Partial<LessonSettingsProps> = {}) {
  const all: LessonSettingsProps = {
    lesson: {
      id: LESSON,
      title: "Ask",
      slug: "ask",
      chapterId: CHAPTER,
      status: "draft",
      completions: 0,
      place: { index: 0, count: 3 },
    },
    unsaved: false,
    reorder: vi.fn(() => ok(null)),
    duplicateLesson: vi.fn(() =>
      ok({ id: "00000000-0000-4000-8000-000000000e02", slug: "ask-copy" }),
    ),
    exportLesson: vi.fn(() => ok({ fileName: "ask.lesson.json", text: "{}\n" })),
    deleteLesson: vi.fn(() => ok(null)),
    refresh: vi.fn(),
    mayLeave: vi.fn(() => true),
    onDuplicated: vi.fn(),
    onDeleted: vi.fn(),
    download: vi.fn(),
    ...props,
  };
  render(<LessonSettings {...all} />);
  return all;
}

describe("LessonSettings [FR-ADM-03, FR-ADM-09]", () => {
  it("says the lesson's place, and offers no Move up for the first lesson", () => {
    setup();
    expect(screen.getByText(words.place(0, 3))).toBeTruthy();
    expect(
      screen.getByRole("button", { name: structure.moveUp("Ask") }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("[FR-ADM-12] exports the lesson as last saved, as a file named for its address", async () => {
    const all = setup();
    await userEvent.click(screen.getByRole("button", { name: words.exportLesson }));
    expect(all.exportLesson).toHaveBeenCalledWith({ id: LESSON });
    await waitFor(() => expect(all.download).toHaveBeenCalledWith("ask.lesson.json", "{}\n"));
    expect(screen.getByRole("status").textContent).toBe(words.exported("ask.lesson.json"));
  });

  it("asks about unsaved changes before a copy opens, and makes none when the owner stays", async () => {
    const all = setup({ mayLeave: vi.fn(() => false) });
    await userEvent.click(screen.getByRole("button", { name: words.duplicate }));
    expect(all.duplicateLesson).not.toHaveBeenCalled();
    expect(all.onDuplicated).not.toHaveBeenCalled();
  });

  it.each([
    ["duplicate", words.duplicate, "lesson_broken"],
    ["duplicate", words.duplicate, "import_left_draft"],
    ["export", words.exportLesson, "export_broken"],
    ["export", words.exportLesson, "made_up"],
  ] as const)("explains a refused %s: %s", async (_kind, button, error) => {
    setup({ duplicateLesson: refuse(error), exportLesson: refuse(error) });
    await userEvent.click(screen.getByRole("button", { name: button }));
    const known = Object.hasOwn(words.failure, error)
      ? words.failure[error as keyof typeof words.failure]
      : words.failure.unavailable;
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain(known));
  });

  it("says why a delete was refused, and stays on the lesson", async () => {
    const all = setup({ deleteLesson: refuse("has_completions") });
    await userEvent.click(screen.getByRole("button", { name: words.delete }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: words.delete }),
    );
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(words.failure.has_completions),
    );
    expect(all.onDeleted).not.toHaveBeenCalled();
  });

  it("closes the question without deleting when the owner cancels", async () => {
    const all = setup();
    await userEvent.click(screen.getByRole("button", { name: words.delete }));
    const dialog = screen.getByRole("alertdialog", { name: words.deleteTitle });
    expect(within(dialog).getByText(words.deleteBody("Ask", "ask"))).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: words.cancel }));
    expect(all.deleteLesson).not.toHaveBeenCalled();
  });

  it("says why a move was refused, and reads nothing again", async () => {
    const all = setup({ reorder: refuse("cannot_move") });
    await userEvent.click(screen.getByRole("button", { name: structure.moveDown("Ask") }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(words.failure.cannot_move),
    );
    expect(all.refresh).not.toHaveBeenCalled();
  });
});
