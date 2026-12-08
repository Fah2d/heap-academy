import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The share image's tokens are fixed px sizes of a photographed image, not
// rem sizes that follow the browser's zoom (DESIGN.md section 5;
// docs/spec/14-launch-gaps-plan.md section 1.2). Only the development page
// that draws the image may use them (WP-14.1 code review).

const SRC = fileURLToPath(new URL("..", import.meta.url));
const ALLOWED = "features/catalog/components/share-image-gallery.tsx";
// Where the tokens are declared, which is not a use.
const TOKENS = join(SRC, "ui", "tokens.css");
const SHARE_UTILITY = /\b[a-z]+(?:-[a-z]+)?-(?:share|apple)-[a-z]+\b/;

function sourceFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    if (path === TOKENS) return [];
    return /\.(tsx?|css)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("[FR-SEO-01] the share image's px tokens", () => {
  it("are used by the development page that draws the image, and nowhere else", () => {
    const users = sourceFiles(SRC)
      .filter((path) => SHARE_UTILITY.test(readFileSync(path, "utf8")))
      .map((path) => relative(SRC, path));
    expect(users).toEqual([ALLOWED]);
  });
});
