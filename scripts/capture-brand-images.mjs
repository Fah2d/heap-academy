#!/usr/bin/env node
// Photographs the social preview image and the icons that /dev/share draws
// with the tokens and the site's fonts (docs/spec/14-launch-gaps-plan.md
// sections 1.1 and 1.2). The icons go to src/app, where Next.js serves and
// links them by its file conventions. The social image goes to public/, and
// each public page's metadata names it with its alt text
// (src/features/catalog/server/metadata.ts): as a src/app file convention,
// Next.js 16.5's build left out its alt text and added it to the pages that
// are not indexed (WP-14.1 description). Run by hand after a change to the
// mark, the tokens, the fonts, or the home page's heading or lede; commit
// what it writes. It is not part of the build or of `pnpm verify`.
//
// Usage: start the development server (`pnpm dev`), then
//   node scripts/capture-brand-images.mjs [base address]
// The base address defaults to http://127.0.0.1:3000.
//
// icon.svg is not written here: it is the mark itself, written by hand, and
// src/app/share-images.test.ts holds it to the token values.

const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const APP = fileURLToPath(new URL("../src/app/", import.meta.url));

/** The platforms read a preview image of up to a few megabytes; the plan holds it far lower. */
export const SOCIAL_LIMIT_BYTES = 300 * 1024;

/**
 * The width and height a PNG file declares in its header chunk.
 *
 * @param {Uint8Array} png
 * @returns {{ width: number, height: number }}
 */
export function pngSize(png) {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.byteLength < 24 || signature.some((byte, at) => png[at] !== byte)) {
    throw new Error("not a PNG file");
  }
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/**
 * An ICO file with one entry that holds the PNG as it is, which every
 * current browser reads. The header and the directory entry are written by
 * hand: 6 bytes, then 16, then the image.
 *
 * @param {Uint8Array} png
 * @returns {Uint8Array}
 */
export function icoFromPng(png) {
  const { width, height } = pngSize(png);
  if (width > 256 || height > 256) throw new Error("an ICO entry is at most 256 by 256");
  const out = new Uint8Array(6 + 16 + png.byteLength);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type: icon
  view.setUint16(4, 1, true); // one image
  out[6] = width === 256 ? 0 : width;
  out[7] = height === 256 ? 0 : height;
  out[8] = 0; // no palette
  out[9] = 0; // reserved
  view.setUint16(10, 1, true); // colour planes
  view.setUint16(12, 32, true); // bits per pixel
  view.setUint32(14, png.byteLength, true);
  view.setUint32(18, 22, true); // the image starts after the header and the entry
  out.set(png, 22);
  return out;
}

/**
 * @param {Uint8Array} png
 * @param {number} width
 * @param {number} height
 * @param {string} name
 */
function expectSize(png, width, height, name) {
  const size = pngSize(png);
  if (size.width !== width || size.height !== height) {
    throw new Error(`${name} is ${size.width} by ${size.height}, not ${width} by ${height}`);
  }
}

/**
 * The element's pixels at its exact size. An element's own screenshot rounds
 * a box that starts between two pixels outward, one pixel too tall; this
 * clips the page at the element's rounded start and its declared size.
 *
 * @param {import("@playwright/test").Page} page
 * @param {string} name the element's `data-capture` value
 * @param {number} width
 * @param {number} height
 * @param {boolean} [omitBackground]
 */
async function shoot(page, name, width, height, omitBackground = false) {
  const element = page.locator(`[data-capture="${name}"]`);
  await element.scrollIntoViewIfNeeded();
  const box = await element.boundingBox();
  if (box === null) throw new Error(`/dev/share draws no ${name}`);
  if (Math.round(box.width) !== width || Math.round(box.height) !== height) {
    throw new Error(`${name} is drawn ${box.width} by ${box.height}, not ${width} by ${height}`);
  }
  const png = await page.screenshot({
    clip: { x: Math.round(box.x), y: Math.round(box.y), width, height },
    omitBackground,
  });
  expectSize(png, width, height, name);
  return png;
}

/** @param {string} base */
async function capture(base) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1400 },
      deviceScaleFactor: 1,
    });
    await page.goto(new URL("/dev/share", base).href, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);

    const social = await shoot(page, "social", 1200, 630);
    if (social.byteLength > SOCIAL_LIMIT_BYTES) {
      throw new Error(`the social image is ${social.byteLength} bytes, over ${SOCIAL_LIMIT_BYTES}`);
    }
    const apple = await shoot(page, "apple-icon", 180, 180);

    // The favicon's corners are transparent: every ground behind the mark is
    // cleared, and the screenshot leaves out the page's default white.
    const favicon = page.locator('[data-capture="favicon"]');
    await favicon.evaluate((element) => {
      for (let node = element.parentElement; node !== null; node = node.parentElement) {
        node.style.background = "transparent";
      }
    });
    const faviconPng = await shoot(page, "favicon", 32, 32, true);

    writeFileSync(join(PUBLIC, "opengraph-image.png"), social);
    writeFileSync(join(PUBLIC, "twitter-image.png"), social);
    writeFileSync(join(APP, "apple-icon.png"), apple);
    writeFileSync(join(APP, "favicon.ico"), icoFromPng(faviconPng));
    process.stdout.write(
      `Wrote the social image (${social.byteLength} bytes), the Apple icon (${apple.byteLength} bytes) and the favicon (${faviconPng.byteLength + 22} bytes) to src/app and public/.\n`,
    );
  } finally {
    await browser.close();
  }
}

if (import.meta.url === new URL(process.argv[1] ?? "", "file:").href) {
  await capture(process.argv[2] ?? "http://127.0.0.1:3000");
}
