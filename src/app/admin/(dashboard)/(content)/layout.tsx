import type { ReactNode } from "react";
import { ContentLayout } from "@/features/admin";

export default function Layout({ children }: { children: ReactNode }) {
  return <ContentLayout>{children}</ContentLayout>;
}
