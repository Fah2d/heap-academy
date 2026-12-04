"use client";

import { type FormEvent, useState, useTransition } from "react";
import { deviceProgress } from "@/features/progress";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/messages/routing";
import type { Translator } from "@/messages/translator";
import { DELETE_CONFIRMATION } from "../confirmation";
import { Button, Dialog, DialogActions, Field, Input, Link, Notice } from "@/ui";

type Answer = { ok: true } | { ok: false; error: string };

export type DeleteAccountActions = {
  deleteAccount: (input: { confirmation: string }) => Promise<Answer>;
  /** Ends the session on this device and goes home. */
  signOut: () => Promise<void>;
};

function failureWords(t: Translator<"profile">, error: string): string {
  if (error === "sign_in_again") return t("deleteSignInAgain");
  if (error === "not_signed_in") return t("deleteSignedOut");
  return t("deleteFailed");
}

/** "Delete my account", confirmed by typing (FR-PRF-03; J-10). */
export function DeleteAccount({ deleteAccount, signOut }: DeleteAccountActions) {
  const t = useTranslations("profile");
  // Kept here so the dialog's title names the outcome once it is done.
  const [deleted, setDeleted] = useState(false);
  return (
    <Dialog
      trigger={<Button variant="destructive">{t("deleteAccount")}</Button>}
      title={deleted ? t("deletedTitle") : t("deleteTitle")}
    >
      {(close) => (
        <Confirm
          close={close}
          deleteAccount={deleteAccount}
          signOut={signOut}
          deleted={deleted}
          onDeleted={() => {
            setDeleted(true);
          }}
        />
      )}
    </Dialog>
  );
}

function Confirm({
  close,
  deleteAccount,
  signOut,
  deleted,
  onDeleted,
}: DeleteAccountActions & { close: () => void; deleted: boolean; onDeleted: () => void }) {
  const t = useTranslations("profile");
  const locale = useLocale();
  const [draft, setDraft] = useState("");
  const [mistyped, setMistyped] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm(event: FormEvent) {
    event.preventDefault();
    if (pending || deleted) return;
    if (draft !== DELETE_CONFIRMATION) {
      setMistyped(true);
      return;
    }
    setFailure(null);
    startTransition(async () => {
      let answer: Answer;
      try {
        answer = await deleteAccount({ confirmation: draft });
      } catch {
        answer = { ok: false, error: "unavailable" };
      }
      if (!answer.ok) {
        setFailure(failureWords(t, answer.error));
        return;
      }
      onDeleted();
      // As at sign-out: the next account here must not take these as its own.
      await deviceProgress().clear();
      await signOut();
    });
  }

  // Signing out goes home on its own; if it stalls, the link is the way out
  // (WP-9.1 design review, m9).
  if (deleted) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p role="status" className="text-base text-text">
          {t("deleted")}
        </p>
        <Link href={localizedPath(locale, "/")} variant="standalone">
          {t("deletedHome")}
        </Link>
      </div>
    );
  }
  return (
    <form noValidate onSubmit={confirm} className="flex flex-col gap-4">
      <p className="text-base text-text">{t("deleteWarning")}</p>
      <Field
        label={t("confirmLabel")}
        value={draft}
        onChange={(value) => {
          setDraft(value);
          setMistyped(false);
        }}
        autoFocus
        autoComplete="off"
        {...(mistyped
          ? { isInvalid: true as const, errorMessage: t("confirmProblem") }
          : { isInvalid: false as const })}
      >
        <Input />
      </Field>
      {failure !== null && (
        <Notice kind="error" kindLabel={t("errorLabel")} announce="assertive">
          {failure}
        </Notice>
      )}
      <DialogActions>
        <Button variant="secondary" surface="raised" onPress={close} isDisabled={pending}>
          {t("cancel")}
        </Button>
        <Button type="submit" variant="destructive" surface="raised" isPending={pending}>
          {pending ? t("deleting") : t("deleteAccount")}
        </Button>
      </DialogActions>
    </form>
  );
}
