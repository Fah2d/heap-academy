import { SITE_LINKS, type SiteLinks } from "./site-links";

/**
 * The links out as the development galleries show them (`/dev/links`, and
 * `/dev/workspace?links=community`), so the footer, the home page's closing
 * section and the course-complete block can be seen with every link, with
 * none, and with the community alone (docs/spec/14-launch-gaps-plan.md
 * section 5). The community address is the waitlist host the plan names
 * (section 4, O-2), for the galleries only: the site's own is `SITE_LINKS`.
 */
const GALLERY_COMMUNITY = "https://join.heapacademy.dev/";

// The site's own social addresses, so the gallery cannot fall out of step.
const SOCIAL = {
  youtube: SITE_LINKS.youtube,
  tiktok: SITE_LINKS.tiktok,
  instagram: SITE_LINKS.instagram,
};

const NONE = { youtube: null, tiktok: null, instagram: null } as const;

export const LINK_GALLERY = {
  all: { community: GALLERY_COMMUNITY, ...SOCIAL },
  none: { community: null, ...NONE },
  community: { community: GALLERY_COMMUNITY, ...NONE },
} as const satisfies Record<string, SiteLinks>;

export type LinkGalleryState = keyof typeof LINK_GALLERY;

export const LINK_GALLERY_STATES: readonly LinkGalleryState[] = ["all", "none", "community"];

const isLinkGalleryState = (state: string | undefined): state is LinkGalleryState =>
  LINK_GALLERY_STATES.some((name) => name === state);

/** The gallery's links for a state's name, or undefined for any other text. */
export function galleryLinks(state: string | undefined): SiteLinks | undefined {
  return isLinkGalleryState(state) ? LINK_GALLERY[state] : undefined;
}
