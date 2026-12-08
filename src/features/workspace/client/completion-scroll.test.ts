import { describe, expect, it } from "vitest";
import { completionScroll } from "./completion-scroll";

// How far the output panel scrolls once the completion block has rendered
// (docs/spec/14-launch-gaps-plan.md section 2.1): to the end of the block,
// back as far as the lesson-complete line needs, back again as far as the
// action needs, and on past a line the top edge would cut in half.

const panel = { top: 500, bottom: 750 };
const MARGIN = 8;
/** Room enough to scroll anywhere these tests need. */
const FREE = { up: 1000, down: 1000 };
const box = (top: number, height: number) => ({ top, bottom: top + height });

describe("completionScroll", () => {
  it("[FR-WSP-24] does not move a block that is already wholly in view", () => {
    expect(
      completionScroll({
        panel,
        last: box(640, 40),
        completion: box(520, 30),
        action: box(560, 44),
        lines: [box(400, 40), box(460, 40)],
        margin: MARGIN,
        room: FREE,
      }),
    ).toBe(0);
  });

  it("[FR-WSP-24] brings the end of the block into view when the whole block fits", () => {
    // The block runs 100 px past the edge; it is 230 px tall, so it all fits.
    expect(
      completionScroll({
        panel,
        last: box(800, 42),
        completion: box(620, 30),
        action: box(670, 44),
        lines: [],
        margin: MARGIN,
        room: FREE,
      }),
    ).toBe(842 + MARGIN - 750);
  });

  it("[FR-WSP-24] keeps the lesson-complete line and the action over the end of the block when the panel is too short", () => {
    // From the line's top to the invitation's end is 300 px, more than the
    // panel's 250: the line stays at the top, the invitation runs below.
    const shift = completionScroll({
      panel,
      last: box(700, 160),
      completion: box(560, 30),
      action: box(610, 44),
      lines: [],
      margin: MARGIN,
      room: FREE,
    });
    expect(560 - shift).toBe(panel.top);
    expect(610 + 44 - shift).toBeLessThanOrEqual(panel.bottom);
  });

  it("[FR-WSP-24] lets the action win over the lesson-complete line when not even those two fit", () => {
    const shift = completionScroll({
      panel: { top: 500, bottom: 560 },
      last: box(700, 44),
      completion: box(600, 30),
      action: box(700, 44),
      lines: [],
      margin: MARGIN,
      room: FREE,
    });
    expect(700 + 44 + MARGIN - shift).toBe(560);
  });

  it("[FR-WSP-24] scrolls on past a row the top edge would cut in half, keeping the line and the action", () => {
    // After the block's end is in view, the last row straddles the top edge.
    const shift = completionScroll({
      panel,
      last: box(830, 40),
      completion: box(660, 30),
      action: box(705, 44),
      lines: [box(560, 40), box(605, 40)],
      margin: MARGIN,
      room: FREE,
    });
    const settled = (top: number) => top - shift;
    // The row that was cut now ends at the edge, out of view.
    expect(settled(605 + 40)).toBe(panel.top);
    expect(settled(660)).toBeGreaterThanOrEqual(panel.top);
    expect(settled(705 + 44)).toBeLessThanOrEqual(panel.bottom);
  });

  it("[FR-WSP-24] leaves a row that ends exactly at the top edge as it is", () => {
    const shift = completionScroll({
      panel,
      last: box(700, 40),
      completion: box(520, 30),
      action: box(560, 44),
      lines: [box(460, 40)],
      margin: MARGIN,
      room: FREE,
    });
    expect(shift).toBe(0);
  });

  it("[FR-WSP-24] scrolls back to show a cut row whole when the panel cannot scroll past it", () => {
    // The block's end is in view and the panel is at the end of its scroll;
    // the summary straddles the top edge.
    const shift = completionScroll({
      panel,
      last: box(640, 100),
      completion: box(560, 30),
      action: box(600, 40),
      lines: [box(490, 27)],
      margin: MARGIN,
      room: { up: 300, down: 0 },
    });
    expect(shift).toBe(490 - 500);
    expect(600 + 40 - shift + MARGIN).toBeLessThanOrEqual(panel.bottom);
  });

  it("[FR-WSP-24] leaves a cut row as it is when neither way keeps the action in view", () => {
    const shift = completionScroll({
      panel: { top: 500, bottom: 600 },
      last: box(540, 52),
      completion: box(505, 30),
      action: box(540, 44),
      lines: [box(470, 40)],
      margin: MARGIN,
      room: { up: 300, down: 0 },
    });
    expect(shift).toBe(0);
  });

  it("[FR-WSP-24] never asks the panel to scroll further than it can", () => {
    const shift = completionScroll({
      panel,
      last: box(900, 40),
      completion: box(800, 30),
      action: box(850, 44),
      lines: [],
      margin: MARGIN,
      room: { up: 0, down: 50 },
    });
    expect(shift).toBe(50);
  });

  it("[FR-WSP-24] does not scroll back further than the panel can, even when the action would fit", () => {
    // The cut row could be shown whole by scrolling back 10 px, but the
    // panel can only scroll back 4.
    const shift = completionScroll({
      panel,
      last: box(640, 100),
      completion: box(560, 30),
      action: box(600, 40),
      lines: [box(490, 27)],
      margin: MARGIN,
      room: { up: 4, down: 0 },
    });
    expect(shift).toBe(0);
  });

  it("[FR-WSP-24] scrolls past a cut row when the room left is exactly enough", () => {
    const shift = completionScroll({
      panel,
      last: box(600, 40),
      completion: box(560, 30),
      action: box(600, 40),
      lines: [box(480, 40)],
      margin: MARGIN,
      room: { up: 0, down: 20 },
    });
    expect(shift).toBe(20);
  });
});
