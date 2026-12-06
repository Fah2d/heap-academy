import { SiteFooter } from "@/features/shell";

// Every address but the home page and the workspace (FR-SYS-03). A page here,
// not only a default, so a move inside the app from the workspace, which has
// no footer, puts the footer back, as `@bar` does for the header.
export default function SiteFooterSlot() {
  return <SiteFooter />;
}
