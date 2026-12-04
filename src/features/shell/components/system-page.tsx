import type { ReactNode } from "react";
import { EmptyState } from "@/ui";

/**
 * The layout of the not-found and error pages (docs/spec/10-redesign-plan.md
 * section 3): an empty state that is the whole page, with what happened in a
 * heading and a sentence, then the next step. Text and actions only; no
 * illustration (ADR-0031).
 */
export function SystemPage({
  heading,
  body,
  children,
}: {
  heading: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-page px-gutter py-7">
      <div className="max-w-dialog">
        <EmptyState title={heading} body={body} action={children} level={1} />
      </div>
    </div>
  );
}
