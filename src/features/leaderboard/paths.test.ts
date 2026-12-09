import { describe, expect, it } from "vitest";
import { LEADERBOARD_PATH, PICTURE_ROUTE, pictureAddress } from "./paths";

// The leaderboard's addresses (docs/spec/15-leaderboard-and-frames-plan.md
// sections 2.1 and 2.5). src/proxy.test.ts pins the proxy's session-less
// prefix to the same picture address, and src/features/shell/shell.test.tsx
// the header's link to the same page.
describe("[FR-LDB-01] [FR-LDB-05] the leaderboard's addresses", () => {
  it("[FR-LDB-01] the page is /leaderboard", () => {
    expect(LEADERBOARD_PATH).toBe("/leaderboard");
  });

  it("[FR-LDB-05] a picture is served under /api/leaderboard/picture/, by its key", () => {
    expect(PICTURE_ROUTE).toBe("/api/leaderboard/picture");
    expect(pictureAddress("0123456789abcdef0123456789abcdef")).toBe(
      "/api/leaderboard/picture/0123456789abcdef0123456789abcdef",
    );
  });
});
