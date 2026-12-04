import { createSessionClient } from "@/infrastructure/db/session-client";
import { readLearnerCounts } from "../server/courses";
import { requireAdminStage } from "../server/gate";
import { LearnersView } from "./learners-view";

/**
 * `/admin/learners` (docs/spec/10-redesign-plan.md section 5.3; FR-ADM-13):
 * the guard first, then the counts from the database's admin-only function,
 * read through the admin's own session.
 */
export async function LearnersPage() {
  await requireAdminStage("allow");
  return <LearnersView result={await readLearnerCounts(await createSessionClient("read-only"))} />;
}
