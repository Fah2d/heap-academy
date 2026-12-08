import { type Inline, parseMarkdown } from "./parse";

// A lesson page's description (docs/spec/14-launch-gaps-plan.md section 1.5;
// FR-SEO-01), from the same parser the renderer uses, so the description
// reads what the learner reads. Pure, with no `server-only`.

/** The longest description a search result shows in full. */
export const DESCRIPTION_LIMIT = 155;

const ELLIPSIS = "…";

/** Inline nodes as the words a reader sees: inline code keeps its text. */
function plainText(inlines: readonly Inline[]): string {
  return inlines
    .map((node) => {
      switch (node.kind) {
        case "text":
        case "code":
          return node.text;
        case "emphasis":
        case "strong":
        case "link":
          return plainText(node.children);
        default: {
          const unreachable: never = node;
          return unreachable;
        }
      }
    })
    .join("");
}

/**
 * The text cut at the last word boundary that leaves room for the ellipsis,
 * without the punctuation that would sit before it. A single word longer
 * than the limit is cut where the limit falls.
 */
function cut(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const room = limit - ELLIPSIS.length;
  const boundary = text.lastIndexOf(" ", room);
  const head = boundary > 0 ? text.slice(0, boundary) : text.slice(0, room);
  return `${head.replace(/[\s.,;:!?،؛-]+$/u, "")}${ELLIPSIS}`;
}

/**
 * The first paragraph of the instructions as plain text, at most
 * DESCRIPTION_LIMIT characters; `undefined` when the first block after any
 * headings is not a paragraph, or there is none.
 */
export function instructionsDescription(markdown: string): string | undefined {
  const first = parseMarkdown(markdown).find((block) => block.kind !== "heading");
  if (first?.kind !== "paragraph") return undefined;
  const text = plainText(first.children).replace(/\s+/g, " ").trim();
  return text === "" ? undefined : cut(text, DESCRIPTION_LIMIT);
}
