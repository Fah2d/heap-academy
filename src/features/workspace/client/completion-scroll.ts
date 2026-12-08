// How far the output panel scrolls once the completion block has rendered,
// from 768 px (docs/spec/14-launch-gaps-plan.md section 2.1). Pure: the
// caller measures the boxes, in the window's coordinates, as they will be
// once nothing is rising into place, and adds the answer to the panel's
// scroll position.
//
// In order: the end of the block comes into view; then the panel scrolls back
// as far as the lesson-complete line needs; then as far as the action needs.
// So where the panel is too short for the whole block, the action wins, then
// the lesson-complete line, over the end of the block, the summary and the
// rows. Last, a summary or row that the top edge would cut in half is
// scrolled past, so the first line in view starts whole: everything below it
// moves up by less than its own distance from that edge, so the line and the
// action stay in view.

export type Span = { top: number; bottom: number };

export function completionScroll({
  panel,
  last,
  completion,
  action,
  lines,
  margin,
}: {
  /** The panel's visible box. */
  panel: Span;
  /** The block's last element: the invitation, the action or the course's line. */
  last: Span;
  completion: Span;
  action: Span;
  /** The summary and the rows above the block, in order. */
  lines: readonly Span[];
  /** Room kept below an element brought into view at the bottom edge. */
  margin: number;
}): number {
  let shift = 0;
  const at = (span: Span): Span => ({ top: span.top - shift, bottom: span.bottom - shift });
  const nearest = (span: Span, endMargin: number) => {
    const now = at(span);
    if (now.top < panel.top) shift -= panel.top - now.top;
    else if (now.bottom + endMargin > panel.bottom) shift += now.bottom + endMargin - panel.bottom;
  };
  nearest(last, margin);
  nearest(completion, 0);
  nearest(action, margin);
  const cut = lines.map(at).find((line) => line.top < panel.top && line.bottom > panel.top);
  if (cut !== undefined) shift += cut.bottom - panel.top;
  return shift;
}
