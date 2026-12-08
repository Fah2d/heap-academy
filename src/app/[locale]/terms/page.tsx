import { publicPageMetadata } from "@/features/catalog";
import { LegalPage } from "@/features/shell";
import { terms } from "@/messages/legal";

export function generateMetadata() {
  return publicPageMetadata({
    title: terms.title,
    description: terms.description,
    alternates: { canonical: "/terms" },
  });
}

export default function TermsPage() {
  return <LegalPage content={terms} />;
}
