import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compareMessages } from "./check-messages.mjs";

function run(reference: unknown, translation: unknown) {
  const folder = mkdtempSync(join(tmpdir(), "messages-"));
  const en = join(folder, "en.json");
  const ar = join(folder, "ar.json");
  writeFileSync(en, JSON.stringify(reference));
  writeFileSync(ar, JSON.stringify(translation));
  try {
    return {
      code: 0,
      output: execFileSync("node", ["scripts/check-messages.mjs", en, ar]).toString(),
    };
  } catch (error) {
    const failed = error as { status: number; stderr: Buffer };
    return { code: failed.status, output: failed.stderr.toString() };
  }
}

describe("check-messages", () => {
  it("[NFR-I18N-03] passes when both catalogs have the same keys", () => {
    const result = run({ a: { b: "x", c: "y" } }, { a: { c: "ي", b: "س" } });
    expect(result).toEqual({ code: 0, output: "check-messages: 2 keys match.\n" });
  });

  it("[NFR-I18N-03] fails for a key Arabic lacks, naming it", () => {
    const result = run({ shell: { skipLink: "Skip", terms: "Terms" } }, { shell: { terms: "ش" } });
    expect(result.code).toBe(1);
    expect(result.output).toContain("missing in");
    expect(result.output).toContain("shell.skipLink");
  });

  it("[NFR-I18N-03] fails for a key English does not have", () => {
    const result = compareMessages({ a: "x" }, { a: "س", b: "ص" });
    expect(result).toEqual({ missing: [], extra: ["b"], invalid: [] });
  });

  it("[NFR-I18N-03] fails for a value that is not text where text is expected", () => {
    expect(compareMessages({ a: "x" }, { a: ["س"] }).invalid).toEqual(["a (not text)"]);
  });

  it("[NFR-I18N-03] passes on the repository's own catalogs", () => {
    expect(execFileSync("node", ["scripts/check-messages.mjs"]).toString()).toMatch(/keys match/);
  });
});
