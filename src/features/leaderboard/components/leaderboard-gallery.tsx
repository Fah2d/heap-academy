"use client";

import { useState } from "react";
import { FRAME_IDS } from "@/domain/frames";
import { leaderboardGallery as words } from "@/messages/gallery";
import type { PanelState, ShownList, ShownRow } from "../types";
import type { GalleryAnswer, GalleryList, GalleryPanel } from "./gallery-states";
import { LeaderboardView } from "./leaderboard-view";
import { type MembershipActions, MembershipPanel } from "./membership-panel";

const sample = (place: number, over: Partial<ShownRow> = {}): ShownRow => ({
  place,
  name: words.sampleNames[(place - 1) % words.sampleNames.length] ?? words.viewerName,
  // Falls by place, and stays above 0.
  xp: 600 - place * 10,
  picture: undefined,
  frame: null,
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
    case "framed":
      // Each of the eight frames once in the first rows, the viewer among
      // them in one, and the rest bare, so framed and bare rows line up.
      return {
        ok: true,
        rows: fifty().map((entry, index) => ({
          ...entry,
          frame: FRAME_IDS[index] ?? null,
          ...(entry.place === 4 && { name: words.viewerName, isViewer: true }),
        })),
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
      return { kind: "guest", signInHref: SIGN_IN };
    case "not-joined":
      return {
        kind: "not-joined",
        name: words.viewerName,
        picture: undefined,
        frame: "split-mint-violet",
        profileHref: "/dev/profile",
      };
    case "need-xp":
      return { kind: "need-xp" };
    case "name-hidden":
      return { kind: "name-hidden", profileHref: "/dev/profile" };
    case "listed":
      return { kind: "listed", name: words.viewerName, place: 4 };
    case "listed-below":
      return { kind: "listed", name: words.viewerName, place: 73 };
    case "blocked":
      return { kind: "blocked" };
    case "unavailable":
      return { kind: "unavailable" };
    default:
      return state satisfies never;
  }
}

const SIGN_IN = "/sign-in?returnTo=%2Fleaderboard";

/** The list without the viewer's row, numbered again from 1. */
function withoutViewer(shown: ShownList): ShownList {
  if (!shown.ok) return shown;
  return {
    ok: true,
    rows: shown.rows
      .filter((row) => !row.isViewer)
      .map((row, index) => ({ ...row, place: index + 1 })),
    own: null,
  };
}

/**
 * The gallery's answers. One that succeeds moves the panel on as the real
 * page's fresh standing would: a join to listed, a leave to not joined.
 */
function actionsFor(answer: GalleryAnswer, moveTo: (state: PanelState) => void): MembershipActions {
  const respond = (next: PanelState) => () => {
    if (answer === "hangs") return new Promise<never>(() => undefined);
    if (answer === "succeeds") {
      moveTo(next);
      return Promise.resolve({ ok: true as const, value: null });
    }
    return Promise.resolve({
      ok: false as const,
      error: answer === "fails" ? "unavailable" : answer,
    });
  };
  return { join: respond(panelOf("listed")), leave: respond(panelOf("not-joined")) };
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
  const [state, setState] = useState(() => panelOf(panel));
  const [rows, setRows] = useState(() => listOf(list));
  const [actions] = useState(() =>
    actionsFor(answer, (next) => {
      setState(next);
      // A learner who left is not in the list they see.
      if (next.kind === "not-joined") setRows(withoutViewer);
    }),
  );
  return (
    <LeaderboardView
      list={rows}
      panel={<MembershipPanel state={state} actions={actions} signInHref={SIGN_IN} />}
    />
  );
}
