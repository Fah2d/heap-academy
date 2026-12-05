"use client";

import {
  type ComponentType,
  type FormEvent,
  useActionState,
  useEffect,
  useState,
  useTransition,
} from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import type { Translator } from "@/messages/translator";
import { Button, Field, Input, LiveRegion, Notice } from "@/ui";
import type { ActionOutcome, StartGoogleState } from "../types";
import { BotChallenge, type BotChallengeProps } from "./bot-challenge";

// The sign-in view (docs/spec/03-experience.md sections 5.4 and 8; FR-AUTH-01
// to FR-AUTH-04, FR-AUTH-06). One column: Google's button, then the email
// code. In an in-app browser the email code leads and a sentence says why.
// States: sending, verifying, wrong or expired code, too many attempts,
// provider down, challenge not loaded, Google failed.

/** Seconds before a new code may be asked for: the provider's limit (supabase/config.toml). */
export const RESEND_SECONDS = 60;

export type SignInActions = {
  requestEmailCode: (input: {
    email: string;
    challengeToken: string;
  }) => Promise<ActionOutcome<null>>;
  verifyEmailCode: (input: {
    email: string;
    code: string;
    returnTo: string;
  }) => Promise<ActionOutcome<{ returnTo: string }>>;
  startGoogleSignIn: (previous: StartGoogleState, form: FormData) => Promise<StartGoogleState>;
};

export type SignInViewProps = {
  returnTo: string;
  inAppBrowser: boolean;
  googleFailed: boolean;
  challengeSiteKey: string;
  actions: SignInActions;
  /** Where the browser goes after sign-in. A full navigation, so every page renders signed in. */
  navigate?: (path: string) => void;
  Challenge?: ComponentType<BotChallengeProps>;
};

type Step = { name: "email" } | { name: "code"; email: string };
type Message = { kind: "error" | "information" | "success"; text: string };

function sendFailureText(t: Translator<"signIn">, error: string): string {
  switch (error) {
    case "rate_limited":
      return t("sendRateLimited");
    case "challenge_failed":
      return t("challengeFailed");
    default:
      return t("unavailable");
  }
}

function verifyFailureText(t: Translator<"signIn">, error: string): string {
  switch (error) {
    case "rate_limited":
      return t("tooManyAttempts");
    default:
      return t("unavailable");
  }
}

/**
 * An action that could not be reached at all (the network dropped, or the
 * server failed) shows the provider-down notice instead of replacing the
 * page with the error page.
 */
async function settle<Value>(call: Promise<ActionOutcome<Value>>): Promise<ActionOutcome<Value>> {
  try {
    return await call;
  } catch {
    return { ok: false, error: "unavailable" };
  }
}

function noticeLabel(t: Translator<"signIn">, kind: Message["kind"]): string {
  return t(`${kind}Label`);
}

export function SignInView({
  returnTo,
  inAppBrowser,
  googleFailed,
  challengeSiteKey,
  actions,
  navigate = (path) => window.location.assign(path),
  Challenge = BotChallenge,
}: SignInViewProps) {
  const t = useTranslations("signIn");
  const [step, setStep] = useState<Step>({ name: "email" });
  const [email, setEmail] = useState("");
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [code, setCode] = useState("");
  const [codeInvalid, setCodeInvalid] = useState(false);
  // The auth service refused the code: the field is marked invalid and says
  // why, as DESIGN.md section 4.5 asks of an invalid field.
  const [codeRejected, setCodeRejected] = useState(false);
  // Each refusal renders a new alert, so the same code refused twice is
  // announced twice.
  const [rejections, setRejections] = useState(0);
  const [message, setMessage] = useState<Message | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [challengeReset, setChallengeReset] = useState(0);
  const [challengeMissing, setChallengeMissing] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [showGoogle, setShowGoogle] = useState(!inAppBrowser);
  // Set when the learner's own action removes the control that had focus,
  // so focus lands on the field or button they need next.
  const [focusEmail, setFocusEmail] = useState(false);
  const [focusGoogle, setFocusGoogle] = useState(false);
  const [pending, startTransition] = useTransition();
  const [pendingKind, setPendingKind] = useState<"send" | "verify" | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  function sendCode(address: string, resend: boolean) {
    if (token === null) {
      setMessage({ kind: "error", text: t("challengeNeeded") });
      return;
    }
    const challengeToken = token;
    // A token can be used once: it is dropped now, and the widget, reset or
    // mounted anew, hands out the next one.
    setToken(null);
    setPendingKind("send");
    startTransition(async () => {
      const result = await settle(actions.requestEmailCode({ email: address, challengeToken }));
      setChallengeReset((count) => count + 1);
      setPendingKind(null);
      if (result.ok) {
        setCooldown(RESEND_SECONDS);
        setCode("");
        setCodeRejected(false);
        setMessage(resend ? { kind: "success", text: t("resent") } : null);
        setStep({ name: "code", email: address });
        return;
      }
      if (result.error === "invalid_input") {
        setEmailInvalid(true);
        setMessage(null);
        return;
      }
      setMessage({ kind: "error", text: sendFailureText(t, result.error) });
    });
  }

  function onEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (!address.includes("@")) {
      setEmailInvalid(true);
      return;
    }
    setEmailInvalid(false);
    sendCode(address, false);
  }

  function onCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step.name !== "code") return;
    const digits = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(digits)) {
      setCodeInvalid(true);
      return;
    }
    setCodeInvalid(false);
    setPendingKind("verify");
    startTransition(async () => {
      const result = await settle(
        actions.verifyEmailCode({ email: step.email, code: digits, returnTo }),
      );
      setPendingKind(null);
      if (result.ok) {
        navigate(result.value.returnTo);
        return;
      }
      if (result.error === "invalid_input") {
        setCodeInvalid(true);
        setMessage(null);
        return;
      }
      if (result.error === "code_rejected") {
        setCodeRejected(true);
        setRejections((count) => count + 1);
        setMessage(null);
        return;
      }
      setMessage({ kind: "error", text: verifyFailureText(t, result.error) });
    });
  }

  const challenge = challengeMissing ? (
    <Notice kind="error" kindLabel={t("errorLabel")} announce="assertive">
      {t("challengeNotLoaded")}
    </Notice>
  ) : (
    <div className="flex flex-col gap-2">
      {/* Kept in the layout when hidden, so the button below does not move. */}
      <p className={token === null ? "text-sm text-text-muted" : "invisible text-sm"}>
        {t("challengeLoading")}
      </p>
      <Challenge
        siteKey={challengeSiteKey}
        onToken={setToken}
        onLoadFailed={() => setChallengeMissing(true)}
        resetKey={challengeReset}
      />
    </div>
  );

  const notice = message !== null && (
    <Notice
      kind={message.kind}
      kindLabel={noticeLabel(t, message.kind)}
      announce={message.kind === "error" ? "assertive" : "polite"}
    >
      {message.text}
    </Notice>
  );

  const emailSection =
    step.name === "email" ? (
      <section aria-labelledby="sign-in-email" className="flex flex-col gap-5">
        <h2 id="sign-in-email" className="text-lg font-semibold text-text">
          {t("emailHeading")}
        </h2>
        <form noValidate onSubmit={onEmailSubmit} className="flex flex-col gap-5">
          <Field
            label={t("emailLabel")}
            help={t("emailDescription")}
            type="email"
            name="email"
            autoComplete="email"
            isRequired
            value={email}
            onChange={(value) => {
              setEmail(value);
              setEmailInvalid(false);
            }}
            isInvalid={emailInvalid}
            errorMessage={t("emailInvalid")}
            autoFocus={focusEmail}
          >
            <Input ltr />
          </Field>
          {challenge}
          {notice}
          <Button type="submit" variant="primary" isDisabled={pending}>
            {pendingKind === "send" ? t("sending") : t("sendCode")}
          </Button>
        </form>
      </section>
    ) : (
      <section aria-labelledby="sign-in-code" className="flex flex-col gap-5">
        <h2 id="sign-in-code" className="text-lg font-semibold text-text">
          {t("codeHeading")}
        </h2>
        {/* The address reads left to right inside an Arabic sentence too, so a
            hyphen or a dot in it cannot reorder its parts. */}
        <p className="text-base text-text-muted">
          {t.rich("codeSentTo", {
            email: step.email,
            address: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
          })}
        </p>
        <form noValidate onSubmit={onCodeSubmit} className="flex flex-col gap-5">
          <Field
            label={t("codeLabel")}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={32}
            value={code}
            onChange={(value) => {
              setCode(value);
              setCodeInvalid(false);
              setCodeRejected(false);
            }}
            isInvalid={codeInvalid || codeRejected}
            errorMessage={codeRejected ? t("codeRejected") : t("codeInvalid")}
            // The code step replaces the email form, so focus moves to the
            // field the learner needs next.
            autoFocus
          >
            <Input ltr />
          </Field>
          {/* The field shows the refusal; this says it once to a screen reader.
              The wrapper takes it out of the form's flow, so it adds no gap. */}
          {codeRejected && (
            <div key={rejections} className="sr-only">
              <LiveRegion role="alert">
                <p>{t("codeRejected")}</p>
              </LiveRegion>
            </div>
          )}
          {notice}
          <Button type="submit" variant="primary" isDisabled={pending}>
            {pendingKind === "verify" ? t("verifying") : t("verify")}
          </Button>
        </form>
        <div className="flex flex-col gap-3">
          {/* The check is needed only for a new code, so it appears when one
              may be asked for. */}
          {cooldown === 0 && challenge}
          <Button
            variant="secondary"
            isDisabled={pending || cooldown > 0}
            onPress={() => sendCode(step.email, true)}
          >
            {pendingKind === "send" ? t("sending") : t("resend")}
          </Button>
          {cooldown > 0 && (
            <p className="text-sm text-text-muted" aria-live="off">
              {t("resendWait", { seconds: cooldown })}
            </p>
          )}
          <Button
            variant="secondary"
            isDisabled={pending}
            onPress={() => {
              setStep({ name: "email" });
              setMessage(null);
              setCodeInvalid(false);
              setCodeRejected(false);
              setFocusEmail(true);
            }}
          >
            {t("changeEmail")}
          </Button>
        </div>
      </section>
    );

  const googleSection = showGoogle && (
    <GoogleSection
      returnTo={returnTo}
      startGoogleSignIn={actions.startGoogleSignIn}
      focusOnMount={focusGoogle}
    />
  );

  return (
    // One card (docs/spec/10-redesign-plan.md section 3): the email and its
    // code first, Google under them.
    <div className="mx-auto w-full max-w-dialog px-gutter py-7">
      <div className="flex flex-col gap-6 rounded-panel border border-border-strong bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-3">
          <h1 className="text-xl font-semibold text-text">{t("title")}</h1>
          <p className="text-base text-text-muted">{t("intro")}</p>
        </div>
        {googleFailed && (
          <Notice kind="error" kindLabel={t("errorLabel")}>
            {t("googleFailed")}
          </Notice>
        )}
        {inAppBrowser ? (
          <>
            <Notice kind="information" kindLabel={t("informationLabel")}>
              {t("inAppBrowser")}
            </Notice>
            {emailSection}
            {showGoogle ? (
              googleSection
            ) : (
              <Button
                variant="secondary"
                onPress={() => {
                  setShowGoogle(true);
                  setFocusGoogle(true);
                }}
              >
                {t("showGoogle")}
              </Button>
            )}
          </>
        ) : (
          <>
            {emailSection}
            {googleSection}
          </>
        )}
      </div>
    </div>
  );
}

function GoogleSection({
  returnTo,
  startGoogleSignIn,
  focusOnMount,
}: {
  returnTo: string;
  startGoogleSignIn: SignInActions["startGoogleSignIn"];
  focusOnMount: boolean;
}) {
  const t = useTranslations("signIn");
  const [state, formAction, pending] = useActionState(startGoogleSignIn, { failed: false });
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="returnTo" value={returnTo} />
      {/* Google's own dark button, unaltered (DESIGN.md section 8). The
          image carries Google's English words, so the button's name says the
          same in English on every page (WCAG 2.5.3), until Google's Arabic
          image is supplied. */}
      <button
        type="submit"
        lang="en"
        disabled={pending}
        // True only after the learner asked to see this button.
        autoFocus={focusOnMount}
        aria-label={t("google")}
        className="inline-flex min-h-target items-center self-start rounded-control disabled:cursor-not-allowed"
      >
        <Image
          src="/third-party/google/sign-in-with-google-dark.svg"
          alt=""
          width={180}
          height={40}
          unoptimized
        />
      </button>
      {pending && (
        <p role="status" className="text-sm text-text-muted">
          {t("googleOpening")}
        </p>
      )}
      {state.failed && !pending && (
        <Notice kind="error" kindLabel={t("errorLabel")} announce="assertive">
          {t("googleUnavailable")}
        </Notice>
      )}
    </form>
  );
}
