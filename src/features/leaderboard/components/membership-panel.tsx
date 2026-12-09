"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useState, useTransition } from "react";
import { CONTACT_ADDRESS } from "@/messages/legal";
import type { Translator } from "@/messages/translator";
import { Avatar, Button, ConfirmDialog, Link, Notice } from "@/ui";
import type { PanelState } from "../types";
import { contactLink } from "./contact-link";

/** What a join or a leave answers: the action wrapper's result. */
type Answer = { ok: true; value: null } | { ok: false; error: string };

export type MembershipActions = {
  join: (input: Record<string, never>) => Promise<Answer>;
  leave: (input: Record<string, never>) => Promise<Answer>;
};

type Message = { kind: "success" | "error"; text: string; signIn?: boolean };

function failureWords(t: Translator<"leaderboard">, error: string): string {
  if (error === "rate_limited") return t("rateLimited");
  if (error === "not_signed_in") return t("signedOut");
  return t("saveFailed");
}

const panelBox =
  "flex flex-col items-start gap-4 rounded-panel border border-border-strong bg-surface p-5";

/**
 * The join panel (docs/spec/15-leaderboard-and-frames-plan.md section 2.4):
 * what a viewer sees about their own place, by who they are, and the one
 * step that joins or leaves. After a join or a leave the page is read again,
 * so the viewer's own row shows at once from their fresh standing. The
 * sentence that says where the viewer stands is a live region, so the new
 * state is announced; failures and leaving are announced as notices.
 */
export function MembershipPanel({
  state,
  actions,
  signInHref,
}: {
  state: PanelState;
  actions: MembershipActions;
  /** Sign in, and come back to the leaderboard: offered when the sign-in has ended. */
  signInHref: string;
}) {
  const t = useTranslations("leaderboard");
  const account = useTranslations("account");
  const router = useRouter();
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: "join" | "leave") {
    setMessage(null);
    startTransition(async () => {
      let answer: Answer;
      try {
        answer = await actions[action]({});
      } catch {
        answer = { ok: false, error: "unavailable" };
      }
      if (!answer.ok) {
        setMessage({
          kind: "error",
          text: failureWords(t, answer.error),
          signIn: answer.error === "not_signed_in",
        });
        return;
      }
      if (action === "leave") setMessage({ kind: "success", text: t("leave.done") });
      router.refresh();
    });
  }

  // A quiet control: its words line up with the sentence above, its target
  // reaching into the panel's padding (WP-15.2 design review 1).
  const leaveControl = (
    <div className="-ms-4">
      <ConfirmDialog
        trigger={
          <Button variant="ghost" isPending={pending}>
            {t("leave.action")}
          </Button>
        }
        title={t("leave.title")}
        body={t("leave.body")}
        confirmLabel={t("leave.action")}
        cancelLabel={t("cancel")}
        onConfirm={() => {
          run("leave");
        }}
      />
    </div>
  );

  let sentence: ReactNode = null;
  let identity: ReactNode = null;
  let failure: ReactNode = null;
  let control: ReactNode = null;
  switch (state.kind) {
    case "guest":
      sentence = t("guest");
      control = (
        <Link href={state.signInHref} variant="standalone" fullLoad>
          {account("signIn")}
        </Link>
      );
      break;
    case "not-joined": {
      // Beside the live region, not in it: a name is not news.
      identity = <Identity name={state.name} picture={state.picture} frame={state.frame} />;
      control = (
        <ConfirmDialog
          trigger={
            <Button variant="primary" isPending={pending}>
              {t("join.action")}
            </Button>
          }
          title={t("join.title")}
          body={t("join.body")}
          details={
            <div className="flex flex-col items-start gap-3">
              {/* Exactly as a row shows it to everyone. */}
              <div className="flex min-h-leaderboard-row w-full items-center rounded-panel border border-border-strong bg-surface px-4">
                <Identity name={state.name} picture={state.picture} frame={state.frame} />
              </div>
              <Link href={state.profileHref} variant="muted">
                {t("join.edit")}
              </Link>
            </div>
          }
          confirmLabel={t("join.action")}
          cancelLabel={t("cancel")}
          onConfirm={() => {
            run("join");
          }}
        />
      );
      break;
    }
    case "need-xp":
      sentence = t("join.needXp");
      control = leaveControl;
      break;
    case "name-hidden":
      sentence = t.rich("nameHidden", {
        link: (chunks) => (
          <Link href={state.profileHref} variant="inline">
            {chunks}
          </Link>
        ),
      });
      control = leaveControl;
      break;
    case "listed":
      sentence = t.rich("joined", {
        name: state.name,
        place: state.place,
        bdi: (chunks) => <bdi>{chunks}</bdi>,
      });
      control = leaveControl;
      break;
    case "blocked":
      sentence = t.rich("blocked", { email: CONTACT_ADDRESS, ltr: contactLink });
      break;
    case "unavailable":
      failure = (
        <Notice kind="error" kindLabel={t("errorLabel")}>
          {t("standingFailed")}
        </Notice>
      );
      break;
    default: {
      const unknown: never = state;
      throw new Error(`unknown panel state ${JSON.stringify(unknown)}`);
    }
  }

  // A standing that cannot be read is the notice alone, as a list that
  // cannot be read is (WP-15.2 design review 2).
  if (failure !== null) return failure;

  return (
    <div className={panelBox}>
      {identity}
      {/* Present from the first paint, and never taken out of the
          accessibility tree when empty (sr-only, not hidden), so the
          sentence a join or a leave brings is announced. */}
      <div role="status" className="text-base text-text empty:sr-only">
        {sentence}
      </div>
      {/* After the sign-in ended, Sign in is the one way on. */}
      {message?.signIn === true ? null : control}
      {message !== null && (
        <Notice
          kind={message.kind}
          kindLabel={message.kind === "error" ? t("errorLabel") : t("successLabel")}
          announce={message.kind === "error" ? "assertive" : "polite"}
          {...(message.signIn === true && {
            details: (
              <Link href={signInHref} variant="standalone" fullLoad>
                {account("signIn")}
              </Link>
            ),
          })}
        >
          {message.text}
        </Notice>
      )}
    </div>
  );
}

/** The viewer's picture, frame and name, as a leaderboard row draws them. */
function Identity({
  name,
  picture,
  frame,
}: {
  name: string;
  picture: string | undefined;
  frame: string | null;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} src={picture} size="row" alt="" eager frame={frame} />
      <bdi className="block min-w-0 truncate text-base text-text">{name}</bdi>
    </span>
  );
}
