import { describe, expect, it, vi } from "vitest";

// The route handler (docs/spec/15-leaderboard-and-frames-plan.md section
// 2.5): a second check behind src/proxy.ts, which answers every other spelling
// of the address before routing. Next.js may rebuild the URL a handler sees
// from the decoded key, so the proxy is the control and this the backstop.

vi.mock("server-only", () => ({}));
const asked = vi.hoisted(() => [] as string[]);
vi.mock("@/content", () => ({
  listedPicture: (key: string) => {
    asked.push(key);
    return Promise.resolve(new Uint8Array([0x52, 0x49, 0x46, 0x46]));
  },
}));

const { GET } = await import("./route");

const PICTURE = "0123456789abcdef0123456789abcdef";
const call = (url: string) => GET(new Request(url), { params: Promise.resolve({ name: PICTURE }) });

describe("[FR-LDB-05] [T-29] GET /api/leaderboard/picture/[name]", () => {
  it("[FR-LDB-05] serves the canonical address", async () => {
    asked.length = 0;
    expect((await call(`https://heap.test/api/leaderboard/picture/${PICTURE}`)).status).toBe(200);
    expect(asked).toEqual([PICTURE]);
  });

  it.each([
    `https://heap.test/api/leaderboard/picture/%30${PICTURE.slice(1)}`,
    `https://heap.test/api/leaderboard/picture/${PICTURE}?r=1`,
  ])("[T-29] answers 404 to %s, though the router decodes the same key", async (url) => {
    asked.length = 0;
    const response = await call(url);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(asked).toEqual([]);
  });
});
