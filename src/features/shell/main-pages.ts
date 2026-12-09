// The site's own pages in the header's main navigation
// (docs/spec/03-experience.md section 4; docs/spec/15-leaderboard-and-frames-
// plan.md section 2.2). The header is a client component and cannot import the
// catalog's or the leaderboard's index, so their addresses are written here
// again; shell.test.ts holds each equal to its feature's own.

export const COURSES_PATH = "/courses";
export const LEADERBOARD_PATH = "/leaderboard";
