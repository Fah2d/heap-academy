// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  arabicFields,
  courseEditor as words,
  courseSettings,
  editorFrame,
  structure,
} from "@/messages/admin";
import type { EditorCourse } from "../types";
import { CourseEditor, type CourseEditorProps } from "./course-editor";
import type { SaveCourse } from "./course-details-form";

// The course editor (docs/spec/10-redesign-plan.md section 5.1; FR-ADM-03,
// FR-ADM-10, NFR-I18N-04): four tabs, one Save for the English, Arabic and
// Settings fields over the loaded version, a wrong field shown on its tab,
// and a newer version from a reorder taken when nothing it loaded changed.

const search = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => search.params,
}));

beforeEach(() => {
  search.params = new URLSearchParams();
});
afterEach(cleanup);

const ID = "00000000-0000-4000-8000-000000000c01";
const LOADED = "2026-11-21T08:00:00.123456+00:00";
const NEWER = "2026-11-21T08:05:00.654321+00:00";
const ok = <Value,>(value: Value) => Promise.resolve({ ok: true as const, value });

const course: EditorCourse = {
  id: ID,
  slug: "python-basics",
  title: "Python basics",
  summary: "Write your first programs.",
  outcomes: ["Print a line"],
  titleAr: null,
  summaryAr: null,
  outcomesAr: null,
  track: "python",
  level: "beginner",
  announced: false,
  status: "draft",
  loadedAt: LOADED,
  chapters: [
    {
      id: "00000000-0000-4000-8000-000000000d01",
      title: "First steps",
      summary: "",
      titleAr: null,
      summaryAr: null,
      loadedAt: LOADED,
      lessons: [],
    },
  ],
};

function setup(props: Partial<CourseEditorProps> = {}) {
  const all: CourseEditorProps = {
    course,
    saveCourse: vi.fn<SaveCourse>(() => ok({ id: ID, updatedAt: NEWER })),
    setStatus: vi.fn(() => ok({ updatedAt: NEWER })),
    saveChapter: vi.fn(() => ok({ id: "x" })),
    deleteChapter: vi.fn(() => ok(null)),
    reorder: vi.fn(() => ok(null)),
    exportCourse: vi.fn(),
    importLesson: vi.fn(),
    refresh: vi.fn(),
    ...props,
  };
  const { rerender } = render(<CourseEditor {...all} />);
  return {
    ...all,
    rerender: (next: EditorCourse) => rerender(<CourseEditor {...all} course={next} />),
  };
}

const field = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;
const openTab = (name: string) => userEvent.click(screen.getByRole("tab", { name }));
const save = () => userEvent.click(screen.getByRole("button", { name: words.save }));

describe("CourseEditor [FR-ADM-03]", () => {
  it("shows the breadcrumb, title, status, and four tabs, with Arabic missing", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: "Python basics" })).toBeTruthy();
    expect(screen.getByText(words.lessonStatus.draft, { selector: "span" })).toBeTruthy();
    expect(screen.getAllByRole("tab")).toEqual([
      screen.getByRole("tab", { name: editorFrame.english }),
      screen.getByRole("tab", { name: editorFrame.arabicMissing }),
      screen.getByRole("tab", { name: editorFrame.chapters }),
      screen.getByRole("tab", { name: editorFrame.settings }),
    ]);
    expect(screen.getByText(editorFrame.allSaved)).toBeTruthy();
  });

  it("opens the tab the address names, such as Chapters after a chapter is added", () => {
    search.params = new URLSearchParams("tab=chapters");
    setup();
    expect(
      screen.getByRole("tab", { name: editorFrame.chapters }).getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("opens Chapters when a chapter is added from the tree while the course is open", () => {
    const all = setup();
    search.params = new URLSearchParams("tab=chapters&rename=x");
    all.rerender(course);
    expect(
      screen.getByRole("tab", { name: editorFrame.chapters }).getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("[NFR-I18N-04] saves the English, Arabic and Settings fields at once, over the loaded version", async () => {
    const all = setup();
    await userEvent.type(field(words.summaryLabel), " Today.");
    await openTab(editorFrame.arabicMissing);
    const titleAr = field(arabicFields.titleLabel);
    expect(titleAr.getAttribute("dir")).toBe("rtl");
    await userEvent.type(titleAr, "أساسيات بايثون");
    await userEvent.type(field(arabicFields.summaryLabel), "اكتب برامجك الأولى.");
    await userEvent.type(field(arabicFields.outcomeLabel(1)), "اطبع سطرًا");
    // Title and summary are both written, so the tab no longer says missing.
    expect(screen.getByRole("tab", { name: editorFrame.arabic })).toBeTruthy();
    await openTab(editorFrame.settings);
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: courseSettings.levelLabel }),
      "intermediate",
    );
    expect(screen.getByText(editorFrame.unsaved)).toBeTruthy();
    await save();
    expect(all.saveCourse).toHaveBeenCalledWith({
      id: ID,
      loadedAt: LOADED,
      details: {
        title: "Python basics",
        slug: "python-basics",
        summary: "Write your first programs. Today.",
        outcomes: ["Print a line"],
        titleAr: "أساسيات بايثون",
        summaryAr: "اكتب برامجك الأولى.",
        outcomesAr: ["اطبع سطرًا"],
        track: "python",
        level: "intermediate",
        announced: false,
      },
    });
    await waitFor(() => expect(screen.getByText(editorFrame.allSaved)).toBeTruthy());
    expect(all.refresh).toHaveBeenCalled();
    // The next save names the version this one left.
    await openTab(editorFrame.english);
    await userEvent.type(field(words.titleLabel), "!");
    await save();
    expect(all.saveCourse).toHaveBeenLastCalledWith(expect.objectContaining({ loadedAt: NEWER }));
  });

  it("[FR-ADM-10] keeps text typed while a save is in flight, and still calls it unsaved", async () => {
    let answer: (value: { ok: true; value: { id: string; updatedAt: string } }) => void = () =>
      undefined;
    setup({
      saveCourse: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    await userEvent.type(field(words.summaryLabel), " Today.");
    await save();
    await userEvent.type(field(words.summaryLabel), " Again.");
    answer({ ok: true, value: { id: ID, updatedAt: NEWER } });
    await waitFor(() => expect(screen.getByText(editorFrame.unsaved)).toBeTruthy());
    expect(field(words.summaryLabel).value).toBe("Write your first programs. Today. Again.");
  });

  it("shows the tab of the first wrong field, in the order the tabs are shown, and focuses it", async () => {
    const all = setup();
    await openTab(editorFrame.settings);
    await userEvent.clear(screen.getByRole("textbox", { name: words.slugLabel }));
    await userEvent.type(screen.getByRole("textbox", { name: words.slugLabel }), "Not A Slug");
    await openTab(editorFrame.arabicMissing);
    await userEvent.type(field(arabicFields.outcomeLabel(3)), "سطر");
    await save();
    expect(all.saveCourse).not.toHaveBeenCalled();
    // Arabic comes before Settings, so it is shown, at the outcome with no English line.
    expect(
      screen.getByRole("tab", { name: editorFrame.arabicMissing }).getAttribute("aria-selected"),
    ).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(field(arabicFields.outcomeLabel(3))));
  });

  it("marks a taken address on the Settings tab", async () => {
    setup({ saveCourse: () => Promise.resolve({ ok: false, error: "slug_taken" }) });
    await save();
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: editorFrame.settings }).getAttribute("aria-selected"),
      ).toBe("true"),
    );
    expect(screen.getByText(structure.failure.slug_taken)).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("textbox", { name: words.slugLabel })),
    );
  });

  it("[FR-ADM-10] refuses a save over a newer version, with Reload, and keeps the changes", async () => {
    setup({ saveCourse: () => Promise.resolve({ ok: false, error: "stale" }) });
    await userEvent.type(field(words.titleLabel), "!");
    await save();
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(structure.failure.stale),
    );
    expect(screen.getByRole("button", { name: structure.reload })).toBeTruthy();
    expect(field(words.titleLabel).value).toBe("Python basics!");
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it("[FR-ADM-10] takes a newer version read after a reorder, so the next save is not refused", async () => {
    const all = setup();
    all.rerender({ ...course, loadedAt: NEWER });
    await userEvent.type(field(words.titleLabel), "!");
    await save();
    expect(all.saveCourse).toHaveBeenCalledWith(expect.objectContaining({ loadedAt: NEWER }));
  });

  it("[FR-ADM-10] keeps its own version when the course read again differs from what it loaded", async () => {
    const all = setup();
    all.rerender({ ...course, title: "Changed elsewhere", loadedAt: NEWER });
    await userEvent.type(field(words.titleLabel), "!");
    await save();
    expect(all.saveCourse).toHaveBeenCalledWith(expect.objectContaining({ loadedAt: LOADED }));
  });

  it("[FR-ADM-03] shows a draft as soon on the catalog with the Settings switch, saved with the rest", async () => {
    const all = setup();
    await openTab(editorFrame.settings);
    const announce = screen.getByRole("switch", { name: courseSettings.announceLabel });
    expect((announce as HTMLInputElement).checked).toBe(false);
    expect(announce.getAttribute("aria-describedby")).toBe(
      screen.getByText(courseSettings.announceHelp).id,
    );
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: courseSettings.trackLabel }),
      "java",
    );
    await userEvent.click(screen.getByText(courseSettings.announceLabel));
    expect((announce as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(editorFrame.unsaved)).toBeTruthy();
    await save();
    expect(all.saveCourse).toHaveBeenCalledWith(
      expect.objectContaining({
        details: expect.objectContaining({ track: "java", announced: true }),
      }),
    );
    await waitFor(() => expect(screen.getByText(editorFrame.allSaved)).toBeTruthy());
    // Saved, the status says the draft is partly public.
    expect(screen.getByText(words.statusExplainAnnounced, { exact: false })).toBeTruthy();
    expect(screen.queryByText(words.statusExplain.draft, { exact: false })).toBeNull();
  });

  it.each(["published", "archived"] as const)(
    "[FR-ADM-03] offers the soon switch only on a draft: a %s course has it off and disabled, and says why",
    async (status) => {
      setup({ course: { ...course, status } });
      await openTab(editorFrame.settings);
      const announce = screen.getByRole("switch", { name: courseSettings.announceLabel });
      expect((announce as HTMLInputElement).disabled).toBe(true);
      expect((announce as HTMLInputElement).checked).toBe(false);
      expect(announce.getAttribute("aria-describedby")).toBe(
        screen.getByText(courseSettings.announceDraftOnly).id,
      );
    },
  );

  it("[FR-ADM-03] turns the soon switch off when the course is published, and stays saved", async () => {
    setup({ course: { ...course, announced: true } });
    await openTab(editorFrame.settings);
    const announce = screen.getByRole("switch", { name: courseSettings.announceLabel });
    expect((announce as HTMLInputElement).checked).toBe(true);
    const status = screen.getByRole("group", { name: words.statusHeading });
    await userEvent.click(
      within(status).getByRole("button", { name: words.statusAction.published }),
    );
    await waitFor(() => expect((announce as HTMLInputElement).disabled).toBe(true));
    expect((announce as HTMLInputElement).checked).toBe(false);
    // The database cleared it too, so nothing is left to save.
    expect(screen.getByText(editorFrame.allSaved)).toBeTruthy();
  });

  it("holds the chapters, the status and export and import on their tabs", async () => {
    setup();
    await openTab(editorFrame.chapters);
    expect(screen.getByRole("heading", { level: 2, name: words.chaptersHeading })).toBeTruthy();
    await openTab(editorFrame.settings);
    const status = screen.getByRole("group", { name: words.statusHeading });
    expect(within(status).getByRole("button", { name: words.statusAction.published })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: courseSettings.trackLabel })).toBeTruthy();
  });
});
