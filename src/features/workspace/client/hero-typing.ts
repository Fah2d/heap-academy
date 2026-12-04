// The home hero's typing (docs/spec/10-redesign-plan.md section 2; FR-LND-01):
// the starter program is typed into the real editor once per page load, from
// the moment the editor comes into view. Under reduced motion it appears at
// once (NFR-A11Y-08). Any focus, click or key in the editor ends the typing
// with the whole program in place, editable. Only a typing that finished on
// its own runs the program.

/** About 45 ms per character (section 2). */
export const TYPING_INTERVAL_MS = 45;

export type TypingState =
  /** Not in view yet: the editor is empty. */
  | { phase: "waiting"; shown: 0 }
  | { phase: "typing"; shown: number }
  /** Typed to the end on its own: the program runs. */
  | { phase: "finished"; shown: number }
  /** Ended by the visitor: the whole program, not run. */
  | { phase: "stopped"; shown: number }
  /** Already played in this page load, or the browser cannot tell when the editor is in view. */
  | { phase: "skipped"; shown: number };

export type TypingEvent =
  | { type: "VIEW"; reducedMotion: boolean }
  | { type: "TICK" }
  | { type: "INTERRUPT" }
  | { type: "SKIP" };

export const INITIAL_TYPING: TypingState = { phase: "waiting", shown: 0 };

export function heroTyping(state: TypingState, event: TypingEvent, length: number): TypingState {
  switch (event.type) {
    case "VIEW":
      if (state.phase !== "waiting") return state;
      return event.reducedMotion || length === 0
        ? { phase: "finished", shown: length }
        : { phase: "typing", shown: 0 };
    case "TICK": {
      if (state.phase !== "typing") return state;
      const shown = Math.min(state.shown + 1, length);
      return shown === length ? { phase: "finished", shown } : { phase: "typing", shown };
    }
    case "INTERRUPT":
      return state.phase === "waiting" || state.phase === "typing"
        ? { phase: "stopped", shown: length }
        : state;
    case "SKIP":
      return state.phase === "waiting" ? { phase: "skipped", shown: length } : state;
    default: {
      const unknown: never = event;
      return unknown;
    }
  }
}

/** The part of the program the editor shows. */
export function shownProgram(state: TypingState, program: string): string {
  return program.slice(0, state.shown);
}

/** Whether the typing is still running or still to come, so the caret shows. */
export function isTyping(state: TypingState): boolean {
  return state.phase === "waiting" || state.phase === "typing";
}
