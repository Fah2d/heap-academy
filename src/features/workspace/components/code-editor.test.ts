// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { indentUnit } from "@codemirror/language";
import { describe, expect, it, vi } from "vitest";
import { builtinCalls, EDITOR_THEME, editorExtensions } from "./code-editor-extensions";

// The editor's state without a browser. Its styles under the page policy are
// checked in a browser (e2e/lesson-editor-journey.spec.ts); its keyboard
// behavior in the learner workspace is WP-5.2's (NFR-A11Y-03).

const state = (doc: string, onChange = vi.fn()) =>
  EditorState.create({
    doc,
    extensions: editorExtensions({
      nonce: "bm9uY2U=",
      labelledBy: "label",
      describedBy: "hint",
      onChange,
    }),
  });

describe("the code editor's extensions", () => {
  it("[NFR-SEC-02] gives the editor's style sheets this request's nonce", () => {
    expect(state("").facet(EditorView.cspNonce)).toBe("bm9uY2U=");
  });

  it("[NFR-A11Y-01] turns off CodeMirror's light theme, whose caret, selection and gutter fail contrast on the editor surface", () => {
    expect(state("").facet(EditorView.darkTheme)).toBe(true);
  });

  it("[NFR-A11Y-01] takes the focus ring, caret, selection, gutter and font from the design tokens", () => {
    expect(EDITOR_THEME["&.cm-focused"]).toMatchObject({
      outline: expect.stringContaining("var(--focus)"),
    });
    expect(EDITOR_THEME[".cm-cursor, .cm-dropCursor"]).toMatchObject({
      borderInlineStartColor: "var(--editor-caret)",
    });
    expect(
      EDITOR_THEME[
        "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection"
      ],
    ).toMatchObject({ backgroundColor: "var(--editor-selection)" });
    expect(EDITOR_THEME[".cm-gutters"]).toMatchObject({
      backgroundColor: "var(--bg-deep)",
      // A token, so the lesson workspace's editor can drop the line from
      // 768 px (docs/spec/13-lesson-declutter-plan.md section 2.1).
      borderInlineEnd: "var(--hairline) solid var(--editor-gutter-border)",
    });
    expect(EDITOR_THEME[".cm-activeLineGutter"]).toMatchObject({ backgroundColor: "transparent" });
    expect(EDITOR_THEME[".cm-scroller"]).toMatchObject({ fontFamily: "var(--font-mono)" });
    for (const rule of Object.values(EDITOR_THEME)) {
      for (const value of Object.values(rule)) expect(String(value)).not.toMatch(/#|rgb|hsl/);
    }
  });

  it("indents Python by four spaces", () => {
    expect(state("").facet(indentUnit)).toBe("    ");
  });

  it("names the editor by its label and describes how to leave it [NFR-A11Y-03]", () => {
    const attributes = state("").facet(EditorView.contentAttributes);
    expect(attributes).toContainEqual({
      tabindex: "0",
      "aria-labelledby": "label",
      "aria-describedby": "hint",
      "aria-multiline": "true",
    });
  });

  it("[NFR-A11Y-02] marks the text area invalid when the field is refused", () => {
    const refused = EditorState.create({
      extensions: editorExtensions({
        nonce: "bm9uY2U=",
        labelledBy: "label",
        describedBy: "hint error",
        invalid: true,
        onChange: vi.fn(),
      }),
    });
    expect(refused.facet(EditorView.contentAttributes)).toContainEqual(
      expect.objectContaining({ "aria-invalid": "true", "aria-describedby": "hint error" }),
    );
    expect(state("").facet(EditorView.contentAttributes)).not.toContainEqual(
      expect.objectContaining({ "aria-invalid": "true" }),
    );
  });

  it("reports each change of the text", () => {
    const onChange = vi.fn();
    const view = new EditorView({ state: state("a", onChange) });
    view.dispatch({ changes: { from: 1, insert: "b" } });
    expect(onChange).toHaveBeenCalledWith("ab");
    view.destroy();
  });

  it("marks calls of built-ins only, as a lesson's code blocks do", () => {
    const doc = "print(len(x))\ndef show(print):\n    return print\nsum = 1\nmy(1)\nobj.print(2)";
    const text = builtinCalls(state(doc)).map(({ from, to }) => doc.slice(from, to));
    expect(text).toEqual(["print", "len"]);
  });
});
