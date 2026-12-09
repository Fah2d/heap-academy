import { describe, expect, it, vi } from "vitest";
import { pictureResponse } from "./picture-response";

// docs/spec/15-leaderboard-and-frames-plan.md section 2.5: the headers of a
// listed learner's picture, and 404 kept nowhere for anything else.

vi.mock("server-only", () => ({}));

const NAME = "0123456789abcdef0123456789abcdef";
const ADDRESS = `/api/leaderboard/picture/${NAME}`;
const picture = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);

describe("[FR-LDB-05] GET /api/leaderboard/picture/<key>", () => {
  it("[FR-LDB-05] [T-29] answers a listed picture as WebP, never sniffed, kept by the host's cache for an hour", async () => {
    const asked: string[] = [];
    const response = await pictureResponse(NAME, ADDRESS, {
      picture: async (name) => {
        asked.push(name);
        return picture;
      },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("public, max-age=3600, s-maxage=3600");
    expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(picture);
    expect(asked).toEqual([NAME]);
  });

  it("[T-28] answers 404 with no-store when no listed learner has that picture", async () => {
    const response = await pictureResponse(NAME, ADDRESS, { picture: async () => null });
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-type")).toBeNull();
    expect(await response.text()).toBe("");
  });

  it.each([
    ["a query string", `${ADDRESS}?r=1`],
    ["an empty query", `${ADDRESS}?`],
    ["a fragment", `${ADDRESS}#x`],
    ["a percent escape", `/api/leaderboard/picture/%30${NAME.slice(1)}`],
    ["an escaped slash", `/api/leaderboard%2Fpicture/${NAME}`],
    ["a trailing slash", `${ADDRESS}/`],
  ])("[T-29] answers 404 with no-store to %s, and reads nothing", async (_, address) => {
    const asked: string[] = [];
    const response = await pictureResponse(NAME, address, {
      picture: async (key) => {
        asked.push(key);
        return picture;
      },
    });
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(asked).toEqual([]);
  });
});
