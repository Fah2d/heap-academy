import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { CellAlign, DocumentBlock, Inline, LessonDocument, Run } from "@/content/markdown";
import { findTaskSection, pairOutputs, targetLine } from "@/content/markdown/structure";
import { DEFAULT_LOCALE, documentAttributes, isLocale } from "@/messages/locale";
import { ExternalLink } from "@/ui";
import { cx } from "@/ui/class-names";
import { INLINE_CODE_CLASS } from "./inline-code";

// A lesson's instructions as elements (docs/spec/04-content-system.md section
// 5, NFR-SEC-07). The one component for the workspace and for the dashboard's
// live preview, so the preview cannot differ from what learners see. It takes
// the renderer's tree of plain values; every string becomes a text node, so
// React escapes it, and nothing here sets HTML.

const SYNTAX_CLASS: Record<NonNullable<Run["kind"]>, string> = {
  keyword: "syntax-keyword",
  string: "syntax-string",
  number: "syntax-number",
  function: "syntax-function",
  builtin: "syntax-builtin",
  comment: "syntax-comment",
};

const ALIGN_CLASS: Record<CellAlign, string> = {
  start: "text-start",
  center: "text-center",
  end: "text-end",
};

const cellClass = (base: string, align: CellAlign | undefined) =>
  `${base} ${ALIGN_CLASS[align ?? "start"]}`;

/**
 * The language of the interface's own words inside a lesson: the page's.
 * A lesson shown in English on an Arabic page sits in an English block
 * (WP-10.3), and the names of code blocks and tables and the output's label
 * inside it are still Arabic, so each carries the page's language.
 */
function useInterfaceLanguage() {
  const locale = useLocale();
  return documentAttributes(isLocale(locale) ? locale : DEFAULT_LOCALE);
}

/** A name for a group or region, in the interface's language, for `aria-labelledby`. */
function HiddenName({ id, text }: { id: string; text: string }) {
  const language = useInterfaceLanguage();
  return (
    <span id={id} hidden {...language}>
      {text}
    </span>
  );
}

function Inlines({ nodes }: { nodes: readonly Inline[] }) {
  const t = useTranslations("lesson.content");
  const language = useInterfaceLanguage();
  return nodes.map((node, index) => {
    switch (node.kind) {
      case "text":
        return node.text;
      case "code":
        return (
          <code key={index} className={cx(INLINE_CODE_CLASS, "text-sm")}>
            {node.text}
          </code>
        );
      case "emphasis":
        return (
          <em key={index}>
            <Inlines nodes={node.children} />
          </em>
        );
      case "strong":
        return (
          <strong key={index} className="font-semibold">
            <Inlines nodes={node.children} />
          </strong>
        );
      case "link":
        return (
          <ExternalLink
            key={index}
            href={node.href}
            newTabLabel={t("opensInNewTab")}
            newTabLanguage={language}
          >
            <Inlines nodes={node.children} />
          </ExternalLink>
        );
      default: {
        const unreachable: never = node;
        return unreachable;
      }
    }
  });
}

type CodeBlockNode = Extract<DocumentBlock, { kind: "code_block" }>;

/**
 * Where a code block sits: on the instructions, a borderless panel; inside
 * the task, an inset at 14 px (docs/spec/13-lesson-declutter-plan.md
 * sections 1.1 and 1.3).
 */
type Placement = "lesson" | "task";

const PANEL_CLASS: Record<Placement, string> = {
  lesson: "rounded-panel bg-bg-deep px-example-inline py-example-block",
  task: "rounded-control bg-bg-deep px-4 py-example-block",
};

function CodeText({ block, placement }: { block: CodeBlockNode; placement: Placement }) {
  return (
    <pre
      dir="ltr"
      className={cx(
        "code-surface scroll-visible overflow-x-auto pbe-1",
        placement === "task" && "text-sm",
      )}
      tabIndex={0}
    >
      <code>
        {block.runs.map((run, index) =>
          run.kind === undefined ? (
            run.text
          ) : (
            <span key={index} className={SYNTAX_CLASS[run.kind]}>
              {run.text}
            </span>
          ),
        )}
      </code>
    </pre>
  );
}

const languageName = (block: CodeBlockNode) => (block.python ? "Python" : block.language);

function CodeBlock({
  block,
  placement,
  className,
}: {
  block: CodeBlockNode;
  placement: Placement;
  className?: string | undefined;
}) {
  const t = useTranslations("lesson.content");
  const language = languageName(block);
  const nameId = useId();
  return (
    <div role="group" aria-labelledby={nameId} className={cx(PANEL_CLASS[placement], className)}>
      <HiddenName
        id={nameId}
        text={language === undefined ? t("codeBlock") : t("codeBlockIn", { language })}
      />
      <CodeText block={block} placement={placement} />
    </div>
  );
}

/**
 * A program and what it prints, as one panel: the code, a line, the word
 * "Output" in the interface's language, then the output.
 */
function ExampleBlock({
  code,
  output,
  placement,
  className,
}: {
  code: CodeBlockNode;
  output: CodeBlockNode;
  placement: Placement;
  className?: string | undefined;
}) {
  const t = useTranslations("lesson.content");
  const nameId = useId();
  const interfaceLanguage = useInterfaceLanguage();
  return (
    <div
      role="group"
      aria-labelledby={nameId}
      className={cx("flex flex-col gap-example-block", PANEL_CLASS[placement], className)}
    >
      <HiddenName
        id={nameId}
        text={t("codeBlockWithOutput", { language: languageName(code) ?? "" })}
      />
      <CodeText block={code} placement={placement} />
      <div className="flex flex-col gap-1 border-bs border-border pbs-example-block">
        <span {...interfaceLanguage} className="text-2xs text-text-faint">
          {t("output")}
        </span>
        <pre
          dir="ltr"
          className={cx(
            "scroll-visible overflow-x-auto pbe-1 font-mono text-text-2",
            placement === "task" ? "text-sm" : "text-code",
          )}
          tabIndex={0}
        >
          <code>{output.text}</code>
        </pre>
      </div>
    </div>
  );
}

function TableBlock({
  block,
  className,
}: {
  block: Extract<DocumentBlock, { kind: "table" }>;
  className?: string | undefined;
}) {
  const t = useTranslations("lesson.content");
  const nameId = useId();
  return (
    <div
      role="region"
      aria-labelledby={nameId}
      className={cx("scroll-visible overflow-x-auto", className)}
      tabIndex={0}
    >
      <HiddenName id={nameId} text={t("table")} />
      <table className="border-collapse text-base">
        <thead>
          <tr>
            {block.head.map((cell, cellIndex) => (
              <th
                key={cellIndex}
                scope="col"
                className={cellClass(
                  "border-b border-border-control px-3 py-2 font-semibold",
                  block.align[cellIndex],
                )}
              >
                <Inlines nodes={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className={cellClass("border-b border-border px-3 py-2", block.align[cellIndex])}
                >
                  <Inlines nodes={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type HeadingLevel = 2 | 3 | 4 | 5 | 6;

type Context = {
  /** The tag level of the lesson's level-two headings. */
  top: 2 | 3 | 4;
  placement: Placement;
};

/**
 * How a top-level block sits: the space above it, 28 px when it opens a new
 * group of the lesson and 16 px otherwise; and whether it is the lesson's
 * first heading, which takes the title's look.
 */
type Look = { space: string | undefined; firstHeading: boolean };

function BlockView({
  block,
  context,
  look,
}: {
  block: DocumentBlock;
  context: Context;
  look?: Look;
}) {
  const space = look?.space;
  switch (block.kind) {
    case "paragraph": {
      const target = context.placement === "task" ? targetLine(block) : undefined;
      if (target !== undefined) {
        // The one line the task asks for, set apart from the words around
        // it (docs/spec/13-lesson-declutter-plan.md section 1.3).
        return (
          <p
            dir="ltr"
            tabIndex={0}
            // 18 px, but 14 px from 768 to 1023 px, where the instructions
            // pane is narrowest and a short line would otherwise be cut off
            // (design review, MAJOR 1). A longer line scrolls.
            className="scroll-visible overflow-x-auto rounded-control bg-bg-deep px-4 py-example-block font-mono text-lg font-medium whitespace-pre text-text md:max-lg:px-3 md:max-lg:text-sm"
          >
            <code>{target}</code>
          </p>
        );
      }
      return (
        <p className={space}>
          <Inlines nodes={block.children} />
        </p>
      );
    }
    case "heading": {
      // The tag follows the page's outline; the look follows the lesson's.
      const Tag = `h${String(block.level - 2 + context.top) as `${HeadingLevel}`}` as const;
      return (
        <Tag
          className={cx(
            look?.firstHeading === true
              ? "text-lesson-title font-semibold text-text"
              : block.level === 2
                ? "text-lg font-semibold text-text"
                : "text-base font-semibold text-text",
            space,
          )}
        >
          <Inlines nodes={block.children} />
        </Tag>
      );
    }
    case "code_block":
      return <CodeBlock block={block} placement={context.placement} className={space} />;
    case "list": {
      const items = block.items.map((item, itemIndex) => (
        <li key={itemIndex} className="flex flex-col gap-2">
          <Blocks blocks={item} context={context} />
        </li>
      ));
      return block.ordered ? (
        <ol start={block.start} className={cx("flex list-decimal flex-col gap-2 ps-6", space)}>
          {items}
        </ol>
      ) : (
        <ul className={cx("flex list-disc flex-col gap-2 ps-6", space)}>{items}</ul>
      );
    }
    case "quote":
      return (
        <blockquote
          className={cx(
            "flex flex-col gap-3 border-s-(length:--marker-width) border-border-control ps-4 text-text-muted",
            space,
          )}
        >
          <Blocks blocks={block.children} context={context} />
        </blockquote>
      );
    case "table":
      return <TableBlock block={block} className={space} />;
    default: {
      const unreachable: never = block;
      return unreachable;
    }
  }
}

/** A run of blocks, each code block paired with the output right after it. */
function Blocks({
  blocks,
  context,
  top = false,
  titleAt = -1,
}: {
  blocks: readonly DocumentBlock[];
  context: Context;
  /** The lesson's own top level, where the groups are spaced apart. */
  top?: boolean;
  /** Where among these blocks the lesson's first heading is, if it is here. */
  titleAt?: number;
}) {
  let position = 0;
  let previousPanel = false;
  return pairOutputs(blocks).map((item, index) => {
    const at = position;
    position += item.kind === "example" ? 2 : 1;
    const block = item.kind === "example" ? item.code : item.block;
    const panel = block.kind === "code_block";
    // A section heading or a code panel opens a group, and so does whatever
    // follows a panel: the space sets the lesson's parts apart.
    const opensGroup =
      top &&
      index > 0 &&
      (panel || previousPanel || (block.kind === "heading" && block.level === 2));
    previousPanel = panel;
    const space = !top || index === 0 ? undefined : opensGroup ? "mbs-lesson-group" : "mbs-4";
    const look = { space, firstHeading: at === titleAt };
    if (item.kind === "example") {
      return (
        <ExampleBlock
          key={at}
          code={item.code}
          output={item.output}
          placement={context.placement}
          className={space}
        />
      );
    }
    return <BlockView key={at} block={item.block} context={context} look={look} />;
  });
}

/**
 * The task: from its heading to the next section, in one panel named by the
 * heading (docs/spec/13-lesson-declutter-plan.md section 1.3).
 */
function TaskSection({
  heading,
  blocks,
  context,
  className,
}: {
  heading: Extract<DocumentBlock, { kind: "heading" }>;
  blocks: readonly DocumentBlock[];
  context: Context;
  className?: string | undefined;
}) {
  const headingId = useId();
  const Tag = `h${String(heading.level - 2 + context.top) as `${HeadingLevel}`}` as const;
  return (
    <section
      aria-labelledby={headingId}
      className={cx(
        "flex flex-col gap-3 rounded-panel border border-border-strong bg-surface p-task text-text md:max-lg:p-4",
        className,
      )}
    >
      <Tag id={headingId} className="text-xs font-medium text-text-dim">
        <Inlines nodes={heading.children} />
      </Tag>
      <Blocks blocks={blocks} context={{ ...context, placement: "task" }} />
    </section>
  );
}

/**
 * The instructions, in the reading measure of DESIGN.md section 5. A lesson's
 * headings are levels 2 and 3; inside a section of another page, such as the
 * dashboard's preview under its own heading, `topHeadingLevel` moves them down
 * the outline without changing how they look.
 */
export function LessonContent({
  document,
  topHeadingLevel = 2,
}: {
  document: LessonDocument;
  topHeadingLevel?: 2 | 3 | 4;
}) {
  const context: Context = { top: topHeadingLevel, placement: "lesson" };
  const { blocks } = document;
  const task = findTaskSection(blocks);
  const heading = task === undefined ? undefined : blocks[task.start];
  // The first heading of the whole lesson takes the title's look, once: a
  // section after the task starts with a heading too (design review, MAJOR 2).
  const titleAt = blocks.findIndex((block) => block.kind === "heading");
  return (
    // Blocks at the top carry the space above them (Look), so this column has no gap.
    <div className="flex max-w-instructions flex-col text-lesson text-text-2">
      {task === undefined || heading?.kind !== "heading" ? (
        <Blocks blocks={blocks} context={context} top titleAt={titleAt} />
      ) : (
        <>
          <Blocks
            blocks={blocks.slice(0, task.start)}
            context={context}
            top
            titleAt={titleAt < task.start ? titleAt : -1}
          />
          <TaskSection
            heading={heading}
            blocks={blocks.slice(task.start + 1, task.end)}
            context={context}
            className={task.start > 0 ? "mbs-lesson-group" : undefined}
          />
          {task.end < blocks.length && (
            <div className="flex flex-col mbs-lesson-group">
              <Blocks blocks={blocks.slice(task.end)} context={context} top />
            </div>
          )}
        </>
      )}
    </div>
  );
}
