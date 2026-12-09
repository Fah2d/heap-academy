import { describe, expect, it } from "vitest";
import { avatarSource, pictureName } from "./avatar";

describe("[FR-PRF-02] the picture's address", () => {
  it("is the route with the object's name, so a new picture is a new address", () => {
    expect(avatarSource(`00000000-0000-4000-8000-000000000001/${"a1".repeat(16)}.webp`)).toBe(
      `/api/avatar?v=${"a1".repeat(16)}`,
    );
  });

  it("names no user", () => {
    expect(avatarSource("00000000-0000-4000-8000-000000000001/abc.webp")).not.toContain("00000000");
  });

  it("is nothing without a picture", () => {
    expect(avatarSource(null)).toBeUndefined();
  });
});

// docs/spec/15-leaderboard-and-frames-plan.md section 2.5.
describe("[FR-LDB-05] a picture's object name", () => {
  it("is the path without the learner's folder and the extension", () => {
    expect(pictureName(`00000000-0000-4000-8000-000000000001/${"b2".repeat(16)}.webp`)).toBe(
      "b2".repeat(16),
    );
  });
});
