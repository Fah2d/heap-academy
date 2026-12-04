import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Every admin page runs the guard for its own stage (FR-ADM-01, T-19). The
// layout only keeps strangers out; Next.js renders a page beside its layout,
// so a page that forgot `requireAdminStage("allow")` would render for an
// admin at aal1 (the database would still refuse its data). This keeps a new
// page from forgetting it. The dashboard's own layouts, which read the
// content tree, run the guard for "allow" too, and each route layout below
// the admin frame renders one of them.

const root = join(import.meta.dirname, "../../..");
const views = join(root, "src/features/admin/components");
const routes = join(root, "src/app/admin");

const STAGES: Record<string, string> = {
  "setup-page.tsx": "setup",
  "verify-page.tsx": "verify",
};

function routeFiles(folder: string, file: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return routeFiles(path, file);
    return entry.name === file ? [path] : [];
  });
}
const pages = (folder: string) => routeFiles(folder, "page.tsx");
/** The layouts inside the admin frame; the frame's own layout runs the list check. */
const innerLayouts = (folder: string) =>
  routeFiles(folder, "layout.tsx").filter((path) => path !== join(folder, "layout.tsx"));

describe("admin pages and their guard [FR-ADM-01, T-19]", () => {
  const viewFiles = readdirSync(views).filter(
    (name) => name.endsWith("-page.tsx") || name.endsWith("-layout.tsx"),
  );

  it("finds the views and the layouts", () => {
    expect(viewFiles).toEqual(
      expect.arrayContaining([
        "dashboard-page.tsx",
        "dashboard-layout.tsx",
        "content-layout.tsx",
        "learners-page.tsx",
        ...Object.keys(STAGES),
      ]),
    );
    expect(innerLayouts(routes)).toHaveLength(2);
  });

  it.each(viewFiles)("%s calls the guard for its stage before anything else", (name) => {
    const source = readFileSync(join(views, name), "utf8");
    const stage = STAGES[name] ?? "allow";
    const body = /export async function \w+\([^)]*\)[^{]*\{\s*([^\n]+)/.exec(source)?.[1];
    expect(body).toBe(`await requireAdminStage("${stage}");`);
  });

  it.each(pages(routes).map((path) => relative(root, path)))(
    "%s renders one view of the admin feature",
    (path) => {
      const source = readFileSync(join(root, path), "utf8");
      // A page passes on its route's params and nothing else.
      const view = /return <(\w+Page)(?: params=\{params\})? \/>;/.exec(source)?.[1];
      expect(view).toBeDefined();
      expect(source).toMatch(
        new RegExp(`import \\{[^}]*\\b${view ?? ""}\\b[^}]*\\} from "@/features/admin";`),
      );
    },
  );

  it.each(innerLayouts(routes).map((path) => relative(root, path)))(
    "%s renders one layout of the admin feature",
    (path) => {
      const source = readFileSync(join(root, path), "utf8");
      const view = /return <(\w+Layout)>\{children\}<\/\1>;/.exec(source)?.[1];
      expect(view).toBeDefined();
      expect(source).toMatch(
        new RegExp(`import \\{[^}]*\\b${view ?? ""}\\b[^}]*\\} from "@/features/admin";`),
      );
    },
  );
});
