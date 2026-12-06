// @vitest-environment jsdom
import { cleanup, render as renderBare, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderMarkdown } from "@/content/markdown";
import { MALICIOUS } from "@/content/markdown/malicious-fixtures";
import { catalogs, MessagesProvider, translator } from "@/messages/testing";
import { LessonContent } from "./lesson-content";

vi.mock("server-only", () => ({}));

const words = catalogs.en.lesson.content;
const t = translator();

/** Renders under the English catalog, as the app does. */
const render = (ui: ReactElement) => renderBare(ui, { wrapper: MessagesProvider });

afterEach(cleanup);

const show = (markdown: string) =>
  render(<LessonContent document={renderMarkdown(markdown)} />).container;

describe("LessonContent [NFR-SEC-07]", () => {
  it("renders each allowed construct as its element", () => {
    const container = show(
      [
        "## Ask",
        "### Then answer",
        "Some *emphasis*, **strong** and `code`.",
        "- one\n- two",
        "3. three\n4. four",
        "> quoted",
        "| a | b | c |\n|:--|:-:|--:|\n| 1 | 2 | 3 |",
        "[docs](https://docs.python.org/3/)",
      ].join("\n\n"),
    );
    expect(screen.getByRole("heading", { level: 2, name: "Ask" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Then answer" })).toBeTruthy();
    expect(container.querySelector("em")?.textContent).toBe("emphasis");
    expect(container.querySelector("strong")?.textContent).toBe("strong");
    expect(container.querySelector("p code")?.textContent).toBe("code");
    expect(container.querySelectorAll("ul > li")).toHaveLength(2);
    expect(container.querySelector("ol")?.getAttribute("start")).toBe("3");
    expect(container.querySelector("blockquote")?.textContent).toBe("quoted");
    const cells = [...container.querySelectorAll("td")].map((cell) => cell.className);
    expect(cells[0]).toContain("text-start");
    expect(cells[1]).toContain("text-center");
    expect(cells[2]).toContain("text-end");
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);
  });

  it("[T-06] opens every link in a new tab with no opener and no referrer, and says so", () => {
    show("[docs](https://docs.python.org/3/)");
    const link = screen.getByRole("link");
    expect(link.textContent).toBe(`docs ${words.opensInNewTab}`);
    expect(link.getAttribute("href")).toBe("https://docs.python.org/3/");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("highlights a Python block by class and keeps the code exact", () => {
    const code = 'name = input("Name? ")\nprint(f"Hello, {name}")  # greet';
    const container = show("```python\n" + code + "\n```");
    const block = screen.getByRole("group", {
      name: t("lesson.content.codeBlockIn", { language: "Python" }),
    });
    expect(block.querySelector("pre code")?.textContent).toBe(code);
    expect(container.querySelector(".syntax-builtin")?.textContent).toBe("input");
    expect(container.querySelector(".syntax-string")?.textContent).toBe('"Name? "');
    expect(container.querySelector(".syntax-comment")?.textContent).toBe("# greet");
  });

  it("names a Python block by the language's name, however its fence spells it", () => {
    show("```py\nx = 1\n```");
    expect(
      screen.getByRole("group", { name: t("lesson.content.codeBlockIn", { language: "Python" }) }),
    ).toBeTruthy();
  });

  it("[NFR-A11Y-03] names the scrolling box of a table it lets the keyboard reach", () => {
    show("| a | b |\n|---|---|\n| 1 | 2 |");
    const region = screen.getByRole("region", { name: words.table });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.querySelector("table")).toBeTruthy();
  });

  it("starts its headings at a lower level inside another page's section, looking the same", () => {
    render(
      <LessonContent
        document={renderMarkdown("## Ask\n\n### Then answer\n\n## Again")}
        topHeadingLevel={4}
      />,
    );
    const first = screen.getByRole("heading", { level: 4, name: "Ask" });
    const next = screen.getByRole("heading", { level: 5, name: "Then answer" });
    const later = screen.getByRole("heading", { level: 4, name: "Again" });
    // docs/spec/13-lesson-declutter-plan.md section 1.6: the first heading at 22 px.
    expect(first.className).toContain("text-lesson-title");
    expect(next.className).toContain("text-base");
    expect(later.className).toContain("text-lg");
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });

  it("names a block with no language as code, unhighlighted", () => {
    const container = show("```\n<b>not bold</b>\n```");
    expect(screen.getByRole("group", { name: words.codeBlock })).toBeTruthy();
    expect(container.querySelector("pre code")?.textContent).toBe("<b>not bold</b>");
    expect(container.querySelector("pre b")).toBeNull();
    expect(container.querySelector("[class^='syntax-']")).toBeNull();
  });

  /** No element outside the allowlist, no handler, no style, and only https links. */
  const expectInert = (container: HTMLElement) => {
    const allowed = new Set([
      "DIV",
      "P",
      "H2",
      "H3",
      "EM",
      "STRONG",
      "CODE",
      "PRE",
      "SPAN",
      "A",
      "UL",
      "OL",
      "LI",
      "BLOCKQUOTE",
      "TABLE",
      "THEAD",
      "TBODY",
      "TR",
      "TH",
      "TD",
      "SECTION",
      "svg",
      "path",
    ]);
    for (const element of container.querySelectorAll("*")) {
      expect(allowed, element.tagName).toContain(element.tagName);
      for (const attribute of element.attributes) {
        expect(attribute.name.startsWith("on"), attribute.name).toBe(false);
        expect(attribute.name).not.toBe("style");
      }
    }
    for (const link of container.querySelectorAll("a")) {
      expect(link.getAttribute("href")).toMatch(/^https:\/\//);
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
  };

  it.each(MALICIOUS)("[T-06] renders %s inert", (_name, markdown) => {
    expectInert(show(markdown));
  });

  // The paths docs/spec/13-lesson-declutter-plan.md section 1 adds: the task
  // section, a program's output, and the task's target line (security review, MAJOR 1).
  it.each(MALICIOUS)("[T-06] renders %s inert inside the task section", (_name, markdown) => {
    const container = show("## Your task\n\n" + markdown);
    expect(container.querySelector("section")).not.toBeNull();
    expectInert(container);
  });

  it.each(MALICIOUS)("[T-06] renders %s inert as a program's output", (_name, markdown) => {
    const container = show("```python\nprint(1)\n```\n\n```text\n" + markdown + "\n```");
    expect(
      screen.getByRole("group", {
        name: t("lesson.content.codeBlockWithOutput", { language: "Python" }),
      }),
    ).toBeTruthy();
    expectInert(container);
  });

  it.each(MALICIOUS)("[T-06] renders %s inert as the task's target line", (_name, markdown) => {
    const line = markdown.replaceAll("`", "").replaceAll("\n", " ");
    const container = show("## Your task\n\n`" + line + "`");
    expect(container.querySelector("section p[dir='ltr'] code")?.textContent).toBe(line);
    expectInert(container);
  });
});

const fence = (language: string, text: string) => "```" + language + "\n" + text + "\n```";

describe("[FR-WSP-02] code samples", () => {
  it("have no copy control, and stay reachable and selectable by the keyboard", () => {
    show(fence("python", 'print("Hi")'));
    expect(screen.queryByRole("button")).toBeNull();
    const block = screen.getByRole("group", {
      name: t("lesson.content.codeBlockIn", { language: "Python" }),
    });
    expect(block.querySelector("pre")?.getAttribute("tabindex")).toBe("0");
  });

  it("show a program and the output right after it as one panel, named for both", () => {
    const container = show(
      ["Run this:", fence("python", 'print("Hi")'), fence("text", "Hi")].join("\n\n"),
    );
    const example = screen.getByRole("group", {
      name: t("lesson.content.codeBlockWithOutput", { language: "Python" }),
    });
    const [code, output] = example.querySelectorAll("pre");
    expect(code?.textContent).toBe('print("Hi")');
    expect(output?.textContent).toBe("Hi");
    expect(output?.getAttribute("tabindex")).toBe("0");
    expect(output?.getAttribute("dir")).toBe("ltr");
    expect(within(example).getByText(words.output)).toBeTruthy();
    // One panel: the pair is not also two groups of its own.
    expect(container.querySelectorAll("[role='group']")).toHaveLength(1);
  });

  it("show a text block that follows words alone, as a code block", () => {
    show(["Python prints:", fence("text", "Hi")].join("\n\n"));
    expect(
      screen.getByRole("group", { name: t("lesson.content.codeBlockIn", { language: "text" }) }),
    ).toBeTruthy();
    expect(screen.queryByText(words.output)).toBeNull();
  });

  it("pair the same way inside a list item", () => {
    show(
      "- Try it:\n\n  " +
        fence("python", "print(1)").replaceAll("\n", "\n  ") +
        "\n\n  " +
        fence("text", "1").replaceAll("\n", "\n  "),
    );
    expect(
      screen.getByRole("group", {
        name: t("lesson.content.codeBlockWithOutput", { language: "Python" }),
      }),
    ).toBeTruthy();
  });
});

describe("the task panel", () => {
  const lesson = [
    "## Print a message",
    "Python shows text with `print`.",
    "## Your task",
    "Print this line exactly:",
    "`Hello, Heap!`",
    fence("python", "print()"),
  ].join("\n\n");

  it("puts the task in one section named by its heading, which stays a level-two heading", () => {
    show(lesson);
    const task = screen.getByRole("region", { name: "Your task" });
    expect(within(task).getByRole("heading", { level: 2, name: "Your task" })).toBeTruthy();
    expect(within(task).getByText("Print this line exactly:")).toBeTruthy();
    expect(within(screen.getByRole("region")).queryByText("Python shows text with")).toBeNull();
  });

  it("sets the one line to produce apart, left to right, reachable when it scrolls", () => {
    show(lesson);
    const task = screen.getByRole("region", { name: "Your task" });
    const target = within(task).getByText("Hello, Heap!").closest("p");
    expect(target?.getAttribute("dir")).toBe("ltr");
    expect(target?.getAttribute("tabindex")).toBe("0");
    expect(target?.className).toContain("text-lg");
    expect(target?.className).toContain("font-mono");
  });

  it("insets a code block inside the task at 14 px", () => {
    show(lesson);
    const task = screen.getByRole("region", { name: "Your task" });
    const block = within(task).getByRole("group", {
      name: t("lesson.content.codeBlockIn", { language: "Python" }),
    });
    expect(block.querySelector("pre")?.className).toContain("text-sm");
  });

  it("matches the Arabic heading on any page, and ends at the next section", () => {
    show(["## مهمتك", "اطبع:", "`مرحبا`", "## بعد ذلك", "`not a target`"].join("\n\n"));
    const task = screen.getByRole("region", { name: "مهمتك" });
    expect(within(task).getByText("مرحبا").closest("p")?.getAttribute("dir")).toBe("ltr");
    const after = screen.getByText("not a target");
    expect(task.contains(after)).toBe(false);
    expect(after.closest("p")?.hasAttribute("dir")).toBe(false);
  });

  it("leaves the title's look to the lesson's first heading, not to a section after the task", () => {
    // docs/spec/13-lesson-declutter-plan.md section 1.6 (design and code review, MAJOR).
    show(["## Learn", "Words.", "## Your task", "`Hi`", "## More", "Later words."].join("\n\n"));
    expect(screen.getByRole("heading", { name: "Learn" }).className).toContain("text-lesson-title");
    const more = screen.getByRole("heading", { name: "More" });
    expect(more.className).toContain("text-lg");
    expect(more.className).not.toContain("text-lesson-title");
  });

  it("gives no heading the title's look when the task's heading comes first", () => {
    show(["## Your task", "`Hi`", "## More"].join("\n\n"));
    expect(screen.getByRole("heading", { name: "More" }).className).not.toContain(
      "text-lesson-title",
    );
  });

  it("sets the lesson's groups 28 px apart, a table after an example among them", () => {
    show(
      [
        "Intro.",
        "More intro.",
        fence("python", "print(1)"),
        fence("text", "1"),
        "| a |\n|---|\n| 1 |",
      ].join("\n\n"),
    );
    const [, second] = screen.getAllByText(/intro/i);
    expect(second?.className).toBe("mbs-4");
    expect(
      screen.getByRole("group", {
        name: t("lesson.content.codeBlockWithOutput", { language: "Python" }),
      }).className,
    ).toContain("mbs-lesson-group");
    expect(screen.getByRole("region", { name: words.table }).className).toContain(
      "mbs-lesson-group",
    );
  });

  it("is absent from a lesson with no task heading, which renders as before", () => {
    show(["## Your task today", "`Hello`"].join("\n\n"));
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.getByText("Hello").closest("p")?.hasAttribute("tabindex")).toBe(false);
  });
});

describe("[NFR-I18N-04] an English lesson on an Arabic page", () => {
  it("keeps the interface's own words in the page's language", () => {
    const arabic = catalogs.ar.lesson.content;
    const { container } = renderBare(
      <div lang="en" dir="ltr">
        <LessonContent
          document={renderMarkdown(
            [
              "Read [the docs](https://docs.python.org/3/).",
              "```python\nprint('hi')\n```",
              "```text\nhi\n```",
              "| a | b |\n|---|---|\n| 1 | 2 |",
            ].join("\n\n"),
          )}
        />
      </div>,
      {
        wrapper: ({ children }) => <MessagesProvider locale="ar">{children}</MessagesProvider>,
      },
    );
    const group = screen.getByRole("group", {
      name: translator("ar")("lesson.content.codeBlockWithOutput", { language: "Python" }),
    });
    const groupName = container.querySelector(
      `#${CSS.escape(group.getAttribute("aria-labelledby") ?? "")}`,
    );
    expect(groupName?.getAttribute("lang")).toBe("ar");
    const region = screen.getByRole("region", { name: arabic.table });
    const regionName = container.querySelector(
      `#${CSS.escape(region.getAttribute("aria-labelledby") ?? "")}`,
    );
    expect(regionName?.getAttribute("lang")).toBe("ar");
    const output = screen.getByText(arabic.output);
    expect(output.getAttribute("lang")).toBe("ar");
    expect(output.getAttribute("dir")).toBe("rtl");
    const newTab = screen.getByText(arabic.opensInNewTab);
    expect(newTab.getAttribute("lang")).toBe("ar");
    expect(newTab.getAttribute("dir")).toBe("rtl");
    // The lesson's own text stays in the block's language.
    expect(screen.getByText("Read", { exact: false }).closest("[lang]")?.getAttribute("lang")).toBe(
      "en",
    );
  });
});
