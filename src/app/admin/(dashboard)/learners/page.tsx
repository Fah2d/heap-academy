import { adminMetadata, LearnersPage } from "@/features/admin";
import { learners } from "@/messages/admin";

export function generateMetadata() {
  return adminMetadata(learners.title);
}

export default function Page() {
  return <LearnersPage />;
}
