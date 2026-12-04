import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// The current page's path without its locale prefix ("/ar/courses" is
// "/courses"), for marking the current link. Links themselves are built with
// `localizedPath` (routing.ts).
export const { usePathname } = createNavigation(routing);
