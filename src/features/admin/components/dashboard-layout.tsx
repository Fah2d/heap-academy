import type { ReactNode } from "react";
import { requireAdminStage } from "../server/gate";
import { AdminNav } from "./admin-nav";

/**
 * Around every page of the dashboard proper (docs/spec/10-redesign-plan.md
 * section 5): its header with Content and Learners. Only an admin at aal2
 * gets here; the pages run the guard again, as Next.js renders them beside
 * this layout.
 */
export async function DashboardLayout({ children }: { children: ReactNode }) {
  await requireAdminStage("allow");
  return (
    // The frame takes the window's width for every dashboard page, so the
    // header stays put between Content and Learners.
    <div data-dashboard-shell className="flex flex-col gap-5">
      <AdminNav />
      {children}
    </div>
  );
}
