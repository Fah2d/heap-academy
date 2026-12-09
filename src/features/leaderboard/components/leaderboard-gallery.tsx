"use client";

import { leaderboardGallery as words } from "@/messages/gallery";
import type { PanelState, ShownList, ShownRow } from "../types";
import { LeaderboardView } from "./leaderboard-view";
import { type MembershipActions, MembershipPanel } from "./membership-panel";

export const GALLERY_LISTS = [
  "fifty",
  "one",
  "empty",
  "failed",
  "long-names",
  "viewer-in",
  "viewer-below",
] as const;
export type GalleryList = (typeof GALLERY_LISTS)[number];

export const GALLERY_PANELS = [
  "guest",
  "not-joined",
  "need-xp",
  "name-hidden",
  "listed",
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

const sample = (place: number, over: Partial<ShownRow> = {}): ShownRow => ({
  place,
  name: words.sampleNames[(place - 1) % words.sampleNames.length] ?? words.viewerName,
  // Falls by place, and stays above 0.
  xp: 600 - place * 10,
  picture: undefined,
  isViewer: false,
  ...over,
});
const fifty = (): ShownRow[] => Array.from({ length: 50 }, (_, index) => sample(index + 1));

function listOf(state: GalleryList): ShownList {
  switch (state) {
    case "fifty":
      return { ok: true, rows: fifty(), own: null };
    case "one":
      return { ok: true, rows: [sample(1)], own: null };
    case "empty":
      return { ok: true, rows: [], own: null };
    case "failed":
      return { ok: false };
    case "long-names":
      return {
        ok: true,
        rows: words.longNames.map((name, index) => sample(index + 1, { name })),
        own: null,
      };
    case "viewer-in":
      return {
        ok: true,
        rows: fifty().map((entry) =>
          entry.place === 4 ? { ...entry, name: words.viewerName, isViewer: true } : entry,
        ),
        own: null,
      };
    case "viewer-below":
      return {
        ok: true,
        rows: fifty(),
        own: sample(73, { name: words.viewerName, xp: 15, isViewer: true }),
      };
    default:
      return state satisfies never;
  }
}

function panelOf(state: GalleryPanel): PanelState {
  switch (state) {
    case "guest":
      return { kind: "guest", signInHref: "/sign-in?returnTo=%2Fleaderboard" };
    case "not-joined":
      return {
        kind: "not-joined",
        name: words.viewerName,
        picture: undefined,
        profileHref: "/dev/profile",
      };
    case "need-xp":
      return { kind: "need-xp" };
    case "name-hidden":
      return { kind: "name-hidden", profileHref: "/dev/profile" };
    case "listed":
      return { kind: "listed", name: words.viewerName, place: 4 };
    case "blocked":
      return { kind: "blocked" };
    case "unavailable":
      return { kind: "unavailable" };
    default:
      return state satisfies never;
  }
}

function actionsFor(answer: GalleryAnswer): MembershipActions {
  const respond = () => {
    if (answer === "hangs") return new Promise<never>(() => undefined);
    if (answer === "succeeds") return Promise.resolve({ ok: true as const, value: null });
    return Promise.resolve({
      ok: false as const,
      error: answer === "fails" ? "unavailable" : answer,
    });
  };
  return { join: respond, leave: respond };
}

/**
 * The leaderboard's states with sample learners (`/dev/leaderboard`): every
 * list and panel of docs/spec/15-leaderboard-and-frames-plan.md sections 2.3
 * and 2.4, with answers that stay pending, succeed, fail or are refused. The
 * view, the panel and the dialogs are the real components.
 */
export function LeaderboardGallery({
  list,
  panel,
  answer,
}: {
  list: GalleryList;
  panel: GalleryPanel;
  answer: GalleryAnswer;
}) {
  return (
    <LeaderboardView
      list={listOf(list)}
      panel={<MembershipPanel state={panelOf(panel)} actions={actionsFor(answer)} />}
    />
  );
}
