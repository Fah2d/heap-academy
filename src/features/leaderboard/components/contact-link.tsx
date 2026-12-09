import type { ReactNode } from "react";
import { CONTACT_ADDRESS } from "@/messages/legal";
import { Link } from "@/ui";

/**
 * The contact address in a sentence: a link that opens a mail to it, read
 * left to right on an Arabic page too (WP-15.2 design review 1).
 */
export function contactLink(chunks: ReactNode): ReactNode {
  return (
    <Link href={`mailto:${CONTACT_ADDRESS}`} variant="inline">
      <bdi dir="ltr">{chunks}</bdi>
    </Link>
  );
}
