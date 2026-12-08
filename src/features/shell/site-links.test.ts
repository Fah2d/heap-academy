import { describe, expect, it } from "vitest";
import { galleryLinks, LINK_GALLERY, LINK_GALLERY_STATES } from "./gallery-links";
import { SITE_LINK_ORDER, SITE_LINKS, type SiteLinks, setLinks } from "./site-links";

// The hosts a link out may go to (docs/spec/14-launch-gaps-plan.md section
// 3.1). Adding a host is a change to this list, in the same pull request, by
// the owner's word.
const ALLOWED_HOSTS = [
  "www.youtube.com",
  "www.tiktok.com",
  "www.instagram.com",
  "www.skool.com",
  "join.heapacademy.dev",
];

/** Why an address may not be a link out, or undefined when it may. */
function refusal(address: string): string | undefined {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return "not an address";
  }
  if (url.protocol !== "https:") return "not https";
  if (url.username !== "" || url.password !== "") return "carries credentials";
  if (!ALLOWED_HOSTS.includes(url.hostname) || url.port !== "") return "host off the list";
  return undefined;
}

const NONE: SiteLinks = { community: null, youtube: null, tiktok: null, instagram: null };

describe("the links out", () => {
  it("[FR-SYS-03] holds every address that is set to https and to the allowed hosts", () => {
    for (const key of SITE_LINK_ORDER) {
      const address = SITE_LINKS[key];
      if (address !== null) expect(refusal(address), `${key}: ${address}`).toBeUndefined();
    }
  });

  it("[FR-SYS-03] has the plan's social addresses and no community address yet", () => {
    // Plan section 3.1; the community address waits for the owner (section 4, O-2).
    expect(SITE_LINKS).toEqual({
      community: null,
      youtube: "https://www.youtube.com/@heap_dev",
      tiktok: "https://www.tiktok.com/@heap.dev",
      instagram: "https://www.instagram.com/heap.dev",
    });
  });

  it("[FR-SYS-03] refuses an http address", () => {
    expect(refusal("http://www.youtube.com/@heap_dev")).toBe("not https");
  });

  it("[FR-SYS-03] refuses a host off the list, however close its name", () => {
    expect(refusal("https://youtube.com/@heap_dev")).toBe("host off the list");
    expect(refusal("https://www.youtube.com.example.test/@heap_dev")).toBe("host off the list");
    expect(refusal("https://www.youtube.com:8443/@heap_dev")).toBe("host off the list");
  });

  it("[FR-SYS-03] refuses an address with credentials, and text that is not an address", () => {
    expect(refusal("https://user@www.youtube.com/@heap_dev")).toBe("carries credentials");
    expect(refusal("www.youtube.com/@heap_dev")).toBe("not an address");
  });

  it("[FR-SYS-03] accepts the community hosts the plan names", () => {
    expect(refusal("https://www.skool.com/heap")).toBeUndefined();
    expect(refusal("https://join.heapacademy.dev/")).toBeUndefined();
  });
});

describe("the links that are set", () => {
  it("[FR-SYS-03] lists the destinations that are set, community first, then the social ones", () => {
    expect(
      setLinks({ ...SITE_LINKS, community: "https://join.heapacademy.dev/" }).map(
        (link) => link.key,
      ),
    ).toEqual(["community", "youtube", "tiktok", "instagram"]);
  });

  it("[FR-SYS-03] leaves out a destination that is not set", () => {
    expect(setLinks(SITE_LINKS)).toEqual([
      { key: "youtube", href: "https://www.youtube.com/@heap_dev" },
      { key: "tiktok", href: "https://www.tiktok.com/@heap.dev" },
      { key: "instagram", href: "https://www.instagram.com/heap.dev" },
    ]);
    expect(setLinks(NONE)).toEqual([]);
  });

  it("[FR-SYS-03] keeps to the order it is given", () => {
    expect(
      setLinks(
        {
          ...NONE,
          community: "https://join.heapacademy.dev/",
          tiktok: "https://www.tiktok.com/@heap.dev",
        },
        ["tiktok"],
      ),
    ).toEqual([{ key: "tiktok", href: "https://www.tiktok.com/@heap.dev" }]);
  });
});

describe("the links gallery's links", () => {
  it("[FR-SYS-03] holds the gallery's addresses to https and to the allowed hosts too", () => {
    for (const state of LINK_GALLERY_STATES) {
      for (const key of SITE_LINK_ORDER) {
        const address = LINK_GALLERY[state][key];
        if (address !== null) expect(refusal(address), `${state} ${key}`).toBeUndefined();
      }
    }
  });

  it("[FR-SYS-03] has every link, none, and the community alone", () => {
    expect(setLinks(LINK_GALLERY.all).map((link) => link.key)).toEqual(SITE_LINK_ORDER);
    expect(setLinks(LINK_GALLERY.none)).toEqual([]);
    expect(setLinks(LINK_GALLERY.community).map((link) => link.key)).toEqual(["community"]);
  });

  it("[FR-SYS-03] answers a state's links by its name, and nothing for any other text", () => {
    expect(galleryLinks("none")).toBe(LINK_GALLERY.none);
    expect(galleryLinks("everything")).toBeUndefined();
    expect(galleryLinks(undefined)).toBeUndefined();
  });
});
