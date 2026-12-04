import type { ReactNode } from "react";
import { DashboardLayout } from "@/features/admin";

export default function Layout({ children }: { children: ReactNode }) {
  return <DashboardLayout>{children}</DashboardLayout>;
}
