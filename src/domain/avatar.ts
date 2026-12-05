// The learner's profile picture (FR-PRF-02; docs/spec/12-profile-picture-plan.md
// sections 2 and 3): a 256 by 256 WebP of at most 256 KB, cut square from the
// picture the learner picks.

/** The picture's width and height, in pixels. */
export const AVATAR_SIZE = 256;
/** The largest picture stored, as the bucket's `file_size_limit`. */
export const MAX_AVATAR_BYTES = 262_144;
/** The largest file the browser accepts before it cuts and re-encodes it. */
export const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
/** The quality the browser's own WebP encoder is asked for. */
export const AVATAR_QUALITY = 0.85;

/** The route that serves the signed-in learner's own picture (docs/spec/12-profile-picture-plan.md section 4). */
export const AVATAR_ROUTE = "/api/avatar";

/**
 * The address a page shows the learner's picture from: the route, with the
 * object's name as `v`, so a new picture is a new address and no cached copy
 * of the old one is shown. Nothing when the learner has no picture.
 */
export function avatarSource(path: string | null): string | undefined {
  if (path === null) return undefined;
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.webp$/, "");
  return `${AVATAR_ROUTE}?v=${encodeURIComponent(name)}`;
}

// ---------------------------------------------------------------------------
// Reading a WebP header: is it a still WebP, and how big is it?

const ascii = (bytes: Uint8Array, at: number, text: string) =>
  [...text].every((char, index) => bytes[at + index] === char.charCodeAt(0));

const le16 = (bytes: Uint8Array, at: number) => (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8);
const le24 = (bytes: Uint8Array, at: number) => le16(bytes, at) | ((bytes[at + 2] ?? 0) << 16);
const le32 = (bytes: Uint8Array, at: number) =>
  (le24(bytes, at) | ((bytes[at + 3] ?? 0) << 24)) >>> 0;

/**
 * The width and height a WebP file declares, or null when the bytes are not a
 * still WebP: the RIFF container, then a `VP8 `, `VP8L` or `VP8X` chunk. An
 * animated `VP8X` is refused. Only the header is read; nothing is decoded.
 */
export function readWebpSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 30 || !ascii(bytes, 0, "RIFF") || !ascii(bytes, 8, "WEBP")) return null;
  // The RIFF size counts everything after its own eight bytes.
  if (le32(bytes, 4) + 8 !== bytes.length) return null;
  const chunkSize = le32(bytes, 16);
  if (20 + chunkSize > bytes.length) return null;
  if (ascii(bytes, 12, "VP8 ")) {
    // A key frame (bit 0 of the frame tag clear), then the start code 9d 01 2a.
    if (((bytes[20] ?? 1) & 1) !== 0) return null;
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    return { width: le16(bytes, 26) & 0x3fff, height: le16(bytes, 28) & 0x3fff };
  }
  if (ascii(bytes, 12, "VP8L")) {
    if (bytes[20] !== 0x2f) return null;
    const bits = le32(bytes, 21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (ascii(bytes, 12, "VP8X")) {
    const animated = ((bytes[20] ?? 0) & 0x02) !== 0;
    if (animated) return null;
    return { width: le24(bytes, 24) + 1, height: le24(bytes, 27) + 1 };
  }
  return null;
}

export type AvatarProblem = "too_large" | "not_an_image";

/** Whether bytes are a picture the server stores: a still WebP of 256 by 256, at most 256 KB. */
export function checkAvatar(
  bytes: Uint8Array,
): { ok: true } | { ok: false; problem: AvatarProblem } {
  if (bytes.length > MAX_AVATAR_BYTES) return { ok: false, problem: "too_large" };
  const size = readWebpSize(bytes);
  if (size === null || size.width !== AVATAR_SIZE || size.height !== AVATAR_SIZE) {
    return { ok: false, problem: "not_an_image" };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// The square crop: where in the picked picture the 256 by 256 square comes from.

/** A square of the source picture, in its own pixels. */
export type Crop = { x: number; y: number; side: number };

/** The largest square of a `width` by `height` picture, centred. */
export function centredCrop(width: number, height: number): Crop {
  const side = Math.min(width, height);
  return { x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), side };
}

/** The crop moved by `dx`, `dy` source pixels, kept inside the picture. */
export function moveCrop(crop: Crop, width: number, height: number, dx: number, dy: number): Crop {
  const clamp = (value: number, max: number) => Math.min(Math.max(Math.round(value), 0), max);
  return {
    side: crop.side,
    x: clamp(crop.x + dx, width - crop.side),
    y: clamp(crop.y + dy, height - crop.side),
  };
}

// ---------------------------------------------------------------------------
// A lossless WebP encoder, for browsers whose canvas cannot write WebP
// (WebKit returns PNG for `toBlob("image/webp")`). It writes the VP8L format
// of the WebP Lossless Bitstream Specification (RFC 9649) with the
// subtract-green transform, no colour cache, no backward references, and one
// prefix code per channel. An opaque 256 by 256 picture therefore takes at
// most about 3 bytes a pixel: under the 256 KB limit.

/** An array element, or 0 past the end: the arrays here are all of known size. */
const at = (values: ArrayLike<number>, index: number): number => values[index] ?? 0;

class BitWriter {
  private bytes: number[] = [];
  private value = 0;
  private count = 0;

  /** Writes the low `n` bits of `bits`, least significant first. */
  write(bits: number, n: number) {
    for (let index = 0; index < n; index += 1) {
      this.value |= ((bits >>> index) & 1) << this.count;
      this.count += 1;
      if (this.count === 8) {
        this.bytes.push(this.value);
        this.value = 0;
        this.count = 0;
      }
    }
  }

  finish(): number[] {
    if (this.count > 0) this.bytes.push(this.value);
    this.count = 0;
    this.value = 0;
    return this.bytes;
  }
}

type Node = { weight: number } & ({ symbol: number } | { left: Node; right: Node });

/**
 * Code lengths of at most `limit` bits for the symbols with a non-zero count,
 * by package-merge, so the code is complete (Kraft sum exactly 1) whenever two
 * or more symbols occur. A single symbol gets length 1.
 */
export function limitedCodeLengths(counts: readonly number[], limit: number): number[] {
  const lengths = counts.map(() => 0);
  const leaves: Node[] = counts
    .map((weight, symbol) => ({ weight, symbol }))
    .filter((leaf) => leaf.weight > 0)
    .sort((a, b) => a.weight - b.weight || a.symbol - b.symbol);
  const [only] = leaves;
  if (only === undefined) return lengths;
  if (leaves.length === 1 && "symbol" in only) {
    lengths[only.symbol] = 1;
    return lengths;
  }
  if (leaves.length > 2 ** limit) throw new Error("too many symbols for the length limit");
  let level: Node[] = leaves;
  for (let depth = 1; depth < limit; depth += 1) {
    const packages: Node[] = [];
    for (let index = 0; index + 1 < level.length; index += 2) {
      const left = level[index];
      const right = level[index + 1];
      if (left !== undefined && right !== undefined) {
        packages.push({ weight: left.weight + right.weight, left, right });
      }
    }
    // Merge two sorted lists; a leaf goes before a package of the same weight.
    const merged: Node[] = [];
    let a = 0;
    let b = 0;
    for (;;) {
      const leaf = leaves[a];
      const pack = packages[b];
      if (leaf === undefined && pack === undefined) break;
      if (leaf !== undefined && (pack === undefined || leaf.weight <= pack.weight)) {
        merged.push(leaf);
        a += 1;
      } else if (pack !== undefined) {
        merged.push(pack);
        b += 1;
      }
    }
    level = merged;
  }
  const stack = level.slice(0, 2 * leaves.length - 2);
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if ("symbol" in node) lengths[node.symbol] = at(lengths, node.symbol) + 1;
    else stack.push(node.left, node.right);
  }
  return lengths;
}

/** Canonical prefix codes from code lengths, bit-reversed for a least-significant-first stream. */
function canonicalCodes(lengths: readonly number[]): number[] {
  const maxLength = Math.max(0, ...lengths);
  const perLength = new Array<number>(maxLength + 1).fill(0);
  for (const length of lengths) if (length > 0) perLength[length] = at(perLength, length) + 1;
  const next = new Array<number>(maxLength + 1).fill(0);
  let code = 0;
  for (let length = 1; length <= maxLength; length += 1) {
    code = (code + at(perLength, length - 1)) << 1;
    next[length] = code;
  }
  return lengths.map((length) => {
    if (length === 0) return 0;
    const value = at(next, length);
    next[length] = value + 1;
    let reversed = 0;
    for (let bit = 0; bit < length; bit += 1)
      reversed |= ((value >>> bit) & 1) << (length - 1 - bit);
    return reversed;
  });
}

type PrefixCode = { lengths: number[]; codes: number[] };

const CODE_LENGTH_ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

/** Writes the prefix code for `counts` (RFC 9649 section 3.7.2) and returns it, for the data. */
function writePrefixCode(writer: BitWriter, counts: readonly number[]): PrefixCode {
  const used = counts.flatMap((count, symbol) => (count > 0 ? [symbol] : []));
  // A channel with one value (an opaque alpha) or none takes no bits a pixel.
  if (used.length <= 1) {
    const symbol = used[0] ?? 0;
    writer.write(1, 1); // simple code
    writer.write(0, 1); // one symbol
    if (symbol < 2) {
      writer.write(0, 1);
      writer.write(symbol, 1);
    } else {
      writer.write(1, 1);
      writer.write(symbol, 8);
    }
    return { lengths: counts.map(() => 0), codes: counts.map(() => 0) };
  }

  const lengths = limitedCodeLengths(counts, 15);
  const codes = canonicalCodes(lengths);
  // The code that codes the lengths: the lengths 0 to 15 written as they are.
  // Two of its symbols always have a count, so it is a complete code of at
  // least two symbols, which every decoder takes.
  const lengthCounts = new Array<number>(19).fill(0);
  for (const length of lengths) lengthCounts[length] = at(lengthCounts, length) + 1;
  if (lengthCounts.filter((count) => count > 0).length < 2) {
    const spare = at(lengthCounts, 0) > 0 ? 1 : 0;
    lengthCounts[spare] = at(lengthCounts, spare) + 1;
  }
  const lengthLengths = limitedCodeLengths(lengthCounts, 7);
  const lengthCodes = canonicalCodes(lengthLengths);
  let written = CODE_LENGTH_ORDER.length;
  while (written > 4 && at(lengthLengths, at(CODE_LENGTH_ORDER, written - 1)) === 0) written -= 1;

  writer.write(0, 1); // normal code
  writer.write(written - 4, 4);
  for (const symbol of CODE_LENGTH_ORDER.slice(0, written)) {
    writer.write(at(lengthLengths, symbol), 3);
  }
  writer.write(0, 1); // a length for every symbol of the alphabet
  for (const length of lengths) writer.write(at(lengthCodes, length), at(lengthLengths, length));
  return { lengths, codes };
}

/** Writes one symbol of a channel's code. */
function writeSymbol(writer: BitWriter, code: PrefixCode, symbol: number) {
  writer.write(at(code.codes, symbol), at(code.lengths, symbol));
}

/**
 * A lossless WebP of an RGBA picture (four bytes a pixel, rows top to bottom,
 * as `ImageData` holds it). Alpha is kept when any pixel is not opaque.
 */
export function encodeLosslessWebp(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  if (width < 1 || height < 1 || width > 16384 || height > 16384) {
    throw new Error("a lossless WebP is 1 to 16384 pixels each way");
  }
  if (rgba.length !== width * height * 4) throw new Error("four bytes a pixel");
  const pixels = width * height;
  // Green, red less green, blue less green, alpha (the subtract-green transform).
  const residuals = new Uint8Array(pixels * 4);
  const counts = [280, 256, 256, 256].map((size) => new Array<number>(size).fill(0));
  let alphaUsed = false;
  for (let pixel = 0; pixel < pixels; pixel += 1) {
    const offset = pixel * 4;
    const g = at(rgba, offset + 1);
    const a = at(rgba, offset + 3);
    const values = [g, (at(rgba, offset) - g) & 0xff, (at(rgba, offset + 2) - g) & 0xff, a];
    values.forEach((value, channel) => {
      residuals[offset + channel] = value;
      const channelCounts = counts[channel];
      if (channelCounts !== undefined) channelCounts[value] = at(channelCounts, value) + 1;
    });
    if (a !== 255) alphaUsed = true;
  }

  const writer = new BitWriter();
  writer.write(0x2f, 8);
  writer.write(width - 1, 14);
  writer.write(height - 1, 14);
  writer.write(alphaUsed ? 1 : 0, 1);
  writer.write(0, 3); // version
  writer.write(1, 1); // a transform follows
  writer.write(2, 2); // subtract green
  writer.write(0, 1); // no more transforms
  writer.write(0, 1); // no colour cache
  writer.write(0, 1); // one prefix code group for the whole picture
  const codes = counts.map((channelCounts) => writePrefixCode(writer, channelCounts));
  writePrefixCode(writer, [1, ...new Array<number>(39).fill(0)]); // distance: unused
  for (let pixel = 0; pixel < pixels; pixel += 1) {
    codes.forEach((code, channel) => writeSymbol(writer, code, at(residuals, pixel * 4 + channel)));
  }
  const data = writer.finish();
  const padding = data.length % 2;
  const out = new Uint8Array(20 + data.length + padding);
  const view = new DataView(out.buffer);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  view.setUint32(4, out.length - 8, true);
  out.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c], 8); // WEBPVP8L
  view.setUint32(16, data.length, true);
  out.set(data, 20);
  return out;
}
