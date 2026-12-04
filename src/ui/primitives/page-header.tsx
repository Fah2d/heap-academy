import type { ReactNode } from "react";

export type PageHeaderProps = {
  /** The page's one h1. */
  title: string;
  /** One or two sentences under the title. */
  lede?: string;
  /** The page's main action, such as a `Button` or an action `Link`. */
  action?: ReactNode;
  /** The title's id, for a list or section the title names. */
  titleId?: string;
  /** `lang` and `dir` of the title and lede, when not the page's language (`textLanguage`). */
  textLanguage?: { lang?: string; dir?: "ltr" | "rtl" };
  /** More under the lede, such as a course's size and progress. */
  children?: ReactNode;
};

/**
 * The head of a page. Under 768 px the action sits below the words; from
 * 768 px it moves to the inline end, so in Arabic it is on the left.
 */
export function PageHeader({
  title,
  lede,
  action,
  titleId,
  textLanguage = {},
  children,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex min-w-0 flex-col items-start gap-2">
        <h1
          id={titleId}
          className="text-2xl font-semibold text-balance text-text"
          {...textLanguage}
        >
          {title}
        </h1>
        {lede !== undefined && (
          <p className="max-w-prose text-md text-text-dim" {...textLanguage}>
            {lede}
          </p>
        )}
        {children}
      </div>
      {action !== undefined && <div className="flex shrink-0">{action}</div>}
    </header>
  );
}
