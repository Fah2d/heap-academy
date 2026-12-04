"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { type DisplayNameProblem, parseDisplayName } from "@/domain/display-name";
import { useTranslations } from "next-intl";
import { Button, Field, Input, Notice } from "@/ui";

type Answer = { ok: true } | { ok: false; error: string };

/** The display name, edited in place (docs/spec/03-experience.md section 5.5; FR-PRF-02). */
export function DisplayName({
  name,
  updateProfile,
}: {
  name: string;
  updateProfile: (input: { displayName: string }) => Promise<Answer>;
}) {
  const t = useTranslations("profile");
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  // Set on leaving the form, so focus returns to the button that opened it.
  const [closed, setClosed] = useState(false);
  const [draft, setDraft] = useState(name);
  // The name just saved, shown while the page renders again with it.
  const [saved, setSaved] = useState<string | null>(null);
  const shown = saved ?? name;
  const [problem, setProblem] = useState<DisplayNameProblem | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function open() {
    setDraft(shown);
    setProblem(null);
    setFailure(null);
    setEditing(true);
  }

  function close() {
    setEditing(false);
    setClosed(true);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const parsed = parseDisplayName(draft);
    if (!parsed.ok) {
      setProblem(parsed.problem);
      return;
    }
    setFailure(null);
    startTransition(async () => {
      let answer: Answer;
      try {
        answer = await updateProfile({ displayName: parsed.value });
      } catch {
        answer = { ok: false, error: "unavailable" };
      }
      if (!answer.ok) {
        setFailure(answer.error === "not_signed_in" ? t("signedOut") : t("saveFailed"));
        return;
      }
      setSaved(parsed.value);
      router.refresh();
      close();
    });
  }

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        {/* The learner's name is content, not metadata (WP-9.1 design review, m8). */}
        <p className="text-lg font-medium break-words text-text">{shown}</p>
        <Button variant="secondary" onPress={open} autoFocus={closed}>
          {t("changeName")}
        </Button>
      </div>
    );
  }
  return (
    <form noValidate onSubmit={save} className="flex max-inline-prose flex-col items-start gap-3">
      <Field
        label={t("nameLabel")}
        value={draft}
        onChange={(value) => {
          setDraft(value);
          setProblem(null);
        }}
        autoFocus
        autoComplete="nickname"
        {...(problem === null
          ? { isInvalid: false as const }
          : { isInvalid: true as const, errorMessage: t(`nameProblem.${problem}`) })}
      >
        <Input />
      </Field>
      {failure !== null && (
        <Notice kind="error" kindLabel={t("errorLabel")} announce="assertive">
          {failure}
        </Notice>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" isPending={pending}>
          {pending ? t("savingName") : t("saveName")}
        </Button>
        <Button variant="secondary" onPress={close} isDisabled={pending}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
