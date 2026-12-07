// A plain text the admin writes, a hint or a test case name, with each pair
// of backticks drawn as inline code, as lesson instructions draw it. In an
// Arabic text the code is a `code` element, which base.css isolates left to
// right, so `print("Hello")` keeps its order inside the right-to-left line.
// A backtick with no partner stays as typed.

import { cx } from "@/ui/class-names";
import { INLINE_CODE_CLASS } from "./inline-code";

const CODE_SPAN = /`([^`]+)`/g;

/** The text split into plain parts and code parts, in order. */
export function codeParts(text: string): { code: boolean; text: string }[] {
  const parts: { code: boolean; text: string }[] = [];
  let from = 0;
  for (const match of text.matchAll(CODE_SPAN)) {
    if (match.index > from) parts.push({ code: false, text: text.slice(from, match.index) });
    parts.push({ code: true, text: match[1] ?? "" });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ code: false, text: text.slice(from) });
  return parts;
}

export function TextWithCode({
  text,
  smallCode = false,
}: {
  text: string;
  /** Code at 14 px, as in a lesson's prose (docs/spec/13-lesson-declutter-plan.md section 1.6). */
  smallCode?: boolean;
}) {
  return codeParts(text).map((part, index) =>
    part.code ? (
      <code key={index} className={cx(INLINE_CODE_CLASS, smallCode && "text-sm")}>
        {part.text}
      </code>
    ) : (
      part.text
    ),
  );
}
