// @vitest-environment jsdom
import { cleanup, render as renderBare, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactElement, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogs, MessagesProvider, translator } from "@/messages/testing";
import { Hints } from "./hints";
import { LessonNav } from "./lesson-nav";
import { PythonStatus } from "./python-status";

const words = catalogs.en.workspace;
const t = translator();

/** Renders under the English catalog, as the app does. */
const render = (ui: ReactElement) => renderBare(ui, { wrapper: MessagesProvider });

afterEach(() => {
  cleanup();
});

/** The workspace keeps the count; this holds it as the workspace does. */
function CountedHints({ hints }: { hints: readonly string[] }) {
  const [shown, setShown] = useState(0);
  return (
    <Hints
      hints={hints}
      shown={shown}
      onShow={() => {
        setShown((current) => current + 1);
      }}
    />
  );
}

describe("[FR-WSP-17] Python's status", () => {
  it("keeps a row of its own at tablet width in the workspace, and not beside the home editor's buttons", () => {
    const { container, rerender } = render(
      <PythonStatus runtime={{ name: "ready" }} progress={undefined} onRetry={() => undefined} />,
    );
    const status = () => container.querySelector("[data-python]")?.className ?? "";
    expect(status()).toContain("md:max-lg:basis-full");
    rerender(
      <PythonStatus
        reserveRow={false}
        runtime={{ name: "ready" }}
        progress={undefined}
        onRetry={() => undefined}
      />,
    );
    expect(status()).not.toContain("md:max-lg:basis-full");
    expect(status()).not.toContain("md:max-lg:min-h-target");
  });

  it("shows real download progress while Python starts", () => {
    render(
      <PythonStatus
        runtime={{ name: "loading", pending: null }}
        progress={{ loadedBytes: 2_700_000, totalBytes: 5_500_000 }}
        onRetry={() => undefined}
      />,
    );
    expect(screen.getByRole("progressbar", { name: words.starting })).toBeTruthy();
    expect(screen.getByText("2.7 of 5.5 MB")).toBeTruthy();
  });

  it("offers Retry when Python failed to start, and says it", async () => {
    const onRetry = vi.fn();
    render(<PythonStatus runtime={{ name: "failed" }} progress={undefined} onRetry={onRetry} />);
    expect(screen.getByRole("status").textContent).toBe(words.failed);
    await userEvent.click(screen.getByRole("button", { name: words.retry }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("says it is restarting, and shows nothing once Python is ready", () => {
    const { rerender, container } = render(
      <PythonStatus
        runtime={{ name: "restarting", pending: null, reason: "stopped" }}
        progress={undefined}
        onRetry={() => undefined}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe(words.restarting);
    rerender(
      <PythonStatus runtime={{ name: "ready" }} progress={undefined} onRetry={() => undefined} />,
    );
    expect(screen.getByRole("status").textContent).toBe("");
    expect(container.textContent).toBe("");
  });
});

describe("[FR-WSP-22] hints", () => {
  it("shows no hint control for a lesson without hints", () => {
    const { container } = render(<CountedHints hints={[]} />);
    expect(container.textContent).toBe("");
  });

  it("shows one hint at a time, on request, and moves focus to it", async () => {
    render(<CountedHints hints={["First hint", "Second hint"]} />);
    expect(screen.queryByText("First hint")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: words.showHint }));
    expect(screen.getByText("First hint")).toBeTruthy();
    expect(screen.queryByText("Second hint")).toBeNull();
    expect(document.activeElement?.tagName).toBe("H3");
  });

  it("names the section for assistive technology only, with a quiet control that shows every hint in turn", async () => {
    render(<CountedHints hints={["First hint", "Second hint"]} />);
    expect(screen.getByRole("heading", { level: 2, name: words.hints }).className).toBe("sr-only");
    // A ghost button with its chevron (docs/spec/13-lesson-declutter-plan.md section 1.4).
    const control = screen.getByRole("button", { name: words.showHint });
    expect(control.className).toContain("border-transparent");
    expect(control.className).not.toContain("bg-accent");
    expect(control.className).not.toContain("border-border-control");
    expect(control.querySelector("[aria-hidden='true'] svg")).not.toBeNull();
    await userEvent.click(control);
    await userEvent.click(screen.getByRole("button", { name: words.showNextHint }));
    expect(screen.getByText("Second hint")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("[FR-WSP-11] previous and next", () => {
  const nextName = (title: string) =>
    t.markup("workspace.neighbour", {
      direction: words.next,
      name: title,
      title: (chunks) => chunks,
    });

  it("links across chapters, and leaves out the direction that ends the course", () => {
    render(
      <LessonNav
        course="python-basics"
        neighbours={{ previous: null, next: { slug: "add", title: "Add two numbers" } }}
      />,
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: new RegExp(`^${words.previous}`) })).toBeNull();
    expect(
      screen.getByRole("link", { name: nextName("Add two numbers") }).getAttribute("href"),
    ).toBe("/learn/python-basics/add");
  });

  it("has no next link at the course's last lesson, and no navigation in a course of one", () => {
    render(
      <LessonNav
        course="python-basics"
        neighbours={{ previous: { slug: "hello", title: "Hello" }, next: null }}
      />,
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: new RegExp(`^${words.next}`) })).toBeNull();
    cleanup();
    const { container } = render(
      <LessonNav course="python-basics" neighbours={{ previous: null, next: null }} />,
    );
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(container.textContent).toBe("");
  });

  it("keeps both links muted, never amber", () => {
    render(
      <LessonNav
        course="python-basics"
        neighbours={{
          previous: { slug: "hello", title: "Hello" },
          next: { slug: "add", title: "Add two numbers" },
        }}
      />,
    );
    for (const link of screen.getAllByRole("link")) {
      expect(link.className).toContain("text-text-muted");
      expect(link.className).not.toContain("accent");
    }
  });

  it("[NFR-I18N-04] marks an English neighbour's title on an Arabic page, and only the title", () => {
    renderBare(
      <MessagesProvider locale="ar">
        <LessonNav
          course="python-basics"
          neighbours={{
            previous: { slug: "hello", title: "مرحبًا", lang: "ar" },
            next: { slug: "add", title: "Add two numbers", lang: "en" },
          }}
        />
      </MessagesProvider>,
    );
    const title = screen.getByText("Add two numbers");
    expect(title.getAttribute("lang")).toBe("en");
    expect(title.getAttribute("dir")).toBe("ltr");
    expect(title.closest("a")?.hasAttribute("lang")).toBe(false);
    expect(screen.getByText("مرحبًا").hasAttribute("lang")).toBe(false);
  });

  it("[NFR-I18N-03] keeps the Arabic prefix on the lesson links", () => {
    renderBare(
      <MessagesProvider locale="ar">
        <LessonNav
          course="python-basics"
          neighbours={{
            previous: { slug: "hello", title: "Hello" },
            next: { slug: "add", title: "Add two numbers" },
          }}
        />
      </MessagesProvider>,
    );
    const next = screen.getByRole("link", {
      name: translator("ar").markup("workspace.neighbour", {
        direction: catalogs.ar.workspace.next,
        name: "Add two numbers",
        title: (chunks) => chunks,
      }),
    });
    expect(next.getAttribute("href")?.startsWith("/ar/learn/")).toBe(true);
    expect(next.getAttribute("href")).toBe("/ar/learn/python-basics/add");
    const previous = screen.getByRole("link", {
      name: translator("ar").markup("workspace.neighbour", {
        direction: catalogs.ar.workspace.previous,
        name: "Hello",
        title: (chunks) => chunks,
      }),
    });
    expect(previous.getAttribute("href")).toBe("/ar/learn/python-basics/hello");
  });
});
