import { siInstagram, siTiktok, siYoutube } from "simple-icons";

/** The networks the site links out to that have a mark of their own. */
export type SocialNetwork = "youtube" | "tiktok" | "instagram";

// The networks' own marks, from Simple Icons (CC0-1.0), drawn in one colour,
// the link's text colour: the brands' guidelines allow a monochrome icon
// beside a link to a profile. They are third-party marks, not Heap assets,
// like the Google mark on the sign-in button (DESIGN.md).
const MARKS: Record<SocialNetwork, { readonly path: string }> = {
  youtube: siYoutube,
  tiktok: siTiktok,
  instagram: siInstagram,
};

/**
 * A social network's mark, for beside its name in a link out. Hidden from
 * assistive technology: the link's name already says where it goes.
 */
export function SocialIcon({ network, size = 16 }: { network: SocialNetwork; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className="shrink-0"
      data-social-icon={network}
    >
      <path d={MARKS[network].path} />
    </svg>
  );
}
