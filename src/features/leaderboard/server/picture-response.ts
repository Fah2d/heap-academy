import "server-only";
import { pictureAddress } from "../paths";

// `GET /api/leaderboard/picture/<name>` (docs/spec/15-leaderboard-and-frames-
// plan.md section 2.5; ADR-0038): the current picture of a learner in the
// cached first 50, found by a digest of its path, so no user ID is in any
// address. Everyone may read it, so the host's cache may keep it for an hour;
// anything else is 404 and kept nowhere. The type is fixed and the browser
// may not guess another, because the bucket takes any bytes declared as WebP.

export type PictureResponsePorts = {
  /** The listed picture with that key, or null. */
  picture: (key: string) => Promise<Uint8Array<ArrayBuffer> | null>;
};

/** How long a browser and the host's cache keep a picture: an hour. */
export const PICTURE_MAX_AGE_SECONDS = 3600;

const NOT_FOUND_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

/**
 * `key` is the address's last segment as the router decoded it; `address`
 * the path and query exactly as the client wrote them, which must be the
 * canonical address of that key and nothing else. The host's cache keys on
 * the raw address, so a query string, or a key spelled with percent escapes
 * (`%30` for `0`), would each miss it and reach Storage (WP-15.2 security
 * reviews 1 and 2).
 */
export async function pictureResponse(
  key: string,
  address: string,
  ports: PictureResponsePorts,
): Promise<Response> {
  const notFound = () => new Response(null, { status: 404, headers: NOT_FOUND_HEADERS });
  if (address !== pictureAddress(key)) return notFound();
  const bytes = await ports.picture(key);
  if (bytes === null) return notFound();
  return new Response(new Blob([bytes]), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(bytes.length),
      "Cache-Control": `public, max-age=${PICTURE_MAX_AGE_SECONDS}, s-maxage=${PICTURE_MAX_AGE_SECONDS}`,
      "X-Content-Type-Options": "nosniff",
      // Only this site's pages may draw it.
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
