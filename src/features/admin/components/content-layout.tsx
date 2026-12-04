import type { ReactNode } from "react";
import { createSessionClient } from "@/infrastructure/db/session-client";
import { readContentTree } from "../server/courses";
import { requireAdminStage } from "../server/gate";
import { createLesson } from "../server/lesson-actions";
import { reorder, saveChapter } from "../server/structure-actions";
import { ContentTree } from "./content-tree";

/**
 * The Content part of the dashboard (docs/spec/10-redesign-plan.md section
 * 5.1): the tree on the inline start and the selected item's editor beside
 * it, from 1280 px; below that the tree sits above the editor. The tree is
 * read through the admin's own session, so row level security decides.
 */
export async function ContentLayout({ children }: { children: ReactNode }) {
  await requireAdminStage("allow");
  const tree = await readContentTree(await createSessionClient("read-only"));
  return (
    <div className="flex flex-col gap-6 xl:grid xl:grid-cols-(--content-columns) xl:items-start">
      {/* From 1280 px the panel stays in the window; only the list inside
          it scrolls, so "+ Course" and "Show archived" stay in sight. */}
      <div className="flex flex-col rounded-panel border border-border bg-bg-deep p-4 xl:sticky xl:inset-bs-4 xl:max-h-(--tree-max-height)">
        <ContentTree
          tree={tree}
          reorder={reorder}
          saveChapter={saveChapter}
          createLesson={createLesson}
        />
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
