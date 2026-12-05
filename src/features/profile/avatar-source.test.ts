import { describe, expect, it } from "vitest";
import { avatarSource } from "./avatar-source";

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
