import { describe, expect, it, vi } from "vitest";
import type { Identity } from "@/domain/auth/identity";
import { type AvatarResponsePorts, avatarResponse } from "./avatar-response";

vi.mock("server-only", () => ({}));

const USER = "00000000-0000-4000-8000-000000000001";
const PATH = `${USER}/${"a".repeat(32)}.webp`;
const caller = { userId: USER, aal: "aal1" } as Identity;
const picture = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);

function ports(over: Partial<AvatarResponsePorts> = {}) {
  const download = vi.fn(async (path: string) => (path === PATH ? picture : null));
  const readIdentity = vi.fn(async (_userId: string) => ({
    displayName: "Sam",
    avatarPath: PATH,
    frame: null,
  }));
  return {
    download,
    readIdentity,
    value: {
      identify: async () => caller,
      profiles: { readIdentity },
      avatars: { download },
      ...over,
    } satisfies AvatarResponsePorts,
  };
}

describe("[FR-PRF-02] GET /api/avatar", () => {
  it("answers the caller's own picture as WebP, cached privately for an hour, never sniffed", async () => {
    const { value, readIdentity, download } = ports();
    const response = await avatarResponse(value);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toBe("private, max-age=3600");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(picture);
    expect(readIdentity.mock.calls).toEqual([[USER]]);
    expect(download.mock.calls).toEqual([[PATH]]);
  });

  it("[T-08] answers 404 to a visitor, and reads nothing", async () => {
    const { value, readIdentity, download } = ports({ identify: async () => null });
    const response = await avatarResponse(value);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(readIdentity).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
  });

  it.each([
    ["has no picture", { displayName: "Sam", avatarPath: null, frame: null }],
    ["has a profile that cannot be read", null],
  ])("answers 404 when the learner %s", async (_name, identity) => {
    const { value } = ports({ profiles: { readIdentity: async () => identity } });
    expect((await avatarResponse(value)).status).toBe(404);
  });

  it("answers 404 when the picture cannot be read", async () => {
    const { value } = ports({ avatars: { download: async () => null } });
    expect((await avatarResponse(value)).status).toBe(404);
  });
});
