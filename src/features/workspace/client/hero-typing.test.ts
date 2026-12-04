import { describe, expect, it } from "vitest";
import { heroTyping, INITIAL_TYPING, shownProgram, type TypingState } from "./hero-typing";

// The home hero's typing (docs/spec/10-redesign-plan.md section 2): the
// starter program is typed once per page load when the editor comes into
// view, instantly under reduced motion, and any interaction ends it with the
// whole program in place.

const PROGRAM = "print(1)";

function run(events: Parameters<typeof heroTyping>[1][], from: TypingState = INITIAL_TYPING) {
  return events.reduce((state, event) => heroTyping(state, event, PROGRAM.length), from);
}

describe("heroTyping", () => {
  it("[FR-LND-01] waits with an empty editor until the editor is in view", () => {
    expect(INITIAL_TYPING).toEqual({ phase: "waiting", shown: 0 });
    expect(shownProgram(INITIAL_TYPING, PROGRAM)).toBe("");
    expect(run([{ type: "TICK" }])).toEqual(INITIAL_TYPING);
  });

  it("[FR-LND-01] types one character per tick once in view, then finishes", () => {
    const typing = run([
      { type: "VIEW", reducedMotion: false },
      { type: "TICK" },
      { type: "TICK" },
    ]);
    expect(typing).toEqual({ phase: "typing", shown: 2 });
    expect(shownProgram(typing, PROGRAM)).toBe("pr");
    const done = run(
      Array.from({ length: PROGRAM.length }, () => ({ type: "TICK" as const })),
      typing,
    );
    expect(done).toEqual({ phase: "finished", shown: PROGRAM.length });
    expect(shownProgram(done, PROGRAM)).toBe(PROGRAM);
  });

  it("[FR-LND-01] [NFR-A11Y-08] is instant under reduced motion and still finishes, so the program runs", () => {
    const done = run([{ type: "VIEW", reducedMotion: true }]);
    expect(done).toEqual({ phase: "finished", shown: PROGRAM.length });
  });

  it("[FR-LND-01] stops on interaction with the whole program, and nothing restarts it", () => {
    const typing = run([{ type: "VIEW", reducedMotion: false }, { type: "TICK" }]);
    const stopped = run(
      [{ type: "INTERRUPT" }, { type: "TICK" }, { type: "VIEW", reducedMotion: false }],
      typing,
    );
    expect(stopped).toEqual({ phase: "stopped", shown: PROGRAM.length });
    expect(shownProgram(stopped, PROGRAM)).toBe(PROGRAM);
  });

  it("[FR-LND-01] an interaction before the editor is in view stops it before it starts", () => {
    expect(run([{ type: "INTERRUPT" }, { type: "VIEW", reducedMotion: false }])).toEqual({
      phase: "stopped",
      shown: PROGRAM.length,
    });
  });

  it("[FR-LND-01] a finished typing is not changed by a later interaction or view", () => {
    const done = run([{ type: "VIEW", reducedMotion: true }]);
    expect(run([{ type: "INTERRUPT" }, { type: "VIEW", reducedMotion: false }], done)).toEqual(
      done,
    );
  });

  it("[FR-LND-01] skipped shows the whole program and never runs it", () => {
    const skipped = run([{ type: "SKIP" }]);
    expect(skipped).toEqual({ phase: "skipped", shown: PROGRAM.length });
    expect(run([{ type: "VIEW", reducedMotion: false }, { type: "TICK" }], skipped)).toEqual(
      skipped,
    );
  });
});
