import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FRAME_IDS } from "@/domain/frames";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";

// docs/spec/15-leaderboard-and-frames-plan.md section 3.3: every active row of
// the catalog has a look and a name in both message catalogs. The catalog is
// read from the migrations that write it, so a migration that adds a frame
// fails here until the code can draw and name it.

const root = process.cwd();
const migrations = join(root, "supabase", "migrations");
const frameCss = readFileSync(join(root, "src", "ui", "frame.css"), "utf8");
const forcedColours = frameCss.slice(frameCss.indexOf("@media (forced-colors: active)"));

/** The IDs each `insert into public.cosmetics` of every migration adds, less those it adds inactive. */
function catalogIds(): string[] {
  const ids: string[] = [];
  for (const file of readdirSync(migrations).sort()) {
    const sql = readFileSync(join(migrations, file), "utf8");
    for (const insert of sql.matchAll(/insert into public\.cosmetics[^;]*;/g)) {
      for (const row of insert[0].matchAll(/\(\s*'([a-z0-9-]+)'\s*,\s*'frame'[^)]*\)/g)) {
        if (!/\bfalse\s*\)$/.test(row[0]) && row[1] !== undefined) ids.push(row[1]);
      }
    }
  }
  return ids;
}

const names = (catalog: typeof en) =>
  catalog.profile.frames.name as Record<string, string | undefined>;

describe("[FR-FRM-01] the catalog and the code", () => {
  const ids = catalogIds();

  it("reads the eight frames from the migrations", () => {
    expect(ids).toEqual([...FRAME_IDS]);
  });

  it.each(ids)("%s has a look in frame.css, also under forced colours", (id) => {
    expect(FRAME_IDS).toContain(id);
    expect(frameCss).toContain(`.avatar-frame[data-frame="${id}"]::before`);
    expect(forcedColours).toContain(`[data-frame="${id}"]`);
  });

  it.each(ids)("%s has a name in English and in Arabic", (id) => {
    expect(names(en)[id]).toEqual(expect.stringMatching(/\S/));
    expect(names(ar as typeof en)[id]).toEqual(expect.stringMatching(/\S/));
  });

  it("frame.css draws no frame the code does not know", () => {
    const drawn = [...frameCss.matchAll(/\[data-frame="([a-z0-9-]+)"\]/g)].map((match) => match[1]);
    expect(new Set(drawn)).toEqual(new Set(FRAME_IDS));
  });
});
