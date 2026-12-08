/**
 * Where the site links out to (docs/spec/14-launch-gaps-plan.md section 3.1),
 * the one source the footer, the home page and the completion block read.
 * Each is an `https` address, or `null` while the owner has not given one,
 * and a destination that is `null` is drawn nowhere. `site-links.test.ts`
 * holds every address to `https` and to the hosts the owner allowed.
 */
export type SiteLinks = {
  readonly community: string | null;
  readonly youtube: string | null;
  readonly tiktok: string | null;
  readonly instagram: string | null;
};

export type SiteLinkKey = keyof SiteLinks;

/** The order the destinations are shown in, wherever they are shown. */
export const SITE_LINK_ORDER = ["community", "youtube", "tiktok", "instagram"] as const;

/** The social destinations, without the community: the home page's "Follow Heap" line. */
export const SOCIAL_LINK_ORDER = ["youtube", "tiktok", "instagram"] as const;

export const SITE_LINKS: SiteLinks = {
  // Not set until the owner gives the address (plan section 4, O-2).
  community: null,
  youtube: "https://www.youtube.com/@heap_dev",
  tiktok: "https://www.tiktok.com/@heap.dev",
  instagram: "https://www.instagram.com/heap.dev",
};

/** The destinations that are set, in order, with their keys. */
export function setLinks(
  links: SiteLinks,
  order: readonly SiteLinkKey[] = SITE_LINK_ORDER,
): { key: SiteLinkKey; href: string }[] {
  return order.flatMap((key) => {
    const href = links[key];
    return href === null ? [] : [{ key, href }];
  });
}
