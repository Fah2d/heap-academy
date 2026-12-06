import { describe, expect, it } from "vitest";
import {
  AVATAR_SIZE,
  centredCrop,
  checkAvatar,
  encodeLosslessWebp,
  limitedCodeLengths,
  MAX_AVATAR_BYTES,
  moveCrop,
  readWebpSize,
} from "./avatar";

// WebP files made by Chromium 159's canvas, `toBlob("image/webp", 0.85)`:
// 256 by 256 opaque, 256 by 256 half transparent, and 64 by 48.
const CHROMIUM_256 =
  "UklGRp4CAABXRUJQVlA4WAoAAAAgAAAA/wAA/wAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggsAAAAPAQAJ0BKgABAAE+USiSRyOioaEgKABwCglpbuF3YRtADDCLk5D32ygZeLk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych76wADt/QfFy///6aR//Rh//4Yf4lPLZSkwoAAAAAAAAAAA";
const CHROMIUM_256_ALPHA =
  "UklGRt4CAABXRUJQVlA4WAoAAAAwAAAA/wAA/wAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZBTFBIFwAAAAEPMP8REUJIQPh/WjRBRP8nwEzef4MPAFZQOCDQAAAA8BIAnQEqAAEAAT5RKJNGo6KhoSIICHAKCWlu4XaxFoDMUmArqd60YBePVgAeMejxO+CLbSf+V5jELjALipbFtpndTT/HJnIwC6moAeMVM7qagCvB786wAV4hcXp/K8xiFxgFxUti20zupp/jkzkYBdTUAPGKmd1NQBXg9+dYAK8QuL0/leYxC4wC4qWxbaZ3U0/xyZyMAupqAHjFTO6bAADs+g+Ll///qcf/9NI//ppH0VTe//w8+dT6hsIM0mh/wSuUCZCAAAAAAAAAAAAAAA==";
const CHROMIUM_64_BY_48 =
  "UklGRiwCAABXRUJQVlA4WAoAAAAgAAAAPwAALwAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDggPgAAAHADAJ0BKkAAMAA+USiRRqOioaEiqABwCglnAAAZar9WzfUgAACb+eoj//+jD//ww//8MP71+WhaxuSMoAAA";

const bytes = (base64: string) => Uint8Array.from(Buffer.from(base64, "base64"));

/** A RIFF WebP around chunks, each `[fourcc, data]`, their sizes and padding filled in. */
function riffOf(chunks: [string, number[]][], trailing: number[] = []): Uint8Array {
  const body = chunks.flatMap(([fourcc, data]) => [
    ...new TextEncoder().encode(fourcc),
    data.length & 0xff,
    (data.length >> 8) & 0xff,
    (data.length >> 16) & 0xff,
    data.length >>> 24,
    ...data,
    ...(data.length % 2 === 1 ? [0] : []),
  ]);
  const out = new Uint8Array(12 + body.length + trailing.length);
  out.set(new TextEncoder().encode("RIFF"), 0);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  out.set(new TextEncoder().encode("WEBP"), 8);
  out.set([...body, ...trailing], 12);
  return out;
}

/** A RIFF WebP around one chunk. */
const riff = (fourcc: string, data: number[]) => riffOf([[fourcc, data]]);

/** The first ten bytes of a VP8 key frame of `width` by `height`. */
function vp8KeyFrame(width: number, height: number, keyFrame = true): number[] {
  return [
    keyFrame ? 0x10 : 0x11,
    0x02,
    0x00,
    0x9d,
    0x01,
    0x2a,
    width & 0xff,
    width >> 8,
    height & 0xff,
    height >> 8,
    ...new Array<number>(10).fill(0),
  ];
}

/** A VP8X header of `width` by `height` with the given flags. */
function vp8x(width: number, height: number, flags = 0): number[] {
  const w = width - 1;
  const h = height - 1;
  return [flags, 0, 0, 0, w & 0xff, (w >> 8) & 0xff, w >> 16, h & 0xff, (h >> 8) & 0xff, h >> 16];
}

/** An RGBA picture from a function of the pixel's position. */
function picture(width: number, height: number, colour: (x: number, y: number) => number[]) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) rgba.set(colour(x, y), (y * width + x) * 4);
  }
  return rgba;
}

describe("[FR-PRF-02] reading a WebP header", () => {
  it.each([
    ["256 by 256", CHROMIUM_256, { width: 256, height: 256 }],
    ["256 by 256 with alpha", CHROMIUM_256_ALPHA, { width: 256, height: 256 }],
    ["64 by 48", CHROMIUM_64_BY_48, { width: 64, height: 48 }],
  ])("reads the size of a browser-made WebP, %s", (_name, file, size) => {
    expect(readWebpSize(bytes(file))).toEqual(size);
  });

  it("reads the size of a lossy VP8 key frame", () => {
    expect(readWebpSize(riff("VP8 ", vp8KeyFrame(256, 200)))).toEqual({ width: 256, height: 200 });
  });

  it("reads the size of a VP8X file with a colour profile and alpha, as Chromium writes it", () => {
    const file = riffOf([
      ["VP8X", vp8x(300, 256, 0x30)],
      ["ICCP", [1, 2, 3]],
      ["ALPH", [0, 9]],
      ["VP8 ", vp8KeyFrame(300, 256)],
    ]);
    expect(readWebpSize(file)).toEqual({ width: 300, height: 256 });
  });

  it("refuses a VP8X header with no image after it", () => {
    expect(readWebpSize(riff("VP8X", vp8x(256, 256)))).toBeNull();
  });

  it.each([
    ["animation", 0x02],
    ["XMP", 0x04],
    ["EXIF", 0x08],
  ])("[T-14] refuses a VP8X file that declares %s", (_name, flag) => {
    const file = riffOf([
      ["VP8X", vp8x(256, 256, flag)],
      ["VP8 ", vp8KeyFrame(256, 256)],
    ]);
    expect(readWebpSize(file)).toBeNull();
  });

  it.each([
    [
      "an EXIF block",
      [
        ["VP8X", vp8x(256, 256)],
        ["EXIF", [1, 2]],
        ["VP8 ", vp8KeyFrame(256, 256)],
      ],
    ],
    [
      "an XMP block",
      [
        ["VP8X", vp8x(256, 256)],
        ["XMP ", [1, 2]],
        ["VP8 ", vp8KeyFrame(256, 256)],
      ],
    ],
    [
      "a chunk after the image",
      [
        ["VP8X", vp8x(256, 256)],
        ["VP8 ", vp8KeyFrame(256, 256)],
        ["EXIF", [1]],
      ],
    ],
    [
      "a VP8X header longer than its ten bytes, with room for other data (security review 2, MINOR 2)",
      [
        ["VP8X", [...vp8x(256, 256), 0, 0]],
        ["VP8 ", vp8KeyFrame(256, 256)],
      ],
    ],
    [
      "alpha before the colour profile",
      [
        ["VP8X", vp8x(256, 256)],
        ["ALPH", [0]],
        ["ICCP", [1]],
        ["VP8 ", vp8KeyFrame(256, 256)],
      ],
    ],
    [
      "a colour profile twice",
      [
        ["VP8X", vp8x(256, 256)],
        ["ICCP", [1]],
        ["ICCP", [1]],
        ["VP8 ", vp8KeyFrame(256, 256)],
      ],
    ],
    [
      "two images",
      [
        ["VP8 ", vp8KeyFrame(256, 256)],
        ["VP8 ", vp8KeyFrame(256, 256)],
      ],
    ],
    [
      "a canvas size that is not the image's",
      [
        ["VP8X", vp8x(256, 256)],
        ["VP8 ", vp8KeyFrame(256, 200)],
      ],
    ],
  ] as [string, [string, number[]][]][])(
    "[T-14] refuses a file with %s, so no metadata block is stored",
    (_name, chunks) => {
      expect(readWebpSize(riffOf(chunks))).toBeNull();
    },
  );

  it("[T-14] refuses bytes after the last chunk", () => {
    expect(readWebpSize(riffOf([["VP8 ", vp8KeyFrame(256, 256)]], [0, 0, 0]))).toBeNull();
  });

  it("refuses a VP8 frame that is not a key frame", () => {
    expect(readWebpSize(riff("VP8 ", vp8KeyFrame(256, 256, false)))).toBeNull();
  });

  it("refuses a VP8L chunk without its signature", () => {
    const lossless = encodeLosslessWebp(
      picture(4, 4, () => [1, 2, 3, 255]),
      4,
      4,
    );
    lossless[20] = 0x2e;
    expect(readWebpSize(lossless)).toBeNull();
  });

  it.each([
    [
      "a PNG",
      Uint8Array.from([
        0x89,
        0x50,
        0x4e,
        0x47,
        0x0d,
        0x0a,
        0x1a,
        0x0a,
        ...new Array<number>(40).fill(0),
      ]),
    ],
    ["a JPEG", Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...new Array<number>(40).fill(0)])],
    ["nothing", new Uint8Array(0)],
    [
      "a RIFF that is not WebP",
      (() => {
        const file = riff("VP8 ", vp8KeyFrame(256, 256));
        file.set(new TextEncoder().encode("WAVE"), 8);
        return file;
      })(),
    ],
    ["an unknown chunk", riff("ICCP", vp8x(256, 256))],
  ])("refuses %s", (_name, file) => {
    expect(readWebpSize(file)).toBeNull();
  });

  it("refuses a file whose RIFF size does not match its length", () => {
    const file = bytes(CHROMIUM_256);
    expect(readWebpSize(file.subarray(0, file.length - 2))).toBeNull();
    expect(readWebpSize(Uint8Array.from([...file, 0, 0]))).toBeNull();
  });

  it("refuses a chunk that says it is longer than the file", () => {
    const file = riff("VP8 ", vp8KeyFrame(256, 256));
    new DataView(file.buffer).setUint32(16, file.length, true);
    expect(readWebpSize(file)).toBeNull();
  });
});

describe("[FR-PRF-02] the picture the server stores", () => {
  it("takes a 256 by 256 WebP from the browser's canvas", () => {
    expect(checkAvatar(bytes(CHROMIUM_256))).toEqual({ ok: true });
  });

  it("takes a 256 by 256 WebP from the lossless encoder", () => {
    const file = encodeLosslessWebp(
      picture(256, 256, (x, y) => [x, y, 128, 255]),
      256,
      256,
    );
    expect(checkAvatar(file)).toEqual({ ok: true });
  });

  it("refuses a WebP of another size", () => {
    expect(checkAvatar(bytes(CHROMIUM_64_BY_48))).toEqual({ ok: false, problem: "not_an_image" });
  });

  it("refuses a file over 256 KB before reading it", () => {
    expect(checkAvatar(new Uint8Array(MAX_AVATAR_BYTES + 1))).toEqual({
      ok: false,
      problem: "too_large",
    });
  });

  it("refuses bytes that are not a WebP", () => {
    expect(checkAvatar(new TextEncoder().encode("<svg onload=alert(1)>".padEnd(64)))).toEqual({
      ok: false,
      problem: "not_an_image",
    });
  });
});

describe("[FR-PRF-02] the square crop", () => {
  it("is the largest centred square", () => {
    expect(centredCrop(400, 300)).toEqual({ x: 50, y: 0, side: 300 });
    expect(centredCrop(300, 401)).toEqual({ x: 0, y: 51, side: 300 });
    expect(centredCrop(256, 256)).toEqual({ x: 0, y: 0, side: 256 });
  });

  it("moves inside the picture and stops at its edges", () => {
    const crop = centredCrop(400, 300);
    expect(moveCrop(crop, 400, 300, -20, 0)).toEqual({ x: 30, y: 0, side: 300 });
    expect(moveCrop(crop, 400, 300, -500, 0)).toEqual({ x: 0, y: 0, side: 300 });
    expect(moveCrop(crop, 400, 300, 500, 40)).toEqual({ x: 100, y: 0, side: 300 });
  });
});

describe("[FR-PRF-02] the lossless encoder (for browsers whose canvas cannot write WebP)", () => {
  it("writes a RIFF WebP with a VP8L chunk of the picture's size", () => {
    const file = encodeLosslessWebp(
      picture(256, 256, (x) => [x, 0, 0, 255]),
      256,
      256,
    );
    const text = new TextDecoder().decode(file.subarray(0, 16));
    expect(text).toBe("RIFF" + text.slice(4, 8) + "WEBPVP8L");
    expect(new DataView(file.buffer).getUint32(4, true)).toBe(file.length - 8);
    expect(file.length % 2).toBe(0);
    expect(readWebpSize(file)).toEqual({ width: AVATAR_SIZE, height: AVATAR_SIZE });
  });

  it("marks alpha as used only when a pixel is not opaque", () => {
    const alphaBit = (file: Uint8Array) => (file[24] ?? 0) & 0x10;
    expect(
      alphaBit(
        encodeLosslessWebp(
          picture(8, 8, () => [1, 2, 3, 255]),
          8,
          8,
        ),
      ),
    ).toBe(0);
    expect(
      alphaBit(
        encodeLosslessWebp(
          picture(8, 8, (x) => [1, 2, 3, x === 0 ? 0 : 255]),
          8,
          8,
        ),
      ),
    ).toBe(0x10);
  });

  it("keeps an opaque 256 by 256 picture of noise under 256 KB", () => {
    let seed = 7;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) % 256;
    const file = encodeLosslessWebp(
      picture(256, 256, () => [next(), next(), next(), 255]),
      256,
      256,
    );
    expect(file.length).toBeLessThanOrEqual(MAX_AVATAR_BYTES);
  });

  it("writes a flat picture in a few bytes", () => {
    expect(
      encodeLosslessWebp(
        picture(256, 256, () => [9, 9, 9, 255]),
        256,
        256,
      ).length,
    ).toBeLessThan(64);
  });

  it("refuses a buffer that is not four bytes a pixel", () => {
    expect(() => encodeLosslessWebp(new Uint8ClampedArray(10), 2, 2)).toThrow();
    expect(() => encodeLosslessWebp(new Uint8ClampedArray(0), 0, 0)).toThrow();
  });
});

describe("[FR-PRF-02] length-limited prefix codes", () => {
  const kraft = (lengths: number[]) =>
    lengths.reduce((sum, length) => (length === 0 ? sum : sum + 2 ** -length), 0);

  it.each([
    ["two symbols", [5, 9]],
    ["even counts", new Array<number>(256).fill(3)],
    [
      "Fibonacci counts, which want codes longer than 15 bits",
      [
        1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181, 6765,
        10946,
      ],
    ],
    ["a few rare symbols among common ones", [100000, 1, 0, 1, 0, 50, 2, 0, 0, 1]],
  ])("are complete and at most 15 bits for %s", (_name, counts) => {
    const lengths = limitedCodeLengths(counts, 15);
    expect(kraft(lengths)).toBe(1);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(15);
    counts.forEach((count, symbol) => expect(lengths[symbol] === 0).toBe(count === 0));
  });

  it("gives a lone symbol one bit and an absent one none", () => {
    expect(limitedCodeLengths([0, 4, 0], 15)).toEqual([0, 1, 0]);
    expect(limitedCodeLengths([0, 0], 15)).toEqual([0, 0]);
  });

  it("gives commoner symbols codes no longer than rarer ones", () => {
    const counts = [40, 1, 12, 7, 300, 2];
    const lengths = limitedCodeLengths(counts, 15);
    for (const [a, countA] of counts.entries()) {
      for (const [b, countB] of counts.entries()) {
        if (countA > countB) expect(lengths[a]).toBeLessThanOrEqual(lengths[b] ?? 0);
      }
    }
  });
});
