"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { leaderboardAdmin as words } from "@/messages/admin";
import { Avatar, Button, ConfirmDialog, Notice } from "@/ui";

/** A learner as the owner's table shows them, named by a key that is not their user ID. */
export type AdminShownLearner = {
  /** The learner's key (server/learner-key.ts): the action's target. */
  key: string;
  name: string;
  xp: number;
  /** The listed learner's public picture address, or nothing for the initial. */
  picture: string | undefined;
  /** The frame a listed learner wears, or null; a removed learner shows none. */
  frame: string | null;
};

export type AdminLeaderboardView =
  | { ok: true; listed: (AdminShownLearner & { place: number })[]; removed: AdminShownLearner[] }
  | { ok: false };

type Answer = { ok: true; value: null } | { ok: false; error: string };

export type SetLeaderboardBlock = (input: { learner: string; blocked: boolean }) => Promise<Answer>;

type Message = { kind: "success" | "error"; text: string };

const cellBase = "border-be border-border px-3 py-2";
const cell = `${cellBase} text-start`;
const number = `${cellBase} text-end tabular-nums`;

/**
 * The Learners page's Leaderboard section (docs/spec/15-leaderboard-and-
 * frames-plan.md section 2.7; FR-LDB-04): the first 50 listed learners, each
 * removable behind a confirmation, and the removed learners, each allowed
 * again in one step. A removed learner shows the initial only. After a
 * change the page is read again.
 */
export function LeaderboardAdmin({
  view,
  setBlock,
}: {
  view: AdminLeaderboardView;
  setBlock: SetLeaderboardBlock;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, startTransition] = useTransition();

  function change(learner: AdminShownLearner, blocked: boolean) {
    setMessage(null);
    startTransition(async () => {
      let answer: Answer;
      try {
        answer = await setBlock({ learner: learner.key, blocked });
      } catch {
        answer = { ok: false, error: "unavailable" };
      }
      if (!answer.ok) {
        setMessage({
          kind: "error",
          text: answer.error === "not_found" ? words.notFound : words.saveFailed,
        });
        return;
      }
      setMessage({
        kind: "success",
        text: blocked ? words.removedDone(learner.name) : words.allowedDone(learner.name),
      });
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="admin-leaderboard" className="flex flex-col gap-4">
      <h2 id="admin-leaderboard" className="text-lg font-semibold text-text">
        {words.heading}
      </h2>
      {!view.ok ? (
        <Notice kind="error" kindLabel={words.errorLabel}>
          {words.loadFailed}
        </Notice>
      ) : (
        <>
          <p className="max-w-prose text-base text-text-dim">{words.intro}</p>
          {message !== null && (
            <Notice
              kind={message.kind}
              kindLabel={message.kind === "error" ? words.errorLabel : words.successLabel}
              announce={message.kind === "error" ? "assertive" : "polite"}
            >
              {message.text}
            </Notice>
          )}
          {view.listed.length === 0 ? (
            <p className="text-sm text-text-muted">{words.noneListed}</p>
          ) : (
            <table className="w-full max-w-page table-fixed border-collapse text-sm text-text">
              <caption className="sr-only">{words.listedCaption}</caption>
              <colgroup>
                <col className="w-1/12" />
                <col className="w-1/12" />
                <col className="w-5/12" />
                <col className="w-1/6" />
                <col className="w-1/4" />
              </colgroup>
              <thead>
                <tr className="text-text-muted">
                  <th scope="col" className={`${number} font-medium`}>
                    {words.columnPlace}
                  </th>
                  <th scope="col" className={`${cell} font-medium`}>
                    {words.columnPicture}
                  </th>
                  <th scope="col" className={`${cell} font-medium`}>
                    {words.columnName}
                  </th>
                  <th scope="col" className={`${number} font-medium`}>
                    {words.columnXp}
                  </th>
                  <th scope="col" className={`${cell} font-medium`}>
                    <span className="sr-only">{words.columnAction}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.listed.map((learner) => (
                  <tr key={learner.key}>
                    <td className={number}>{learner.place}</td>
                    <td className={cell}>
                      <Avatar
                        name={learner.name}
                        src={learner.picture}
                        size="header"
                        alt=""
                        frame={learner.frame}
                      />
                    </td>
                    <th scope="row" className={`${cell} font-normal`}>
                      {/* Inline, so a right-to-left name starts where the column starts. */}
                      <bdi className="inline-block max-w-full truncate align-bottom">
                        {learner.name}
                      </bdi>
                    </th>
                    <td className={number}>{words.xp(learner.xp)}</td>
                    <td className={cell}>
                      <ConfirmDialog
                        trigger={
                          <Button variant="destructive" size="sm" isDisabled={pending}>
                            <span aria-hidden="true">{words.remove}</span>
                            <span className="sr-only">{words.removeLabel(learner.name)}</span>
                          </Button>
                        }
                        title={words.removeTitle(learner.name)}
                        body={words.removeBody}
                        confirmLabel={words.remove}
                        cancelLabel={words.cancel}
                        destructive
                        onConfirm={() => {
                          change(learner, true);
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <h3 className="text-base font-semibold text-text">{words.removedHeading}</h3>
          {view.removed.length === 0 ? (
            <p className="text-sm text-text-muted">{words.noneRemoved}</p>
          ) : (
            <table className="w-full max-w-page table-fixed border-collapse text-sm text-text">
              <caption className="sr-only">{words.removedCaption}</caption>
              <colgroup>
                <col className="w-3/4" />
                <col className="w-1/4" />
              </colgroup>
              <thead>
                <tr className="text-text-muted">
                  <th scope="col" className={`${cell} font-medium`}>
                    {words.columnName}
                  </th>
                  <th scope="col" className={`${cell} font-medium`}>
                    <span className="sr-only">{words.columnAction}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.removed.map((learner) => (
                  <tr key={learner.key}>
                    <th scope="row" className={`${cell} font-normal`}>
                      <span className="flex min-w-0 items-center gap-3">
                        {/* The initial only: a removed learner's picture is shown nowhere. */}
                        <Avatar name={learner.name} size="header" alt="" />
                        <bdi className="block min-w-0 truncate">{learner.name}</bdi>
                      </span>
                    </th>
                    <td className={cell}>
                      <Button
                        variant="secondary"
                        size="sm"
                        isDisabled={pending}
                        onPress={() => {
                          change(learner, false);
                        }}
                      >
                        <span aria-hidden="true">{words.allow}</span>
                        <span className="sr-only">{words.allowLabel(learner.name)}</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
