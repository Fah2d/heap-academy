// The page frame every route shares: fonts, the skip link, header and footer,
// the not-found, error and legal pages, the development-only primitive gallery
// and browser error trigger, and the reporter that sends a browser error to
// /api/client-error, which the workspace gives the runtime, and the one
// source of the links out (docs/spec/14-launch-gaps-plan.md section 3.1).
export { reportClientError } from "./client/report-client-error";
export { BrowserErrorTrigger } from "./components/browser-error-trigger";
export { ErrorView, errorReference } from "./components/error-view";
export { GlobalErrorBody } from "./components/global-error-body";
export { LanguageSwitchLink } from "./components/language-switch-link";
export { LegalPage } from "./components/legal-page";
export { NotFoundView } from "./components/not-found-view";
export { PrimitiveGallery } from "./components/primitive-gallery";
export { SiteFooter } from "./components/site-footer";
export { LessonBar, SiteBar, SiteShell } from "./components/site-shell";
export { fontVariables } from "./fonts";
export { galleryLinks, LINK_GALLERY_STATES, type LinkGalleryState } from "./gallery-links";
export {
  SITE_LINKS,
  SOCIAL_LINK_ORDER,
  type SiteLinkKey,
  type SiteLinks,
  setLinks,
} from "./site-links";
