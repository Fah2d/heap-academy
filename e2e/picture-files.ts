import { deflateSync } from "node:zlib";
import type { Page } from "@playwright/test";
import { words } from "./messages";

// Pictures for the profile picture journeys, made here so no photo of anyone
// is in the repository: plain geometric test patterns (antislop R-23), as PNG
// files the browser decodes like any other.

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Buffer): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** An RGB PNG of `width` by `height` whose pixel at x, y is `colour(x, y)`. */
export function pngPicture(
  width: number,
  height: number,
  colour: (x: number, y: number) => readonly [number, number, number],
): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB, no interlace
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const start = y * (width * 3 + 1);
    for (let x = 0; x < width; x += 1) rows.set(colour(x, y), start + 1 + x * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** A wide picture of four coloured quarters, so a moved square shows. */
export const QUARTERS = pngPicture(480, 320, (x, y) => {
  if (y < 160) return x < 240 ? [214, 96, 64] : [64, 150, 214];
  return x < 240 ? [72, 180, 110] : [230, 190, 70];
});

/** A tall picture of horizontal bands, for replacing the first one. */
export const BANDS = pngPicture(300, 420, (_x, y) =>
  Math.floor(y / 60) % 2 === 0 ? [120, 90, 200] : [240, 240, 240],
);

/** The colour of one pixel of the canvas the picture is placed on. */
export function canvasPixel(page: Page, x: number, y: number): Promise<number[]> {
  return page
    .getByRole("group", { name: words.profile.placeLabel })
    .locator("canvas")
    .evaluate(
      (canvas, { px, py }) => {
        if (!(canvas instanceof HTMLCanvasElement)) return [];
        const context = canvas.getContext("2d");
        return context === null ? [] : [...context.getImageData(px, py, 1, 1).data];
      },
      { px: x, py: y },
    );
}
