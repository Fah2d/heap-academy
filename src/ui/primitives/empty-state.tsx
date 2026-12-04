import type { ReactNode } from "react";

export type EmptyStateProps = {
  /** What is empty, as a heading. */
  title: string;
  /** Why it is empty, or what fills it. */
  body: string;
  /** The one next step, such as a `Button` or a standalone `Link`. */
  action?: ReactNode;
  /** The title's level in the page outline: 1 when the state is the whole page. */
  level?: 1 | 2 | 3;
};

/**
 * A view with nothing in it says so in words and offers the next step. No
 * illustration (ADR-0031).
 */
export function EmptyState({ title, body, action, level = 2 }: EmptyStateProps) {
  const Heading = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
  return (
    <div className="flex flex-col items-start gap-3 rounded-panel border border-border-strong p-6">
      <Heading
        className={
          level === 1
            ? "text-2xl font-semibold text-balance text-text"
            : "text-lg font-semibold text-text"
        }
      >
        {title}
      </Heading>
      <p className="max-w-prose text-md text-text-dim">{body}</p>
      {action !== undefined && (
        <div className="flex flex-wrap items-center gap-4 pbs-1">{action}</div>
      )}
    </div>
  );
}
