import "server-only";
import { updateTag } from "next/cache";
import { CONTENT_TAGS } from "./published";

/**
 * Expires every cached published-content answer in every language, so the
 * next page view reads the database (FR-ADM-11). An admin's change can touch
 * either language's text, and the English text is the Arabic page's
 * fallback, so both go. Server actions only: `updateTag` lets the admin who
 * made the change read it at once.
 */
export function contentChanged(): void {
  for (const tag of CONTENT_TAGS) updateTag(tag);
}
