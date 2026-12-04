// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { CodeBlock } from "@/ui";

afterEach(cleanup);

describe("CodeBlock", () => {
  it("[NFR-I18N-03] reads left to right in a right-to-left page", () => {
    render(
      <div dir="rtl">
        <CodeBlock code={'print("hi")'} label="Python code" />
      </div>,
    );
    const group = screen.getByRole("group", { name: "Python code" });
    const pre = group.querySelector("pre");
    expect(pre?.getAttribute("dir")).toBe("ltr");
    expect(pre?.textContent).toBe('print("hi")');
    expect(pre?.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["code-surface", "scroll-visible", "overflow-x-auto"]),
    );
  });

  it("[NFR-A11Y-03] takes focus, so a keyboard can scroll a long line", async () => {
    render(<CodeBlock code="x = 1" label="Python code" />);
    await userEvent.tab();
    expect(document.activeElement?.tagName).toBe("PRE");
  });

  it("[ADR-0014] draws server tokens with the syntax classes, one line each", () => {
    const { container } = render(
      <CodeBlock
        code={'def greet():\n    return "hi"'}
        label="Python code"
        tokens={[
          [
            { text: "def", kind: "keyword" },
            { text: " " },
            { text: "greet", kind: "function" },
            { text: "():" },
          ],
          [
            { text: "    " },
            { text: "return", kind: "keyword" },
            { text: " " },
            { text: '"hi"', kind: "string" },
          ],
        ]}
      />,
    );
    expect(container.querySelector("pre")?.textContent).toBe('def greet():\n    return "hi"');
    expect(
      [...container.querySelectorAll(".syntax-keyword")].map((node) => node.textContent),
    ).toEqual(["def", "return"]);
    expect(container.querySelector(".syntax-string")?.textContent).toBe('"hi"');
    expect(container.querySelector(".syntax-function")?.textContent).toBe("greet");
  });

  it("[ADR-0014] shows markup in the code as text, never as HTML", () => {
    const { container } = render(
      <CodeBlock
        code="<img src=x onerror=alert(1)>"
        label="Code"
        tokens={[[{ text: "<b>bold</b>", kind: "string" }]]}
      />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("pre")?.textContent).toBe("<b>bold</b>");
  });

  it("[ADR-0014] shows its action under the code", () => {
    render(
      <CodeBlock code="x = 1" label="Python code" action={<button type="button">Copy</button>} />,
    );
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
  });
});
