"use client";

import Image from "next/image";
import { type ReactNode, useState } from "react";
import { cx } from "../class-names";

export type AvatarProps = {
  /** The learner's display name: its first character is shown when there is no picture. */
  name: string;
  /** The picture's address, or nothing for the initial. */
  src?: string | undefined;
  /**
   * 28 px beside the name in the header, 40 px in a leaderboard row, 56 px on
   * a frame's card in the shop, or 96 px on the profile.
   */
  size: "header" | "row" | "shop" | "profile";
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
  /**
   * The frame the learner wears, one of src/domain/frames.ts, or null for none.
   * Given, even as null, the avatar keeps the room of a ring around the
   * picture, so pictures with and without a frame line up and putting one on
   * moves nothing (docs/spec/15-leaderboard-and-frames-plan.md section 3.3).
   * Left out, the avatar is the bare picture. An ID the code does not know
   * draws no ring: only the IDs src/ui/frame.css names have one.
   */
  frame?: string | null;
};

const sizes = {
  header: { box: "size-avatar text-sm", pixels: 28 },
  row: { box: "size-avatar-row text-base", pixels: 40 },
  shop: { box: "size-avatar-shop text-xl", pixels: 56 },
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
export function Avatar({ name, src, size, alt, eager = false, frame }: AvatarProps) {
  const picture = <Picture name={name} src={src} size={size} alt={alt} eager={eager} />;
  if (frame === undefined) return picture;
  return (
    <Framed frame={frame} size={size}>
      {picture}
    </Framed>
  );
}

/**
 * The room of a ring around the picture, and the ring itself when the frame
 * is one the code draws (src/ui/frame.css). The ring says nothing to
 * assistive technology: where the learner's name is beside the picture it
 * adds nothing, and the shop's card names its frame in words.
 */
function Framed({
  frame,
  size,
  children,
}: {
  frame: string | null;
  size: AvatarProps["size"];
  children: ReactNode;
}) {
  return (
    <span
      className="avatar-frame"
      data-size={size}
      {...(frame !== null && { "data-frame": frame })}
    >
      {children}
    </span>
  );
}

function Picture({ name, src, size, alt, eager }: Omit<AvatarProps, "frame"> & { eager: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const { box, pixels } = sizes[size];
  const circle = cx(
    "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-pill bg-surface-3",
    box,
  );
  if (src !== undefined && failed !== src) {
    return (
      <span className={circle}>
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
      className={cx(circle, "font-semibold text-text select-none")}
      {...(alt === "" ? { "aria-hidden": true } : { role: "img", "aria-label": alt })}
    >
      <bdi>{initial}</bdi>
    </span>
  );
}
