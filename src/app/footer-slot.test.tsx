import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The `footer` slot (src/app/@footer): the lesson workspace has no footer,
// every other page keeps it (docs/spec/13-lesson-declutter-plan.md section 2.7).

const shown = vi.hoisted(() => ({ value: true }));
vi.mock("@/features/catalog", () => ({
  lessonShown: () => Promise.resolve(shown.value),
}));
vi.mock("@/features/shell", () => ({
  SiteFooter: () => <footer>site footer</footer>,
}));

const { default: WorkspaceFooter } =
  await import("./@footer/[locale]/learn/[course]/[lesson]/page");
const { default: SiteFooterSlot } = await import("./@footer/[...rest]/page");
const { default: HomeFooter } = await import("./@footer/[locale]/page");
const { default: DefaultFooter } = await import("./@footer/default");

const params = Promise.resolve({ course: "python-basics", lesson: "print-a-message" });

describe("the footer slot", () => {
  it("[FR-SYS-03] draws no footer on a lesson that is shown", async () => {
    shown.value = true;
    expect(await WorkspaceFooter({ params })).toBeNull();
  });

  it("[FR-SYS-03] keeps the footer where a lesson address shows the not-found or error page", async () => {
    shown.value = false;
    const footer = await WorkspaceFooter({ params });
    expect(renderToString(footer)).toBe("<footer>site footer</footer>");
  });

  it("[FR-SYS-03] keeps the footer on the course page and every other page", () => {
    // A course page (/courses/python-basics, /ar/courses/python-basics) falls to `[...rest]`.
    expect(renderToString(<SiteFooterSlot />)).toBe("<footer>site footer</footer>");
    expect(renderToString(<HomeFooter />)).toBe("<footer>site footer</footer>");
    expect(renderToString(<DefaultFooter />)).toBe("<footer>site footer</footer>");
  });
});
