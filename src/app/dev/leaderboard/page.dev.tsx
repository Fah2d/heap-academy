import type { Metadata } from "next";
import {
  GALLERY_ANSWERS,
  GALLERY_LISTS,
  GALLERY_PANELS,
  LeaderboardGallery,
} from "@/features/leaderboard";
import { leaderboardGallery } from "@/messages/gallery";

// Development only. The `.dev.tsx` extension is a page extension in
// development alone (next.config.ts), so the production build has no route here.
export const metadata: Metadata = {
  title: leaderboardGallery.title,
  robots: { index: false },
};

type Param = string | string[] | undefined;

function pick<Value extends string>(
  choices: readonly Value[],
  given: Param,
  fallback: Value,
): Value {
  return choices.find((choice) => choice === given) ?? fallback;
}

export default async function LeaderboardStatesPage({
  searchParams,
}: {
  searchParams: Promise<{ list?: Param; panel?: Param; answer?: Param }>;
}) {
  const { list, panel, answer } = await searchParams;
  return (
    <LeaderboardGallery
      list={pick(GALLERY_LISTS, list, "fifty")}
      panel={pick(GALLERY_PANELS, panel, "guest")}
      answer={pick(GALLERY_ANSWERS, answer, "succeeds")}
    />
  );
}
