// The `route` field of a log line (NFR-PRIV-03, T-16). The path a client
// sends is free text: `/ada@example.com` is a valid request. So a path is
// logged as a pattern: a segment is kept only when it is one of the app's own
// route segments, and every other segment becomes `:param`. The method is
// kept only when it is a standard one. Nothing the client chose verbatim can
// reach a log line through this field.

export type LogRoute = string & { readonly __brand: "LogRoute" };

const METHODS: ReadonlySet<string> = new Set([
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
]);

/**
 * Every literal segment of a route under `src/app`. A route segment missing
 * here is logged as `:param`, which loses detail but never leaks; a test
 * checks the list against the folders. `dev`, `primitives` and `error` are
 * WP-1.4's development routes; `catalog` is WP-5.1's; `privacy` and `terms`
 * are WP-6.3's legal pages; `learners` is the dashboard's Learners page (WP-10.4);
 * `avatar` is the learner's own picture (WP-12.1); `links` is the links-out
 * development gallery (WP-14.3); `leaderboard` is the leaderboard page, its
 * development gallery, and with `picture` its pictures' address (WP-15.2).
 */
export const ROUTE_SEGMENTS: ReadonlySet<string> = new Set([
  "api",
  "avatar",
  "client-error",
  "auth",
  "callback",
  "sign-in",
  "profile",
  "admin",
  "setup",
  "verify",
  "courses",
  "learn",
  "new",
  "lessons",
  "preview",
  "csp-report",
  "health",
  "dev",
  "runtime",
  "primitives",
  "workspace",
  "validation",
  "error",
  "catalog",
  "privacy",
  "terms",
  "learners",
  "share",
  "links",
  "leaderboard",
  "picture",
  "frames",
]);

/** Segments past this many are folded into one `*`, so a line stays short. */
export const MAX_ROUTE_SEGMENTS = 6;

/** The method and the path's pattern, with no query string: `GET /api/health`, `GET /:param`. */
export function logRoute(method: string, pathname: string): LogRoute {
  const verb = METHODS.has(method) ? method : "OTHER";
  const segments = pathname.split("/").filter((segment) => segment !== "");
  const shown = segments
    .slice(0, MAX_ROUTE_SEGMENTS)
    .map((segment) => (ROUTE_SEGMENTS.has(segment) ? segment : ":param"));
  if (segments.length > MAX_ROUTE_SEGMENTS) shown.push("*");
  return `${verb} /${shown.join("/")}` as LogRoute;
}

/**
 * The `route` field for a read of public content, which runs inside the data
 * cache with no request: `GET /content/published-course`.
 */
export function contentLogRoute(
  query: "published-courses" | "published-course" | "published-lesson" | "leaderboard",
): LogRoute {
  return `GET /content/${query}` as LogRoute;
}

const ACTION_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/**
 * The `route` field for a server action: `POST /actions/request-email-code`.
 * Server actions are POST requests to a page's address, which says nothing
 * about the action; the name comes from the code, never from the client.
 */
export function actionLogRoute(name: string): LogRoute {
  return `POST /actions/${ACTION_NAME.test(name) ? name : ":param"}` as LogRoute;
}
