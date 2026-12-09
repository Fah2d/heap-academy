"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useState, useTransition } from "react";
import type { FrameId, FrameOffer } from "@/domain/frames";
import type { Translator } from "@/messages/translator";
import { Avatar, Button, ConfirmDialog, Link, Notice, Status } from "@/ui";

/** One frame's card, as the shop shows it: the server works out the offer. */
export type ShopCard = { id: FrameId; price: number; offer: FrameOffer };

/** What a buy or a wear answers: the action wrapper's result. */
type Answer = { ok: true; value: unknown } | { ok: false; error: string };

export type FrameActions = {
  buyFrame: (input: { frame: FrameId }) => Promise<Answer>;
  wearFrame: (input: { frame: FrameId | null }) => Promise<Answer>;
};

type Message = { kind: "success" | "error"; text: string; signIn?: boolean };

function failureWords(t: Translator<"profile.frames">, error: string): string {
  if (error === "not_enough_xp") return t("notEnough");
  if (error === "rate_limited") return t("rateLimited");
  if (error === "not_signed_in") return t("signedOut");
  return t("saveFailed");
}

/**
 * Frames, on the profile (docs/spec/15-leaderboard-and-frames-plan.md section
 * 3.4; FR-FRM-01 to FR-FRM-04): every frame on sale, each on a card with the
 * learner's own picture inside it, its name, its price and one state. No
 * primary button: buying is a secondary step on this page. After each change
 * the page is read again, so XP to spend, the cards and the header's picture
 * are right without a reload; the result is announced.
 */
export function FrameShop({
  name,
  picture,
  cards,
  actions,
  signInHref,
}: {
  name: string;
  /** The learner's own picture's address, or nothing for the initial. */
  picture: string | undefined;
  /** The frames on sale, in order, or null when they cannot be read. */
  cards: readonly ShopCard[] | null;
  actions: FrameActions;
  /** Sign in, and come back to the profile: offered when the sign-in has ended. */
  signInHref: string;
}) {
  const t = useTranslations("profile.frames");
  const account = useTranslations("account");
  const router = useRouter();
  const [message, setMessage] = useState<Message | null>(null);
  const [pendingId, setPendingId] = useState<FrameId | null>(null);
  const [pending, startTransition] = useTransition();
  // Each card's controls are described by its frame's name, so eight buttons
  // called Buy or Wear each say which frame they act on.
  const idPrefix = useId();
  const nameId = (id: FrameId) => `${idPrefix}-${id}`;

  function run(id: FrameId, call: () => Promise<Answer>, success: string) {
    setMessage(null);
    setPendingId(id);
    startTransition(async () => {
      let answer: Answer;
      try {
        answer = await call();
      } catch {
        answer = { ok: false, error: "unavailable" };
      }
      if (answer.ok) {
        setMessage({ kind: "success", text: success });
      } else {
        setMessage({
          kind: "error",
          text: failureWords(t, answer.error),
          signIn: answer.error === "not_signed_in",
        });
      }
      // Read again either way: a refusal means the page showed a balance or
      // a frame that changed somewhere else.
      if (answer.ok || answer.error !== "not_signed_in") router.refresh();
    });
  }

  const frameName = (id: FrameId) => t(`name.${id}`);

  function control(card: ShopCard): ReactNode {
    const busy = pending && pendingId === card.id;
    const locked = pending || message?.signIn === true;
    // The button being pressed says so in words; the others wait, faint.
    const label = (rest: string) => (busy ? t("saving") : rest);
    const described = { "aria-describedby": nameId(card.id) };
    switch (card.offer.kind) {
      case "wearing":
        return (
          <>
            <Status state="pass" label={t("wearing")} />
            {/* A quiet control, its words lined up with the card's. */}
            <div className="-ms-4">
              <Button
                variant="ghost"
                isPending={busy}
                isDisabled={locked && !busy}
                {...described}
                onPress={() => {
                  run(card.id, () => actions.wearFrame({ frame: null }), t("tookOff"));
                }}
              >
                {label(t("takeOff"))}
              </Button>
            </div>
          </>
        );
      case "owned":
        return (
          <Button
            variant="secondary"
            isPending={busy}
            isDisabled={locked && !busy}
            {...described}
            onPress={() => {
              run(
                card.id,
                () => actions.wearFrame({ frame: card.id }),
                t("nowWearing", { frame: frameName(card.id) }),
              );
            }}
          >
            {label(t("wear"))}
          </Button>
        );
      case "can-buy":
        return (
          <ConfirmDialog
            trigger={
              <Button
                variant="secondary"
                isPending={busy}
                isDisabled={locked && !busy}
                {...described}
              >
                {label(t("buy"))}
              </Button>
            }
            title={t("buyTitle", { frame: frameName(card.id), price: card.price })}
            body={t("buyBody", { left: card.offer.left })}
            confirmLabel={t("buy")}
            cancelLabel={t("cancel")}
            onConfirm={() => {
              run(
                card.id,
                () => actions.buyFrame({ frame: card.id }),
                t("bought", { frame: frameName(card.id) }),
              );
            }}
          />
        );
      case "short":
        return (
          <p className="text-sm text-text-dim">{t("need", { missing: card.offer.missing })}</p>
        );
      default: {
        const unknown: never = card.offer;
        throw new Error(`unknown offer ${JSON.stringify(unknown)}`);
      }
    }
  }

  return (
    <section aria-labelledby="profile-frames" className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h2 id="profile-frames" className="text-xl font-semibold text-text">
          {t("heading")}
        </h2>
        <p className="max-inline-prose text-base text-text-dim">{t("intro")}</p>
      </div>
      {cards === null ? (
        <Notice kind="error" kindLabel={t("errorLabel")}>
          {t("loadFailed")}
        </Notice>
      ) : (
        <ul aria-labelledby="profile-frames" className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {cards.map((card) => (
            <li
              key={card.id}
              className="flex flex-col items-start gap-3 rounded-panel border border-border-strong bg-surface p-4"
            >
              {/* The learner's own picture in the frame; the card's words name it. */}
              <Avatar name={name} src={picture} size="shop" alt="" frame={card.id} />
              <div className="flex flex-col gap-1">
                <p id={nameId(card.id)} className="text-base font-medium text-text">
                  {frameName(card.id)}
                </p>
                <p className="text-sm text-text-dim tabular-nums">
                  {t("price", { price: card.price })}
                </p>
              </div>
              <div className="mbs-auto flex flex-col items-start gap-1">{control(card)}</div>
            </li>
          ))}
        </ul>
      )}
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
    </section>
  );
}
