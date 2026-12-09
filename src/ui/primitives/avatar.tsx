"use client";

import Image from "next/image";
import { useState } from "react";
import { cx } from "../class-names";

export type AvatarProps = {
  /** The learner's display name: its first character is shown when there is no picture. */
  name: string;
  /** The picture's address, or nothing for the initial. */
  src?: string | undefined;
  /** 28 px beside the name in the header, 40 px in a leaderboard row, or 96 px on the profile. */
  size: "header" | "row" | "profile";
  /**
   * The picture's text alternative: empty where the name is shown beside it
   * (the header), the name itself where the picture stands for the learner.
   */
  alt: string;
  /**
   * Load the picture at once rather than when it nears the viewport: for the
   * pictures a page shows first, such as the first rows of a list.
   */
  eager?: boolean;
};

const sizes = {
  header: { box: "size-avatar text-sm", pixels: 28 },
  row: { box: "size-avatar-row text-base", pixels: 40 },
  profile: { box: "size-avatar-lg text-3xl", pixels: 96 },
} as const;

/**
 * The first grapheme of the name, so an Arabic name or an emoji is never cut
 * in half. Upper case without a locale: the server and the browser may have
 * different ones (a Turkish browser writes "i" as "İ"), and both must draw the
 * same letter.
 */
export function initialOf(name: string): string {
  const segments = new Intl.Segmenter("und", { granularity: "grapheme" }).segment(name.trim());
  const first = segments[Symbol.iterator]().next();
  return first.done === true ? "" : first.value.segment.toUpperCase();
}

/**
 * The learner's own picture on a circle, or the first letter of their name in
 * `--text` on `--surface-3` (docs/spec/12-profile-picture-plan.md section 4).
 * The initial is not an illustration: the owner chose it as the default
 * picture. A picture that cannot be loaded (deleted, or the session ended)
 * falls back to the initial.
 */
export function Avatar({ name, src, size, alt, eager = false }: AvatarProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const { box, pixels } = sizes[size];
  const frame = cx(
    "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-pill bg-surface-3",
    box,
  );
  if (src !== undefined && failed !== src) {
    return (
      <span className={frame}>
        {/* Served as stored: the picture is already 256 by 256 WebP, and the
            optimizer would fetch it without the learner's session. */}
        <Image
          src={src}
          alt={alt}
          width={pixels}
          height={pixels}
          unoptimized
          loading={eager ? "eager" : "lazy"}
          className="size-full object-cover"
          onError={() => {
            setFailed(src);
          }}
        />
      </span>
    );
  }
  const initial = initialOf(name);
  return (
    <span
      className={cx(frame, "font-semibold text-text select-none")}
      {...(alt === "" ? { "aria-hidden": true } : { role: "img", "aria-label": alt })}
    >
      <bdi>{initial}</bdi>
    </span>
  );
}
