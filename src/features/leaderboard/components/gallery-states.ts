// The states /dev/leaderboard can draw (docs/spec/15-leaderboard-and-frames-
// plan.md section 5). Apart from the gallery, which is a client module, so the
// page on the server reads these lists as lists.

export const GALLERY_LISTS = [
  "fifty",
  "one",
  "empty",
  "failed",
  "long-names",
  "viewer-in",
  "viewer-below",
  "framed",
] as const;
export type GalleryList = (typeof GALLERY_LISTS)[number];

export const GALLERY_PANELS = [
  "guest",
  "not-joined",
  "need-xp",
  "name-hidden",
  "listed",
  "listed-below",
  "blocked",
  "unavailable",
] as const;
export type GalleryPanel = (typeof GALLERY_PANELS)[number];

export const GALLERY_ANSWERS = [
  "succeeds",
  "fails",
  "rate_limited",
  "not_signed_in",
  "hangs",
] as const;
export type GalleryAnswer = (typeof GALLERY_ANSWERS)[number];
