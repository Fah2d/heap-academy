import { publicPageMetadata } from "@/features/catalog";
import { LegalPage } from "@/features/shell";
import { privacy } from "@/messages/legal";

export function generateMetadata() {
  return publicPageMetadata({
    title: privacy.title,
    description: privacy.description,
    alternates: { canonical: "/privacy" },
  });
}

export default function PrivacyPage() {
  return <LegalPage content={privacy} />;
}
