import type { ReactNode } from "react";

export type CodeTokenKind = "keyword" | "string" | "number" | "function" | "builtin" | "comment";

export type CodeToken = { text: string; kind?: CodeTokenKind };

export type CodeBlockProps = {
  /** The code as plain text. Drawn as is when `tokens` is not given. */
  code: string;
  /** The same code highlighted on the server, line by line. */
  tokens?: ReadonlyArray<ReadonlyArray<CodeToken>>;
  /** Names the block, such as "Python code". */
  label: string;
  /** One control under the code, such as a copy button. */
  action?: ReactNode;
};

const SYNTAX_CLASS: Record<CodeTokenKind, string> = {
  keyword: "syntax-keyword",
  string: "syntax-string",
  number: "syntax-number",
  function: "syntax-function",
  builtin: "syntax-builtin",
  comment: "syntax-comment",
};

/**
 * Code on the editor surface. Code reads left to right in both interface
 * languages (NFR-I18N-03). A long line scrolls sideways with its scrollbar
 * drawn, and the box takes focus so a keyboard can scroll it. Text goes in as
 * React text, never as HTML.
 */
export function CodeBlock({ code, tokens, label, action }: CodeBlockProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-col gap-2 rounded-panel border border-border bg-bg-deep p-3"
    >
      <pre dir="ltr" tabIndex={0} className="code-surface scroll-visible overflow-x-auto pbe-1">
        <code>
          {tokens === undefined
            ? code
            : tokens.map((line, row) => (
                <span key={row}>
                  {row > 0 && "\n"}
                  {line.map((token, index) =>
                    token.kind === undefined ? (
                      token.text
                    ) : (
                      <span key={index} className={SYNTAX_CLASS[token.kind]}>
                        {token.text}
                      </span>
                    ),
                  )}
                </span>
              ))}
        </code>
      </pre>
      {action !== undefined && <div className="flex justify-end">{action}</div>}
    </div>
  );
}
