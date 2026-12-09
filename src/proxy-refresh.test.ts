import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

// The proxy's handoff of a refreshed session to the page, through next-intl's
// locale routing (WP-10.1 security review, minor 3). The refresh itself is
// tested in src/infrastructure/auth/session-refresh.test.ts; here it is
// replaced by one that rewrites the session cookie, so this file checks only
// what the proxy does with the result.

const REFRESHED = { name: "sb-project-auth-token", value: "refreshed", options: { path: "/" } };

vi.mock(import("@/infrastructure/auth/session-refresh"), async (original) => ({
  ...(await original()),
  refreshSession: () =>
    Promise.resolve({
      status: "checked",
      cookies: [REFRESHED],
      headers: { "cache-control": "private, no-store" },
    }),
}));

const { proxy } = await import("./proxy");

const forwarded = (response: Response, name: string) =>
  response.headers.get(`x-middleware-request-${name}`);

describe("proxy session handoff", () => {
  it("[FR-AUTH-05] hands the page the refreshed session cookie, in both locales", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    for (const path of ["/courses", "/ar/courses"]) {
      const response = await proxy(
        new NextRequest(`https://heap.test${path}`, {
          headers: { "accept-language": "en", cookie: "sb-project-auth-token=stale; theme=dark" },
        }),
      );
      expect(forwarded(response, "cookie"), path).toBe(
        "sb-project-auth-token=refreshed; theme=dark",
      );
      expect(response.headers.get("set-cookie"), path).toContain("sb-project-auth-token=refreshed");
      expect(response.headers.get("cache-control"), path).toBe("private, no-store");
    }
  });

  // docs/spec/15-leaderboard-and-frames-plan.md section 2.5: even when a
  // refresh would write the session cookie, a listed learner's picture is
  // answered without it, so the host's cache can keep it.
  it("[FR-LDB-05] [T-25] hands a listed learner's picture no cookie and no private cache header", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const response = await proxy(
      new NextRequest(
        "https://heap.test/api/leaderboard/picture/0123456789abcdef0123456789abcdef",
        {
          headers: { cookie: "sb-project-auth-token=stale; theme=dark" },
        },
      ),
    );
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("cache-control")).toBeNull();
    expect(forwarded(response, "cookie")).toBe("sb-project-auth-token=stale; theme=dark");
  });
});
