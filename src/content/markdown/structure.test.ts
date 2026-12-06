import { describe, expect, it } from "vitest";
import { type Block, parseMarkdown } from "./parse";
import { findTaskSection, pairOutputs, type Paired, targetLine, TASK_HEADINGS } from "./structure";

// docs/spec/13-lesson-declutter-plan.md sections 1.1 and 1.3.

const fence = (language: string, text: string) => "```" + language + "\n" + text + "\n```";

const shape = (paired: Paired<Block>[]) =>
  paired.map((item) =>
    item.kind === "example" ? `example(${String(item.code.language)})` : item.block.kind,
  );

describe("[FR-WSP-02] pairOutputs: an example with its output", () => {
  it("pairs a code block with the text block right after it", () => {
    const blocks = parseMarkdown(
      [fence("python", 'print("Hi")'), fence("text", "Hi")].join("\n\n"),
    );
    const paired = pairOutputs(blocks);
    expect(shape(paired)).toEqual(["example(python)"]);
    const [example] = paired;
    expect(example?.kind === "example" && example.output).toMatchObject({ text: "Hi" });
  });

  it("pairs a code block with an unlabelled block right after it, and any case of text", () => {
    const blocks = parseMarkdown(
      [
        fence("py", "print(1)"),
        fence("", "1"),
        fence("python", "print(2)"),
        fence("TEXT", "2"),
      ].join("\n\n"),
    );
    expect(shape(pairOutputs(blocks))).toEqual(["example(py)", "example(python)"]);
  });

  it("does not pair a text block that comes first, or one after a paragraph or a heading", () => {
    const blocks = parseMarkdown(
      [
        fence("text", "alone"),
        "Some words.",
        fence("text", "after words"),
        "## Next",
        fence("text", "x"),
      ].join("\n\n"),
    );
    expect(shape(pairOutputs(blocks))).toEqual([
      "code_block",
      "paragraph",
      "code_block",
      "heading",
      "code_block",
    ]);
  });

  it("pairs only the first of two text blocks after a code block", () => {
    const blocks = parseMarkdown(
      [fence("python", "print(1)"), fence("text", "1"), fence("text", "2")].join("\n\n"),
    );
    expect(shape(pairOutputs(blocks))).toEqual(["example(python)", "code_block"]);
  });

  it("does not pair two code blocks in languages, or a text block after an unlabelled one", () => {
    const languages = parseMarkdown(
      [fence("python", "a = 1"), fence("python", "print(a)")].join("\n\n"),
    );
    expect(shape(pairOutputs(languages))).toEqual(["code_block", "code_block"]);
    const unlabelled = parseMarkdown([fence("", "x"), fence("text", "y")].join("\n\n"));
    expect(shape(pairOutputs(unlabelled))).toEqual(["code_block", "code_block"]);
  });

  it("pairs the same way inside a list item and a quote", () => {
    const [list, quote] = parseMarkdown(
      [
        "- Try this:\n\n  " +
          fence("python", "print(1)").replaceAll("\n", "\n  ") +
          "\n\n  " +
          fence("text", "1").replaceAll("\n", "\n  "),
        "> " +
          fence("python", "print(2)").replaceAll("\n", "\n> ") +
          "\n>\n> " +
          fence("text", "2").replaceAll("\n", "\n> "),
      ].join("\n\n"),
    );
    expect(list?.kind === "list" && shape(pairOutputs(list.items[0] ?? []))).toEqual([
      "paragraph",
      "example(python)",
    ]);
    expect(quote?.kind === "quote" && shape(pairOutputs(quote.children))).toEqual([
      "example(python)",
    ]);
  });
});

describe("findTaskSection: the lesson's task", () => {
  const headings = (markdown: string) => findTaskSection(parseMarkdown(markdown));

  it("finds the English and the Arabic heading, in any letter case", () => {
    expect(TASK_HEADINGS).toEqual(["your task", "مهمتك"]);
    expect(headings("Intro.\n\n## Your task\n\nDo it.")).toEqual({ start: 1, end: 3 });
    expect(headings("## مهمتك\n\nافعلها.")).toEqual({ start: 0, end: 2 });
    expect(headings("## YOUR TASK\n\nDo it.")).toEqual({ start: 0, end: 2 });
    expect(headings("##   your Task  \n\nDo it.")).toEqual({ start: 0, end: 2 });
  });

  it("does not match a heading that only contains the words, or a level-three heading", () => {
    expect(headings("## Your task today\n\nDo it.")).toBeUndefined();
    expect(headings("### Your task\n\nDo it.")).toBeUndefined();
  });

  it("ends at the next level-two heading and runs past a level-three one", () => {
    expect(headings("## Your task\n\nDo it.\n\n### Detail\n\nMore.\n\n## After\n\nRest.")).toEqual({
      start: 0,
      end: 4,
    });
  });

  it("returns nothing for a lesson with no task heading", () => {
    expect(headings("## Print\n\nWords.\n\n```python\nprint(1)\n```")).toBeUndefined();
  });
});

describe("targetLine: the exact line a task asks for", () => {
  const first = (markdown: string) => {
    const [block] = parseMarkdown(markdown);
    return block === undefined ? undefined : targetLine(block);
  };

  it("is a paragraph of one inline code run", () => {
    expect(first("`Hello, Heap!`")).toBe("Hello, Heap!");
  });

  it("is not a paragraph with words around the code, two runs, or a code block", () => {
    expect(first("Print `Hello, Heap!` now.")).toBeUndefined();
    expect(first("`a` `b`")).toBeUndefined();
    expect(first(fence("text", "Hello"))).toBeUndefined();
  });
});
