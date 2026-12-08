import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { icoFromPng, pngSize, SOCIAL_LIMIT_BYTES } from "../../scripts/capture-brand-images.mjs";

// The icons and the social preview image (docs/spec/14-launch-gaps-plan.md
// section 1.1). The PNG and ICO files are photographs of /dev/share
// (scripts/capture-brand-images.mjs); icon.svg is the header's mark written
// by hand, so this holds it to the tokens the header draws the mark with.

// The size every public page's metadata names (indexing.test.ts).
const SHARE_IMAGE = { width: 1200, height: 630 };

const read = (path: string) => new Uint8Array(readFileSync(new URL(path, import.meta.url)));
const text = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

/** A custom property's value as tokens.css declares it, the first time. */
function token(name: string): string {
  const match = new RegExp(`${name}:\\s*([^;]+);`).exec(text("../ui/tokens.css"));
  if (match?.[1] === undefined) throw new Error(`tokens.css declares no ${name}`);
  return match[1].trim();
}

describe("[FR-SEO-01] the site's icons", () => {
  it("icon.svg is the header's mark: the accent colour, square, with the header's corner ratio", () => {
    const svg = text("./icon.svg");
    const attribute = (name: string) => new RegExp(`<rect[^>]*\\s${name}="([^"]+)"`).exec(svg)?.[1];
    expect(svg).toMatch(/viewBox="0 0 32 32"/);
    expect(attribute("width")).toBe("32");
    expect(attribute("height")).toBe("32");
    expect(attribute("fill")?.toLowerCase()).toBe(token("--accent").toLowerCase());
    // The header draws a 1rem square with --radius-chip corners: 0.25 of its side.
    const ratio = parseFloat(token("--radius-chip")) / parseFloat(token("--spacing-icon"));
    expect(Number(attribute("rx")) / 32).toBe(ratio);
    // Nothing but the one shape, with only these attributes: no script, no
    // event handler, no link, no style (WP-14.1 security review, MINOR 2).
    expect(svg.match(/<[a-z]+/g)).toEqual(["<svg", "<rect"]);
    expect([...svg.matchAll(/\s([a-zA-Z:-]+)="/g)].map((match) => match[1])).toEqual([
      "xmlns",
      "viewBox",
      "width",
      "height",
      "rx",
      "fill",
    ]);
  });

  it("favicon.ico holds one 32 by 32 PNG entry", () => {
    const ico = read("./favicon.ico");
    const view = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);
    expect(view.getUint16(2, true)).toBe(1);
    expect(view.getUint16(4, true)).toBe(1);
    expect([ico[6], ico[7]]).toEqual([32, 32]);
    const length = view.getUint32(14, true);
    const offset = view.getUint32(18, true);
    expect(offset + length).toBe(ico.byteLength);
    expect(pngSize(ico.subarray(offset))).toEqual({ width: 32, height: 32 });
  });

  it("apple-icon.png is 180 by 180", () => {
    expect(pngSize(read("./apple-icon.png"))).toEqual({ width: 180, height: 180 });
  });
});

describe("[FR-SEO-01] the social preview image", () => {
  it.each(["opengraph-image.png", "twitter-image.png"])(
    "public/%s is the size the metadata names, under 300 KB",
    (name) => {
      const png = read(`../../public/${name}`);
      expect(pngSize(png)).toEqual({ width: SHARE_IMAGE.width, height: SHARE_IMAGE.height });
      expect(png.byteLength).toBeLessThanOrEqual(SOCIAL_LIMIT_BYTES);
    },
  );

  it("is one image under both names", () => {
    expect(read("../../public/twitter-image.png")).toEqual(
      read("../../public/opengraph-image.png"),
    );
  });
});

describe("[FR-SEO-01] the ICO writer of the capture script", () => {
  const png = read("./apple-icon.png");

  it("writes a 6-byte header and one 16-byte entry before the PNG, unchanged", () => {
    const ico = icoFromPng(png);
    expect(ico.byteLength).toBe(22 + png.byteLength);
    expect(ico.subarray(22)).toEqual(png);
    expect([ico[6], ico[7]]).toEqual([180, 180]);
  });

  it("refuses an image an ICO entry cannot hold, and a file that is not a PNG", () => {
    const large = png.slice();
    new DataView(large.buffer).setUint32(16, 512);
    expect(() => icoFromPng(large)).toThrow("256");
    expect(() => pngSize(new Uint8Array(32))).toThrow("not a PNG");
  });
});
