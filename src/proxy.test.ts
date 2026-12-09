import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AUTH_TIMEOUT_MS } from "@/infrastructure/http/fetch-within";
import { config, proxy, SESSIONLESS_PREFIX } from "./proxy";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function run(url: string, headers: Record<string, string> = {}) {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  return proxy(new NextRequest(url, { headers }));
}

const SUPABASE_URL = "https://project.supabase.test";

/** The icon addresses (src/app) and the social image addresses (public/), docs/spec/14-launch-gaps-plan.md section 1.1. */
const SHARE_FILES = [
  "/favicon.ico",
  "/icon.svg",
  "/apple-icon.png",
  "/opengraph-image.png",
  "/twitter-image.png",
];
const SESSION_COOKIE = "sb-project-auth-token";

function stubSupabaseEnvironment() {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "1x00000000000000000000AA");
}

// NextResponse.next({ request: { headers } }) passes the request headers on
// to the app as `x-middleware-request-<name>`.
const forwarded = (response: Response, name: string) =>
  response.headers.get(`x-middleware-request-${name}`);

describe("proxy", () => {
  it("[FR-ADM-02] sends every admin address, and only those, with private, no-store", async () => {
    for (const path of ["/admin", "/admin/setup", "/admin/verify", "/admin/courses/x"]) {
      expect((await run(`https://heap.test${path}`)).headers.get("cache-control"), path).toBe(
        "private, no-store",
      );
    }
    for (const path of ["/administrator", "/courses", "/sign-in"]) {
      expect((await run(`https://heap.test${path}`)).headers.get("cache-control"), path).toBeNull();
    }
  });

  it("[NFR-SEC-02] sets a policy with this request's nonce on the response and on the request", async () => {
    const response = await run("https://heap.test/courses");
    const policy = response.headers.get("content-security-policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
    expect(nonce).toBeDefined();
    expect(forwarded(response, "content-security-policy")).toBe(policy);
  });

  it("[NFR-SEC-02] [FR-AUTH-06] frames the bot challenge on the sign-in page only", async () => {
    const policy = async (url: string) =>
      (await run(url)).headers.get("content-security-policy") ?? "";
    expect(await policy("https://heap.test/sign-in")).toContain(
      "frame-src https://challenges.cloudflare.com",
    );
    expect(await policy("https://heap.test/sign-in?returnTo=/courses")).toContain("frame-src");
    expect(await policy("https://heap.test/courses")).not.toContain("frame-src");
    expect(await policy("https://heap.test/sign-in/other")).not.toContain("frame-src");
  });

  it("[NFR-SEC-02] gives every request a different nonce", async () => {
    const first = (await run("https://heap.test/")).headers.get("content-security-policy");
    const second = (await run("https://heap.test/")).headers.get("content-security-policy");
    expect(first).not.toBe(second);
  });

  it("[NFR-OBS-01] gives every request an ID, on the response and for the app", async () => {
    const response = await run("https://heap.test/");
    const id = response.headers.get("x-request-id");
    expect(id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(forwarded(response, "x-request-id")).toBe(id);
  });

  it("[NFR-OBS-01] replaces a request ID the client sent", async () => {
    const response = await run("https://heap.test/", { "x-request-id": "client_chosen_id_1234" });
    expect(response.headers.get("x-request-id")).not.toBe("client_chosen_id_1234");
    expect(forwarded(response, "x-request-id")).not.toBe("client_chosen_id_1234");
  });

  it("[NFR-OBS-01] logs the request with its ID and path, without the query string", async () => {
    const write = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const response = await proxy(new NextRequest("https://heap.test/api/health?email=a%40b.test"));
    const entry: unknown = JSON.parse(String(write.mock.calls[0]?.[0]));
    expect(entry).toMatchObject({
      level: "info",
      requestId: response.headers.get("x-request-id"),
      route: "GET /api/health",
      outcome: "request",
    });
    expect(JSON.stringify(entry)).not.toContain("email");
  });

  it("[NFR-PRIV-03] [T-16] logs an email in the path as a parameter, and bounds the line", async () => {
    const write = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await proxy(new NextRequest(`https://heap.test/ada@example.com/${"x".repeat(3000)}`));
    const line = String(write.mock.calls[0]?.[0]);
    expect(line).not.toContain("ada@example.com");
    expect(line).not.toContain("xxx");
    expect(JSON.parse(line)).toMatchObject({ route: "GET /:param/:param" });
  });

  it("[NFR-SEC-02] gives production no unsafe-eval, and upgrades requests over HTTPS only", async () => {
    // Vitest runs with NODE_ENV=test, as a production server runs with production.
    expect(process.env.NODE_ENV).not.toBe("development");
    const secure = (await run("https://heap.test/")).headers.get("content-security-policy") ?? "";
    expect(secure).not.toContain("'unsafe-eval'");
    expect(secure).toContain("upgrade-insecure-requests");
    const plain =
      (await run("http://127.0.0.1:3100/")).headers.get("content-security-policy") ?? "";
    expect(plain).not.toContain("upgrade-insecure-requests");
  });

  it("[NFR-SEC-02] gives the development server unsafe-eval", async () => {
    vi.stubEnv("NODE_ENV", "development");
    expect((await run("http://127.0.0.1:3000/")).headers.get("content-security-policy")).toContain(
      "'unsafe-eval'",
    );
  });

  it("[NFR-SEC-02] names the report endpoint on this origin", async () => {
    const response = await run("https://heap.test/");
    expect(response.headers.get("reporting-endpoints")).toBe(
      'csp="https://heap.test/api/csp-report"',
    );
  });
});

describe("proxy matcher", () => {
  // Next.js's own matcher, not a hand-built regular expression, so the test
  // follows how Next.js compiles the pattern. It assumes next.config.ts sets
  // no basePath, i18n or trailingSlash; e2e/csp.spec.ts checks the policy on
  // the production server.
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

  it("[T-01] leaves the runtime's files alone, so the worker keeps its own policy", () => {
    expect(matches("/_runtime/worker/runtime/worker/python-worker.js")).toBe(false);
    expect(matches("/_runtime/pyodide/314.0.7/pyodide.asm.wasm")).toBe(false);
  });

  it("[NFR-SEC-02] leaves the built files and the image optimizer alone", () => {
    expect(matches("/_next/static/chunks/main.js")).toBe(false);
    expect(matches("/_next/image?url=%2Fa.png&w=64&q=75")).toBe(false);
  });

  it("[NFR-SEC-02] still runs for pages and route handlers", () => {
    expect(matches("/")).toBe(true);
    expect(matches("/dev/runtime")).toBe(true);
    expect(matches("/api/health")).toBe(true);
    expect(matches("/_runtimes")).toBe(true);
    for (const path of ["/admin", "/sign-in", "/courses", "/learn", "/profile"])
      expect(matches(path), path).toBe(true);
  });

  // docs/spec/14-launch-gaps-plan.md section 1.3: the icons now exist, so
  // the title no longer says the address renders the not-found page.
  it("[T-15] [FR-SEO-01] runs for the icons and the social images, so they keep the page policy", () => {
    for (const path of SHARE_FILES) {
      expect(matches(path), path).toBe(true);
      expect(matches(`${path}?x`), path).toBe(true);
    }
  });

  it("[NFR-SEC-02] runs for a path that only starts with an excluded name", () => {
    expect(matches("/favicon.icoX")).toBe(true);
    expect(matches("/faviconXico")).toBe(true);
    expect(matches("/_next/imageX")).toBe(true);
    expect(matches("/_next/image/x")).toBe(true);
    expect(matches("/_next/staticX")).toBe(true);
  });
});

describe("proxy session refresh", () => {
  it("[FR-AUTH-05] a request without a session cookie makes no call to the auth service", async () => {
    stubSupabaseEnvironment();
    const fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchSpy);
    // A browser always says which language it reads; then no locale cookie is
    // written either (next-intl writes one only when the two differ).
    const response = await run("https://heap.test/courses", {
      cookie: "theme=dark; other=1",
      "accept-language": "en",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("[FR-AUTH-05] never passes on a client's own auth-unavailable marker", async () => {
    const response = await run("https://heap.test/courses", { "x-heap-auth-unavailable": "1" });
    expect(forwarded(response, "x-heap-auth-unavailable")).toBeNull();
  });

  it("[FR-AUTH-05] a request with a session cookie asks the auth service, and the page is served", async () => {
    stubSupabaseEnvironment();
    const fetchSpy = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(JSON.stringify({ code: 500 }), { status: 500 })),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const response = await run("https://heap.test/courses", {
      cookie: `${SESSION_COOKIE}=${encodeURIComponent(JSON.stringify(EXPIRED_SESSION))}`,
    });
    expect(fetchSpy).toHaveBeenCalled();
    const firstUrl = String(fetchSpy.mock.calls[0]?.[0]);
    expect(firstUrl.startsWith(SUPABASE_URL)).toBe(true);
    expect(response.headers.get("content-security-policy")).toContain("nonce-");
  });

  it("[FR-AUTH-05] fails open: an auth service that never answers does not hold the page past the timeout", async () => {
    stubSupabaseEnvironment();
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>((_input, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        });
      }),
    );
    const write = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const pending = proxy(
      new NextRequest("https://heap.test/courses", {
        headers: {
          cookie: `${SESSION_COOKIE}=${encodeURIComponent(JSON.stringify(EXPIRED_SESSION))}`,
          "accept-language": "en",
        },
      }),
    );
    await vi.advanceTimersByTimeAsync(AUTH_TIMEOUT_MS + 10);
    const response = await pending;
    expect(response.headers.get("content-security-policy")).toContain("nonce-");
    expect(response.headers.get("set-cookie")).toBeNull();
    const outcomes = write.mock.calls.map(([line]) => JSON.parse(String(line)).outcome as string);
    expect(outcomes).toContain("session-refresh:timed-out");
    expect(forwarded(response, "x-heap-auth-unavailable")).toBe("1");
  });
});

// docs/spec/15-leaderboard-and-frames-plan.md section 2.5: a listed learner's
// picture is the same answer for everyone, so the host's cache may keep it.
describe("proxy for a listed learner's picture", () => {
  const PICTURE = "/api/leaderboard/picture/0123456789abcdef0123456789abcdef";

  it("[FR-LDB-05] [T-29] does no session work and sets no cookie, even with a session and a language cookie", async () => {
    stubSupabaseEnvironment();
    const fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchSpy);
    const response = await run(`https://heap.test${PICTURE}`, {
      cookie: `${SESSION_COOKIE}=${encodeURIComponent(JSON.stringify(EXPIRED_SESSION))}; NEXT_LOCALE=ar`,
      "accept-language": "ar",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("cache-control")).toBeNull();
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(response.headers.get("content-security-policy")).toContain("nonce-");
    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("[FR-LDB-05] passes on its own request headers, never the client's markers", async () => {
    const response = await run(`https://heap.test${PICTURE}`, {
      "x-heap-auth-unavailable": "1",
      "x-next-intl-locale": "ar",
      "x-request-id": "chosen-by-the-client",
    });
    expect(forwarded(response, "x-heap-auth-unavailable")).toBeNull();
    expect(forwarded(response, "x-next-intl-locale")).toBeNull();
    expect(forwarded(response, "x-request-id")).not.toBe("chosen-by-the-client");
    expect(forwarded(response, "content-security-policy")).toContain("nonce-");
  });

  // An empty query (`…?`) is not among these: the request's URL drops it, so
  // it is the canonical address, one more spelling at most (security review 2).
  it.each([
    "/api/leaderboard/picture/0123456789abcdef0123456789abcdef?r=1",
    "/api/leaderboard/picture/%30123456789abcdef0123456789abcdef",
    "/api/leaderboard/picture/0123456789abcdef0123456789abcdef/",
    "/api/leaderboard/picture/0123456789abcdef0123456789abcdef/x",
    "/api/leaderboard/picture/a/b",
    "/api/leaderboard/picture/0123456789ABCDEF0123456789ABCDEF",
  ])(
    "[FR-LDB-05] [T-29] answers %s 404 itself, kept nowhere, with no session work",
    async (path) => {
      stubSupabaseEnvironment();
      const fetchSpy = vi.fn<typeof fetch>();
      vi.stubGlobal("fetch", fetchSpy);
      const response = await run(`https://heap.test${path}`, {
        cookie: `${SESSION_COOKIE}=${encodeURIComponent(JSON.stringify(EXPIRED_SESSION))}`,
      });
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("set-cookie")).toBeNull();
      expect(response.headers.get("x-middleware-next")).toBeNull();
      expect(response.headers.get("content-security-policy")).toContain("nonce-");
      expect(fetchSpy).not.toHaveBeenCalled();
    },
  );

  it("[FR-LDB-05] passes the canonical address on to the route", async () => {
    const response = await run(
      "https://heap.test/api/leaderboard/picture/0123456789abcdef0123456789abcdef",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it.each(["/api/avatar", "/api/leaderboard/picture", "/api/leaderboardpicture/x"])(
    "[FR-AUTH-05] still refreshes the session for %s",
    async (path) => {
      stubSupabaseEnvironment();
      const fetchSpy = vi.fn<typeof fetch>(() =>
        Promise.resolve(new Response(JSON.stringify({ code: 500 }), { status: 500 })),
      );
      vi.stubGlobal("fetch", fetchSpy);
      await run(`https://heap.test${path}`, {
        cookie: `${SESSION_COOKIE}=${encodeURIComponent(JSON.stringify(EXPIRED_SESSION))}`,
      });
      expect(fetchSpy).toHaveBeenCalled();
    },
  );

  // src/features/leaderboard/paths.test.ts pins PICTURE_ROUTE to the same address.
  it("[FR-LDB-05] names the leaderboard's own picture address", () => {
    expect(SESSIONLESS_PREFIX).toBe("/api/leaderboard/picture/");
  });
});

// A session whose access token expired long ago, so getClaims() refreshes it.
const EXPIRED_SESSION = {
  access_token: "a.b.c",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: 1,
  refresh_token: "refresh-token",
  user: { id: "00000000-0000-4000-8000-000000000001" },
};

// Locale routing composed with the proxy (ADR-0035,
// docs/spec/10-redesign-plan.md section 4.1).
describe("proxy locale", () => {
  const rewrite = (response: Response) => response.headers.get("x-middleware-rewrite");

  it("[NFR-I18N-03] [NFR-SEC-02] gives an /ar page both the nonce policy and the Arabic locale", async () => {
    const response = await run("https://heap.test/ar/courses", { "accept-language": "en" });
    const policy = response.headers.get("content-security-policy") ?? "";
    expect(policy).toMatch(/'nonce-[^']+'/);
    expect(forwarded(response, "content-security-policy")).toBe(policy);
    expect(forwarded(response, "x-next-intl-locale")).toBe("ar");
    expect(forwarded(response, "x-request-id")).toBe(response.headers.get("x-request-id"));
  });

  it("[NFR-I18N-03] serves an English address unchanged, from the English locale segment", async () => {
    const response = await run("https://heap.test/courses", { "accept-language": "en" });
    expect(response.status).toBe(200);
    expect(rewrite(response)).toBe("https://heap.test/en/courses");
    expect(forwarded(response, "x-next-intl-locale")).toBe("en");
    expect(forwarded(response, "content-security-policy")).toContain("nonce-");
  });

  it("[NFR-I18N-03] redirects /en addresses to the unprefixed one and records the choice", async () => {
    const response = await run("https://heap.test/en/courses?x=1", {
      "accept-language": "ar",
      "sec-fetch-dest": "document",
    });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://heap.test/courses?x=1");
    expect(response.headers.get("set-cookie")).toContain("NEXT_LOCALE=en");
    expect(response.headers.get("content-security-policy")).toContain("nonce-");
  });

  it("[NFR-I18N-03] takes a learner who chose Arabic from an English address to the Arabic one", async () => {
    const response = await run("https://heap.test/courses", { cookie: "NEXT_LOCALE=ar" });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://heap.test/ar/courses");
  });

  it("[FR-AUTH-05] makes no call to the auth service for a request that only needs a locale redirect", async () => {
    stubSupabaseEnvironment();
    const fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchSpy);
    const response = await run("https://heap.test/en/courses", {
      cookie: `${SESSION_COOKIE}=${encodeURIComponent(JSON.stringify(EXPIRED_SESSION))}`,
    });
    expect(response.status).toBe(307);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("[NFR-I18N-03] keeps the admin area, route handlers and crawler files out of the locale segment", async () => {
    for (const path of ["/admin/courses", "/api/health", "/auth/callback", "/robots.txt"]) {
      const response = await run(`https://heap.test${path}`, { "x-next-intl-locale": "ar" });
      expect(rewrite(response), path).toBeNull();
      expect(response.headers.get("location"), path).toBeNull();
      // A locale the client sent is never passed on.
      expect(forwarded(response, "x-next-intl-locale"), path).toBeNull();
    }
  });

  it("[NFR-SEC-02] [FR-AUTH-06] frames the bot challenge on the Arabic sign-in page too", async () => {
    const response = await run("https://heap.test/ar/sign-in");
    expect(response.headers.get("content-security-policy")).toContain(
      "frame-src https://challenges.cloudflare.com",
    );
  });

  it("[NFR-I18N-03] passes on the address's locale, never one the client sent", async () => {
    const english = await run("https://heap.test/courses", {
      "accept-language": "en",
      "x-next-intl-locale": "ar",
    });
    expect(forwarded(english, "x-next-intl-locale")).toBe("en");
    const arabic = await run("https://heap.test/ar/courses", { "x-next-intl-locale": "en" });
    expect(forwarded(arabic, "x-next-intl-locale")).toBe("ar");
  });

  it("[NFR-SEC-02] serves files in public/ as they are, with the page policy and no locale", async () => {
    for (const path of ["/third-party/google/sign-in-with-google-dark.svg", "/favicon.ico"]) {
      const response = await run(`https://heap.test${path}`, { "accept-language": "ar" });
      expect(rewrite(response), path).toBeNull();
      expect(response.headers.get("location"), path).toBeNull();
      expect(response.headers.get("content-security-policy"), path).toContain("nonce-");
    }
  });

  it("[FR-SEO-01] [NFR-I18N-03] serves the icons and social images unprefixed, never redirected to Arabic", async () => {
    for (const path of SHARE_FILES) {
      for (const headers of [{}, { cookie: "NEXT_LOCALE=ar", "accept-language": "ar" }] as Record<
        string,
        string
      >[]) {
        const response = await run(`https://heap.test${path}`, headers);
        expect(response.status, path).toBe(200);
        expect(rewrite(response), path).toBeNull();
        expect(response.headers.get("location"), path).toBeNull();
        expect(response.headers.get("content-security-policy"), path).toContain("nonce-");
      }
    }
  });

  it("[FR-SEO-01] [NFR-I18N-03] serves nothing new under /ar: an Arabic file address is not rewritten to a page", async () => {
    for (const path of SHARE_FILES) {
      const response = await run(`https://heap.test/ar${path}`, { cookie: "NEXT_LOCALE=ar" });
      expect(rewrite(response), path).toBeNull();
      expect(response.headers.get("location"), path).toBeNull();
    }
  });

  it("[NFR-SEC-02] keeps its own request headers on a path next-intl cannot decode", async () => {
    const response = await run("https://heap.test/%E0%A4%A", {
      "accept-language": "en",
      "x-heap-auth-unavailable": "1",
      "x-request-id": "from-the-client",
    });
    expect(forwarded(response, "content-security-policy")).toContain("nonce-");
    expect(forwarded(response, "x-request-id")).toBe(response.headers.get("x-request-id"));
    expect(forwarded(response, "x-heap-auth-unavailable")).toBeNull();
    expect(forwarded(response, "x-next-intl-locale")).toBeNull();
  });

  it("[NFR-SEC-02] sends no alternate-language Link header built from forwarded hosts", async () => {
    const response = await run("https://heap.test/courses", {
      "accept-language": "en",
      "x-forwarded-host": "evil.example",
      "x-forwarded-proto": "https",
    });
    expect(response.headers.get("link")).toBeNull();
  });

  // next-intl's locale detection, kept on purpose (WP-10.1 decision): the
  // address decides, then the cookie, then the browser's languages.
  it("[NFR-I18N-03] takes a browser that asks for Arabic from an English address to the Arabic page on its first visit", async () => {
    const response = await run("https://heap.test/courses", { "accept-language": "ar,en;q=0.5" });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://heap.test/ar/courses");
  });

  it("[NFR-I18N-03] serves English to a request that names no language, and records English", async () => {
    const response = await run("https://heap.test/courses");
    expect(response.status).toBe(200);
    expect(forwarded(response, "x-next-intl-locale")).toBe("en");
    expect(response.headers.get("set-cookie")).toMatch(/^NEXT_LOCALE=en;.*Max-Age=31536000/);
  });
});
