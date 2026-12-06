import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AVATAR_CHANGES_PER_HOUR, MAX_AVATAR_BYTES } from "../src/domain/avatar";

// The numbers a learner reads about their picture come from
// src/domain/avatar.ts; the database enforces its own copies in
// supabase/migrations/20261206090000_avatars.sql. If one changes alone, the
// words name a limit that is not real (design review 2, MINOR 4).

const migration = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20261206090000_avatars.sql"),
  "utf8",
);

describe("[FR-PRF-02] [T-14] the picture limits in the words and in the database", () => {
  it("counts the same number of changes an hour", () => {
    expect(migration).toContain(`return total <= ${String(AVATAR_CHANGES_PER_HOUR)};`);
  });

  it("caps the bucket at the same size", () => {
    expect(migration).toContain(
      `values ('avatars', 'avatars', false, ${String(MAX_AVATAR_BYTES)},`,
    );
  });
});
