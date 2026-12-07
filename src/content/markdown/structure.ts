// The two shapes a lesson's blocks can take on top of the Markdown itself
// (docs/spec/13-lesson-declutter-plan.md sections 1.1 and 1.3): an example
// with its output, and the task section. Pure functions over the block
// list, with no `server-only`, so the one lesson-content component can use
// them on the server and in the dashboard's preview alike.

type InlineLike =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "emphasis" | "strong" | "link"; children: readonly InlineLike[] };

type CodeBlockLike = { kind: "code_block"; language: string | undefined };

/** A fence that names `text`, or names nothing, holds a program's output. */
const isOutputFence = (block: CodeBlockLike) =>
  block.language === undefined || block.language.toLowerCase() === "text";

/** One block, or a code block followed by the output it prints. */
export type Paired<B> =
  { kind: "single"; block: B } | { kind: "example"; code: CodeOf<B>; output: CodeOf<B> };

type CodeOf<B> = Extract<B, { kind: "code_block" }>;

/**
 * Pairs each fenced block in a language with the `text` or unlabelled block
 * right after it, which is its output. A `text` block after anything else,
 * including another output, stays alone. Lists and quotes are paired by
 * calling this on their own blocks.
 */
export function pairOutputs<B extends { kind: string }>(blocks: readonly B[]): Paired<B>[] {
  const result: Paired<B>[] = [];
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block === undefined) continue;
    const next = blocks[index + 1];
    if (
      isCodeBlock(block) &&
      !isOutputFence(block) &&
      next !== undefined &&
      isCodeBlock(next) &&
      isOutputFence(next)
    ) {
      result.push({ kind: "example", code: block, output: next });
      index += 1;
    } else {
      result.push({ kind: "single", block });
    }
  }
  return result;
}

function isCodeBlock<B extends { kind: string }>(block: B): block is CodeOf<B> & CodeBlockLike {
  return block.kind === "code_block";
}

/**
 * The words of the task heading, in each language a lesson is written in.
 * A lesson's language may differ from the page's, so both always match.
 */
export const TASK_HEADINGS = ["your task", "مهمتك"] as const;

function plainText(nodes: readonly InlineLike[]): string {
  return nodes
    .map((node) =>
      node.kind === "text" || node.kind === "code" ? node.text : plainText(node.children),
    )
    .join("");
}

/** The blocks of the Markdown tree, as far as these functions read them. */
export type BlockLike =
  | { kind: "heading"; level: 2 | 3; children: readonly InlineLike[] }
  | { kind: "paragraph"; children: readonly InlineLike[] }
  | { kind: "code_block" | "list" | "quote" | "table" };

const isSectionHeading = (block: BlockLike) => block.kind === "heading" && block.level === 2;

/**
 * Where the task section is among the lesson's top-level blocks: from the
 * first level-two heading that reads exactly "Your task" or "مهمتك", in any
 * letter case, to the next level-two heading or the end. `end` is
 * exclusive. A lesson without that heading has no task section.
 */
export function findTaskSection(
  blocks: readonly BlockLike[],
): { start: number; end: number } | undefined {
  const start = blocks.findIndex(
    (block) =>
      block.kind === "heading" &&
      block.level === 2 &&
      (TASK_HEADINGS as readonly string[]).includes(plainText(block.children).trim().toLowerCase()),
  );
  if (start === -1) return undefined;
  const after = blocks.slice(start + 1).findIndex(isSectionHeading);
  return { start, end: after === -1 ? blocks.length : start + 1 + after };
}

/**
 * The exact line a task asks for: a paragraph whose only content is one run
 * of inline code. Its text, or undefined for any other block.
 */
export function targetLine(block: BlockLike): string | undefined {
  if (block.kind !== "paragraph" || block.children.length !== 1) return undefined;
  const only = block.children[0];
  return only?.kind === "code" ? only.text : undefined;
}
