import "server-only";

// `GET /api/leaderboard/picture/<name>` (docs/spec/15-leaderboard-and-frames-
// plan.md section 2.5; ADR-0038): the current picture of a learner in the
// cached first 50, found by its object's name, so no user ID is in any
// address. Everyone may read it, so the host's cache may keep it for an hour;
// anything else is 404 and kept nowhere. The type is fixed and the browser
// may not guess another, because the bucket takes any bytes declared as WebP.

export type PictureResponsePorts = {
  /** The listed picture of that name, or null. */
  picture: (name: string) => Promise<Uint8Array<ArrayBuffer> | null>;
};

/** How long a browser and the host's cache keep a picture: an hour. */
export const PICTURE_MAX_AGE_SECONDS = 3600;

const NOT_FOUND_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function pictureResponse(
  name: string,
  ports: PictureResponsePorts,
): Promise<Response> {
  const bytes = await ports.picture(name);
  if (bytes === null) return new Response(null, { status: 404, headers: NOT_FOUND_HEADERS });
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
