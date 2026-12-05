// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { courseEditor as words, structure } from "@/messages/admin";
import { CourseDetailsForm, type SaveCourse } from "./course-details-form";
import { NewCourseForm } from "./new-course-form";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

// A new course (FR-ADM-03, FR-ADM-10): every field that is wrong is named
// before anything is sent, and a create opens the new course's editor. Edits
// are the course editor's (course-editor.test.tsx).

afterEach(cleanup);

/**
 * An announced notice's region is in the page first and its words follow a
 * frame later (`LiveRegion`), so the test waits for the words in the region.
 */
async function expectAlert(text: string) {
  await waitFor(() => {
    expect(screen.getByRole("alert").textContent).toContain(text);
  });
}

const ID = "00000000-0000-4000-8000-000000000c01";
const never = () => new Promise<never>(() => undefined);
/** What a new course sends: English only, a Python course for beginners. */
const created = {
  title: "Python basics",
  slug: "python-basics",
  summary: "Write your first programs.",
  outcomes: ["Print a line"],
  titleAr: null,
  summaryAr: null,
  outcomesAr: null,
  track: "python",
  level: "beginner",
  announced: false,
};

describe("CourseDetailsForm and NewCourseForm [FR-ADM-03, FR-ADM-10]", () => {
  it("names each wrong field, focuses the first, and sends nothing", async () => {
    const save = vi.fn<SaveCourse>(never);
    const user = userEvent.setup();
    render(<NewCourseForm saveCourse={save} navigate={() => undefined} />);
    await user.type(screen.getByLabelText(words.slugLabel), "Not A Slug");
    await user.click(screen.getByRole("button", { name: words.create }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByText(words.fieldInvalid.title)).toBeTruthy();
    expect(screen.getByText(words.fieldInvalid.slug)).toBeTruthy();
    expect(screen.getByText(words.fieldInvalid.summary)).toBeTruthy();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText(words.titleLabel)),
    );
  });

  it("creates a course with the outcome lines filled, then opens its editor", async () => {
    const save = vi.fn<SaveCourse>(() => Promise.resolve({ ok: true, value: { id: ID } }));
    const navigate = vi.fn();
    const user = userEvent.setup();
    render(<NewCourseForm saveCourse={save} navigate={navigate} />);
    await user.type(screen.getByLabelText(words.titleLabel), " Python basics ");
    await user.type(screen.getByLabelText(words.slugLabel), "python-basics");
    await user.type(screen.getByLabelText(words.summaryLabel), "Write your first programs.");
    await user.type(screen.getByLabelText(words.outcomeLabel(2)), "Print a line");
    await user.click(screen.getByRole("button", { name: words.create }));
    expect(save).toHaveBeenCalledWith({ details: created });
    expect(navigate).toHaveBeenCalledWith(`/admin/courses/${ID}`);
    // Nothing is left unsaved, so the browser does not ask on the way out.
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
  });

  it("opens the new course's editor inside the app, so nothing typed there is lost to a page load", async () => {
    const save = vi.fn<SaveCourse>(() => Promise.resolve({ ok: true, value: { id: ID } }));
    const user = userEvent.setup();
    render(<NewCourseForm saveCourse={save} />);
    await user.type(screen.getByLabelText(words.titleLabel), "Python basics");
    await user.type(screen.getByLabelText(words.slugLabel), "python-basics");
    await user.type(screen.getByLabelText(words.summaryLabel), "Write your first programs.");
    await user.click(screen.getByRole("button", { name: words.create }));
    expect(router.push).toHaveBeenCalledWith(`/admin/courses/${ID}`);
  });

  it("names a taken address and keeps what was typed", async () => {
    const user = userEvent.setup();
    render(
      <NewCourseForm
        saveCourse={() => Promise.resolve({ ok: false, error: "slug_taken" })}
        navigate={() => undefined}
      />,
    );
    await user.type(screen.getByLabelText(words.titleLabel), "T");
    await user.type(screen.getByLabelText(words.slugLabel), "taken");
    await user.type(screen.getByLabelText(words.summaryLabel), "S");
    await user.click(screen.getByRole("button", { name: words.create }));
    // The Address field's own error, with focus on it.
    const slug = screen.getByLabelText<HTMLInputElement>(words.slugLabel);
    expect(slug.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(structure.failure.slug_taken)).toBeTruthy();
    expect(document.activeElement).toBe(slug);
    expect(slug.value).toBe("taken");
    expect(screen.queryByRole("alert")).toBeNull();
    // Focus moves once: typing in another field afterwards stays there.
    const title = screen.getByLabelText<HTMLInputElement>(words.titleLabel);
    await user.click(title);
    await user.type(title, "itle");
    expect(document.activeElement).toBe(title);
    expect(title.value).toBe("Title");
    expect(slug.value).toBe("taken");
  });

  it.each([
    ["an empty field", () => Promise.reject(new Error("not sent")), ""],
    ["a taken address", () => Promise.resolve({ ok: false, error: "slug_taken" } as const), "S"],
  ])(
    "focuses %s in the render that marks it, however late the frame comes",
    async (_case, saveCourse, summary) => {
      // A frame that comes at once stands for a slow machine, where the next
      // frame arrives before React has marked the field.
      const frame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
        callback(0);
        return 0;
      });
      try {
        const user = userEvent.setup();
        render(<NewCourseForm saveCourse={saveCourse} navigate={() => undefined} />);
        await user.type(screen.getByLabelText(words.titleLabel), "T");
        await user.type(screen.getByLabelText(words.slugLabel), "taken");
        if (summary !== "") await user.type(screen.getByLabelText(words.summaryLabel), summary);
        await user.click(screen.getByRole("button", { name: words.create }));
        const marked = document.querySelector("input[aria-invalid='true']");
        expect(marked).not.toBeNull();
        expect(document.activeElement).toBe(marked);
      } finally {
        frame.mockRestore();
      }
    },
  );

  it("shows the creating state while the save is on its way", async () => {
    const user = userEvent.setup();
    render(<CourseDetailsForm save={never} onCreated={() => undefined} />);
    await user.type(screen.getByLabelText(words.titleLabel), "Python basics");
    await user.type(screen.getByLabelText(words.slugLabel), "python-basics");
    await user.type(screen.getByLabelText(words.summaryLabel), "Write your first programs.");
    await user.click(screen.getByRole("button", { name: words.create }));
    // Pending keeps the button focusable, so focus does not fall to the page.
    const creating = screen.getByRole("button", { name: words.creating });
    expect(creating.hasAttribute("data-pending")).toBe(true);
    expect(document.activeElement).toBe(creating);
  });

  it("says when the course could not be created, and keeps what was typed", async () => {
    const user = userEvent.setup();
    render(
      <CourseDetailsForm
        save={() => Promise.resolve({ ok: false, error: "unavailable" })}
        onCreated={() => undefined}
      />,
    );
    await user.type(screen.getByLabelText(words.titleLabel), "Python basics");
    await user.type(screen.getByLabelText(words.slugLabel), "python-basics");
    await user.type(screen.getByLabelText(words.summaryLabel), "Write your first programs.");
    await user.click(screen.getByRole("button", { name: words.create }));
    await expectAlert(structure.failure.unavailable);
    expect(screen.getByLabelText<HTMLInputElement>(words.titleLabel).value).toBe("Python basics");
  });

  it("[FR-ADM-10] asks before leaving once anything is typed", async () => {
    const user = userEvent.setup();
    render(<CourseDetailsForm save={never} onCreated={() => undefined} />);
    const before = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(before);
    expect(before.defaultPrevented).toBe(false);
    await user.type(screen.getByLabelText(words.outcomeLabel(3)), "Loops");
    const after = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(true);
  });
});
