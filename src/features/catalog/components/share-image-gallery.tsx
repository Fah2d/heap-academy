import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { shareGallery as m } from "@/messages/gallery";
import { SITE_ORIGIN } from "../site";

// Development only (src/app/dev/share/page.dev.tsx): the social preview image
// and the icons at their exact sizes (docs/spec/14-launch-gaps-plan.md
// sections 1.1 and 1.2), drawn with the tokens and the site's fonts so no
// colour and no font file is repeated. scripts/capture-brand-images.mjs
// photographs each `data-capture` element: the icons into src/app, the
// social image into public/.
//
// The image is in English for both languages (section 0): the words are the
// home page's heading and lede, which the dev page reads in English.

/** One image at its size, with its name above it. */
function Specimen({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-text">{label}</h2>
      {children}
    </section>
  );
}

export async function ShareImageGallery() {
  const t = await getTranslations();
  return (
    <div className="flex flex-col gap-6 py-6">
      <h1 className="text-3xl font-semibold text-text">{m.title}</h1>
      <p className="max-w-prose text-base text-text-dim">{m.intro}</p>

      <Specimen label={m.social}>
        <div
          data-capture="social"
          className="flex h-share-height w-share-width shrink-0 flex-col justify-between bg-bg p-share-margin"
        >
          <p className="flex items-center gap-share-gap text-share-wordmark font-semibold text-text">
            <span aria-hidden="true" className="size-share-mark rounded-share-mark bg-accent" />
            {t("shell.productName")}
          </p>
          <div className="flex flex-col gap-5">
            <p className="text-share-heading font-semibold text-text">
              {t("catalog.home.heading")}
            </p>
            <p className="text-share-lede text-text-dim">{t("catalog.home.lede")}</p>
          </div>
          <p className="font-mono text-share-address text-text-faint">
            {new URL(SITE_ORIGIN).host}
          </p>
        </div>
      </Specimen>

      <Specimen label={m.apple}>
        <div
          data-capture="apple-icon"
          className="flex size-apple-icon shrink-0 items-center justify-center bg-bg"
        >
          <span aria-hidden="true" className="size-apple-mark rounded-apple-mark bg-accent" />
        </div>
      </Specimen>

      <Specimen label={m.favicon}>
        {/* The mark alone, full bleed, as icon.svg draws it. The capture
            script clears the page's ground so its corners are transparent. */}
        <span
          data-capture="favicon"
          aria-hidden="true"
          className="block size-share-mark rounded-share-mark bg-accent"
        />
      </Specimen>
    </div>
  );
}
