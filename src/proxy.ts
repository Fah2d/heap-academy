import { createServerClient } from "@supabase/ssr";
import createIntlMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { AUTH_UNAVAILABLE_HEADER, refreshSession } from "@/infrastructure/auth/session-refresh";
import { parsePublicEnvironment } from "@/infrastructure/env/schema";
import { AUTH_TIMEOUT_MS, fetchWithin } from "@/infrastructure/http/fetch-within";
import {
  createRequestId,
  REQUEST_ID_HEADER,
  type RequestId,
} from "@/infrastructure/http/request-id";
import {
  contentSecurityPolicy,
  createNonce,
  isAdminPath,
  reportingEndpoints,
  SIGN_IN_PATH,
} from "@/infrastructure/http/security-headers";
import { log } from "@/infrastructure/logging/logger";
import { logRoute } from "@/infrastructure/logging/route";
import { isLocalizedPath, pathWithoutLocale, routing } from "@/messages/routing";

const resolveLocale = createIntlMiddleware(routing);

// The header next-intl reads the request's locale from. Only this proxy sets
// it: a value the client sent never reaches a page outside the locale segment.
const LOCALE_HEADER = "x-next-intl-locale";
// How a proxy response tells Next.js which request headers it replaces.
const OVERRIDE_HEADERS = "x-middleware-override-headers";

// Runs before every page and route handler (docs/spec/02-architecture.md
// sections 11.1 and 12). Its only network work is the session refresh, for a
// request that carries a session cookie, and that never holds a page longer
// than AUTH_TIMEOUT_MS (07-operations.md section 10).
//
// The script policy carries a fresh nonce per request (ADR-0028). Next.js
// reads the nonce from the policy on the request and puts it on its own
// scripts, which is why the policy is set on the request as well as on the
// response. The request ID replaces any value the client sent (NFR-OBS-01).
//
// Locale (ADR-0035, docs/spec/10-redesign-plan.md section 4.1): for a
// localized address next-intl decides the locale and either redirects (the
// /en prefix, or a remembered Arabic choice on an unprefixed address) or
// rewrites to the locale segment. A redirect is answered straight away with
// no session work. Otherwise the session is refreshed and next-intl runs again
// on the request this proxy built, so its rewrite carries the policy, the
// request ID and the refreshed cookies to the page. It is pure and cheap.
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const started = performance.now();
  const nonce = createNonce();
  const requestId = createRequestId();
  const policy = contentSecurityPolicy({
    nonce,
    development: process.env.NODE_ENV === "development",
    secure: request.nextUrl.protocol === "https:",
    signInPage: pathWithoutLocale(request.nextUrl.pathname) === SIGN_IN_PATH,
  });
  const localized = isLocalizedPath(request.nextUrl.pathname);

  // A listed learner's picture: only the canonical address reaches the
  // route, with no session work; any other address under the prefix is
  // answered 404 here, kept nowhere.
  if (request.nextUrl.pathname.startsWith(SESSIONLESS_PREFIX)) {
    if (!isCanonicalPicture(request)) {
      return finish(
        new NextResponse(null, {
          status: 404,
          headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
        }),
        { request, policy, requestId, started, refresh: undefined },
      );
    }
    return finish(
      NextResponse.next({ request: { headers: ownHeaders(request, requestId, policy) } }),
      {
        request,
        policy,
        requestId,
        started,
        refresh: undefined,
      },
    );
  }

  if (localized) {
    const decision = resolveLocale(request);
    if (decision.headers.has("location")) {
      return finish(decision, { request, policy, requestId, started, refresh: undefined });
    }
  }

  const refresh = await refreshSession(request.cookies.getAll(), {
    createClient: (cookies) => {
      const environment = parsePublicEnvironment(process.env);
      return createServerClient(
        environment.NEXT_PUBLIC_SUPABASE_URL,
        environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        {
          cookies,
          global: { fetch: fetchWithin(AUTH_TIMEOUT_MS) },
        },
      );
    },
    timeoutMs: AUTH_TIMEOUT_MS,
  });
  // The page reads the refreshed token from the request's cookies.
  for (const { name, value } of refresh.cookies) request.cookies.set(name, value);

  const requestHeaders = ownHeaders(request, requestId, policy);
  if (refresh.status === "timed-out" || refresh.status === "failed") {
    requestHeaders.set(AUTH_UNAVAILABLE_HEADER, "1");
  }

  const passOn = () => NextResponse.next({ request: { headers: requestHeaders } });
  const located = localized
    ? resolveLocale(
        new NextRequest(request.url, { headers: requestHeaders, method: request.method }),
      )
    : passOn();
  // next-intl answers a path it cannot decode with a bare `next()` that
  // carries no request headers; the page would then get the client's own.
  // Only a response that passes this proxy's headers on is kept (WP-10.1
  // security review, minor 1).
  const response = located.headers.has(OVERRIDE_HEADERS) ? located : passOn();
  for (const { name, value, options } of refresh.cookies) {
    response.cookies.set(name, value, options);
  }
  // The provider asks for `cache-control: private, no-store` with new
  // cookies, so no shared cache keeps one visitor's session.
  for (const [name, value] of Object.entries(refresh.headers)) response.headers.set(name, value);
  return finish(response, { request, policy, requestId, started, refresh: refresh.status });
}

/**
 * The request's headers as the app reads them: this request's ID and policy,
 * and never the client's own auth-unavailable marker or locale. next-intl
 * sets the locale again for a localized address.
 */
function ownHeaders(request: NextRequest, requestId: RequestId, policy: string): Headers {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_ID_HEADER, requestId);
  requestHeaders.set("content-security-policy", policy);
  requestHeaders.delete(AUTH_UNAVAILABLE_HEADER);
  requestHeaders.delete(LOCALE_HEADER);
  return requestHeaders;
}

/**
 * The address everyone gets the same answer from: a listed learner's picture,
 * the prefix and one 32-hex key, nothing more
 * (docs/spec/15-leaderboard-and-frames-plan.md section 2.5). No session work
 * and no cookie, or the host's cache would not keep the answer. The check is
 * on the address as this proxy receives it, before routing: Next.js
 * rebuilds the URL a route handler sees from the decoded key and drops an
 * empty query, so a query string or a percent escape (`%30` for `0`) would
 * otherwise reach the route as the canonical address, each a new entry in the
 * host's cache (WP-15.2 code review 2). Two spellings are tidied before this
 * proxy runs, so it cannot refuse them: an empty query (`…?`) and dot
 * segments (`/x/../`); whether the host's cache keys them apart is the host's
 * question (security review 3). Any other address under the prefix is 404,
 * so no page renders there with an unrefreshed session (code review 1). The
 * leaderboard's PICTURE_ROUTE is the same address (proxy.test.ts and
 * src/features/leaderboard/paths.test.ts pin both).
 */
export const SESSIONLESS_PREFIX = "/api/leaderboard/picture/";
const CANONICAL_PICTURE = new RegExp(`^${SESSIONLESS_PREFIX}[0-9a-f]{32}$`);

function isCanonicalPicture(request: NextRequest): boolean {
  // The path and query as received: everything after the origin.
  return CANONICAL_PICTURE.test(request.url.slice(request.nextUrl.origin.length));
}

/** The headers every answer carries, and the request's log lines. */
function finish(
  response: NextResponse,
  {
    request,
    policy,
    requestId,
    started,
    refresh,
  }: {
    request: NextRequest;
    policy: string;
    requestId: RequestId;
    started: number;
    refresh: Awaited<ReturnType<typeof refreshSession>>["status"] | undefined;
  },
): NextResponse {
  if (isAdminPath(request.nextUrl.pathname)) {
    response.headers.set("cache-control", "private, no-store");
  }
  response.headers.set("content-security-policy", policy);
  response.headers.set("reporting-endpoints", reportingEndpoints(request.nextUrl.origin));
  response.headers.set(REQUEST_ID_HEADER, requestId);

  const route = logRoute(request.method, request.nextUrl.pathname);
  log({ level: "info", requestId, route, outcome: "request" });
  if (refresh !== undefined && refresh !== "no-session" && refresh !== "checked") {
    log({
      level: "warn",
      requestId,
      route,
      outcome: `session-refresh:${refresh}`,
      durationMs: Math.round(performance.now() - started),
    });
  }
  return response;
}

export const config = {
  // Built files under _next/static are immutable and run no code of ours;
  // next.config.ts gives them the static security headers. The runtime's
  // files under _runtime are static too, and the worker script there carries
  // its own policy, which the page policy must not replace. Each exclusion
  // ends at a slash or at the end of the path, so a path that only starts
  // with one of these names (/_next/imageX) still gets the page policy.
  // The icons in src/app (/favicon.ico, /icon.svg, /apple-icon.png) and the
  // social images in public/ (/opengraph-image.png, /twitter-image.png) are
  // not excluded: they keep the page policy, which matters for an SVG opened on
  // its own. Their last segment has a dot, so they get no locale work and no
  // redirect, whatever the language cookie says (isLocalizedPath;
  // docs/spec/14-launch-gaps-plan.md section 1.3).
  matcher: ["/((?!_next/static/|_next/image$|_runtime/).*)"],
};
