// The leaderboard's addresses (docs/spec/15-leaderboard-and-frames-plan.md
// sections 2.1 and 2.5). The header writes the page's address again
// (src/features/shell/main-pages.ts); a test holds the two equal.

export const LEADERBOARD_PATH = "/leaderboard";

/** Where a listed learner's picture is served, by its object's name alone. */
export const PICTURE_ROUTE = "/api/leaderboard/picture";

/** A listed learner's picture's address: the object's name, never a user ID. */
export function pictureAddress(name: string): string {
  return `${PICTURE_ROUTE}/${name}`;
}
