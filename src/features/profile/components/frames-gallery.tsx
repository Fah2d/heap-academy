"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { FRAME_IDS } from "@/domain/frames";
import { framesGallery as words } from "@/messages/gallery";
import { Avatar } from "@/ui";

const SIZES = [
  ["header", 28],
  ["row", 40],
  ["shop", 56],
  ["profile", 96],
] as const;

/**
 * An abstract test pattern as a 256 by 256 WebP, drawn in the browser as the
 * journeys draw theirs: diagonal bands, not a figure. Handed over as a data
 * address, which the content security policy allows for pictures.
 */
function drawTestPattern(done: (address: string) => void): void {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context === null) return;
  context.fillStyle = "hsl(200 45% 40%)";
  context.fillRect(0, 0, 256, 256);
  context.fillStyle = "hsl(320 50% 65%)";
  for (let band = -256; band < 512; band += 64) {
    context.beginPath();
    context.moveTo(band, 0);
    context.lineTo(band + 32, 0);
    context.lineTo(band + 288, 256);
    context.lineTo(band + 256, 256);
    context.closePath();
    context.fill();
  }
  canvas.toBlob(
    (blob) => {
      if (blob === null) return;
      const reader = new FileReader();
      reader.addEventListener("load", () => {
        if (typeof reader.result === "string") done(reader.result);
      });
      reader.readAsDataURL(blob);
    },
    "image/webp",
    0.85,
  );
}

/**
 * Each of the eight frames at the four avatar sizes (`/dev/frames`,
 * docs/spec/15-leaderboard-and-frames-plan.md sections 3.3 and 5): on a
 * picture over the page ground, and on an initial over a panel's surface.
 */
export function FramesGallery() {
  const t = useTranslations("profile.frames");
  const [picture, setPicture] = useState<string | undefined>();
  useEffect(() => {
    drawTestPattern(setPicture);
  }, []);
  return (
    <div className="mx-auto flex max-inline-page flex-col gap-7 px-gutter py-7">
      <h1 className="text-2xl font-semibold text-text">{words.heading}</h1>
      <Grid title={words.onPicture} picture={picture} panel={false} name={t} />
      <Grid title={words.onInitial} picture={undefined} panel name={t} />
    </div>
  );
}

function Grid({
  title,
  picture,
  panel,
  name,
}: {
  title: string;
  picture: string | undefined;
  panel: boolean;
  name: ReturnType<typeof useTranslations<"profile.frames">>;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-text">{title}</h2>
      {/* Wider than a phone: it scrolls sideways on its own, and the
          keyboard can reach it to scroll it. */}
      <div
        role="region"
        aria-label={title}
        tabIndex={0}
        className={
          panel
            ? "overflow-x-auto rounded-panel border border-border-strong bg-surface p-4"
            : "overflow-x-auto"
        }
      >
        <table className="border-separate border-spacing-3">
          <thead>
            <tr>
              <th scope="col" className="text-start text-sm font-medium text-text-dim">
                {words.frameColumn}
              </th>
              {SIZES.map(([size, pixels]) => (
                <th key={size} scope="col" className="text-sm font-medium text-text-dim">
                  {words.sizeColumn(pixels)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ...FRAME_IDS.map((id) => ({ key: id, label: name(`name.${id}`), frame: id })),
              { key: "none", label: words.noFrame, frame: null },
              // As if a later migration added a frame this code has no look for.
              { key: "unknown", label: words.unknownFrame, frame: "ring-gold" },
            ].map((row) => (
              <tr key={row.key} data-row={row.key}>
                <th scope="row" className="text-start text-sm font-normal text-text">
                  {row.label}
                </th>
                {SIZES.map(([size]) => (
                  <td key={size} className="text-center align-middle">
                    <Avatar
                      name={words.sampleName}
                      src={picture}
                      size={size}
                      alt=""
                      frame={row.frame}
                      eager
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
