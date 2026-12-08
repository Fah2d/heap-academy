import { galleryLinks, LINK_GALLERY_STATES } from "@/features/shell";
import { linksGallery as m } from "@/messages/gallery";
import { Link } from "@/ui";
import { ROWS } from "./catalog-state-gallery";
import { HomeView } from "./home-page";

export const LINKS_GALLERY_PATH = "/dev/links";

/**
 * Development only (src/app/dev/links/page.dev.tsx): the home page with the
 * links out set as `?links=` names, `all`, `none` or `community`, so the e2e
 * links-out journey can check and photograph the closing section, and the
 * footer slot of this address draws the footer with the same links
 * (docs/spec/14-launch-gaps-plan.md section 5). With no state, the list of
 * states.
 */
export function LinksGallery({ state }: { state?: string | undefined }) {
  const links = galleryLinks(state);
  // The editor takes the nonce from the document's own scripts, which
  // Next.js always marks, so this page passes no request nonce.
  if (links !== undefined) return <HomeView courses={ROWS} nonce="" links={links} />;
  return (
    <div className="mx-auto flex max-inline-page flex-col gap-5 px-gutter py-7">
      <h1 className="text-xl font-semibold text-text">{m.title}</h1>
      <p className="max-inline-prose text-base text-text-muted">{m.intro}</p>
      <ul className="flex flex-col gap-1">
        {LINK_GALLERY_STATES.map((name) => (
          <li key={name}>
            <Link href={`${LINKS_GALLERY_PATH}?links=${name}`} variant="standalone">
              {m.states[name]}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
