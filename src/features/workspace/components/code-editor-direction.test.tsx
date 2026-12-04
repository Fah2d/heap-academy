// @vitest-environment jsdom
import { cleanup, render as renderBare } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MessagesProvider } from "@/messages/testing";
import { CodeEditor } from "./code-editor";

// Python reads left to right on an Arabic page too (docs/spec/10-redesign-plan.md
// section 4.3): the line numbers stay on the left and a line's punctuation
// stays at its end.

const render = (ui: ReactElement) => renderBare(ui, { wrapper: MessagesProvider });

afterEach(cleanup);

describe("[NFR-I18N-03] the code editor on an Arabic page", () => {
  it("lays the program out left to right", () => {
    const { container } = render(
      <div dir="rtl">
        <CodeEditor labelledBy="label" value={'name = "Sara"'} onChange={vi.fn()} nonce="" />
      </div>,
    );
    const editor = container.querySelector(".cm-editor");
    expect(editor?.closest("[dir]")?.getAttribute("dir")).toBe("ltr");
  });
});
