import type { ReactNode } from "react";

export type PageHeaderProps = {
  /** The page's one h1. */
  title: string;
  /** One or two sentences under the title. */
  lede?: string;
  /** The page's main action, such as a `Button` or an action `Link`. */
  action?: ReactNode;
};

/**
 * The head of a page. Under 768 px the action sits below the words; from
 * 768 px it moves to the inline end, so in Arabic it is on the left.
 */
export function PageHeader({ title, lede, action }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-text">{title}</h1>
        {lede !== undefined && <p className="max-w-prose text-md text-text-dim">{lede}</p>}
      </div>
      {action !== undefined && <div className="flex shrink-0">{action}</div>}
    </header>
  );
}
