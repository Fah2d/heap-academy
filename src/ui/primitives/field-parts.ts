// The parts every field shares, so a text field and a select look and read
// the same (docs/spec/10-redesign-plan.md section 1.4).

export const fieldLabel = "text-sm font-medium text-text";

export const fieldHelp = "text-xs text-text-dim";

export const fieldError = "flex items-start gap-2 text-xs text-danger";

/**
 * The control's box. The border is `--border-field`, 3 to 1 against what it
 * sits on (WCAG 1.4.11). The text is 16 px so a phone does not zoom on focus.
 * An invalid field keeps its red border under the pointer: the invalid hover
 * class is more specific than the plain hover one.
 */
export const fieldControl =
  "w-full rounded-control border border-border-field bg-surface px-3 text-base text-text transition-colors placeholder:text-text-faint";

/** States for a React Aria control, which marks them with data attributes. */
export const ariaControlStates =
  "not-read-only:data-hovered:border-text-dim data-invalid:border-danger data-invalid:data-hovered:border-danger data-disabled:border-border data-disabled:bg-bg data-disabled:text-text-faint read-only:border-border read-only:bg-bg";

/** Thrown for an invalid field with no sentence; a test names it. */
export const INVALID_WITHOUT_SENTENCE =
  "Field: an invalid field needs a sentence that says why (DESIGN.md section 4.5).";

/**
 * The sentence for an invalid field. An empty one would leave a red border
 * that does not say why, so it is a programming error.
 */
export function errorSentence(sentence: string): string {
  const trimmed = sentence.trim();
  if (trimmed === "") throw new Error(INVALID_WITHOUT_SENTENCE);
  return trimmed;
}
