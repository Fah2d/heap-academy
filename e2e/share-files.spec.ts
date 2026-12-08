import { expect, test } from "@playwright/test";

// The icons and the social images on the production build
// (docs/spec/14-launch-gaps-plan.md sections 1.1 and 1.3; FR-SEO-01): each
// address answers 200 with its image type and no redirect, with and without
// the Arabic language cookie, keeps the page policy, and nothing new answers
// under /ar.

const FILES = [
  { path: "/favicon.ico", type: "image/x-icon" },
  { path: "/icon.svg", type: "image/svg+xml" },
  { path: "/apple-icon.png", type: "image/png" },
  { path: "/opengraph-image.png", type: "image/png" },
  { path: "/twitter-image.png", type: "image/png" },
] as const;

for (const { path, type } of FILES) {
  test(`[FR-SEO-01] ${path} answers 200 as ${type}, with or without the Arabic cookie`, async ({
    request,
  }) => {
    for (const headers of [{}, { cookie: "NEXT_LOCALE=ar", "accept-language": "ar" }]) {
      const response = await request.get(path, { headers, maxRedirects: 0 });
      const label = `${path} ${JSON.stringify(headers)}`;
      expect(response.status(), label).toBe(200);
      expect(response.headers()["content-type"], label).toBe(type);
      expect(response.headers()["content-security-policy"], label).toMatch(/'nonce-[^']+'/);
      expect(response.headers()["x-content-type-options"], label).toBe("nosniff");
      expect((await response.body()).byteLength, label).toBeGreaterThan(0);
    }
  });

  test(`[FR-SEO-01] /ar${path} serves nothing new`, async ({ request }) => {
    const response = await request.get(`/ar${path}`, { maxRedirects: 0 });
    expect(response.status()).toBe(404);
    expect(response.headers()["content-type"]).toMatch(/^text\/html/);
  });
}
