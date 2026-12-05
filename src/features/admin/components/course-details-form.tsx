"use client";

import { type FormEvent, useId, useRef, useState, useTransition } from "react";
import {
  type CourseDetails,
  type CourseField,
  type CourseFields,
  checkCourseFields,
  MAX_OUTCOMES,
} from "@/domain/admin/course-details";
import { courseEditor as words, structure } from "@/messages/admin";
import { Button, Field, Input, Notice } from "@/ui";
import type { AdminAction } from "../types";
import { useFocusAfterCommit } from "./focus-after-commit";
import { useLeaveWarning } from "./leave-warning";
import { settle, structureFailureText } from "./structure-controls";

// A new course (docs/spec/03-experience.md section 7.3, FR-ADM-03): title,
// address, summary and up to five outcomes in English. The Arabic text, the
// track, the level and whether it shows as soon are set in the course editor,
// which opens next; a new course starts as a Python course for beginners with
// no Arabic, not shown on the catalog. While there
// are unsaved changes, leaving asks first.

export type SaveCourseInput =
  { details: CourseDetails } | { id: string; loadedAt: string; details: CourseDetails };

export type SaveCourse = AdminAction<SaveCourseInput, { id: string; updatedAt?: string }>;

export type CourseDetailsFormProps = {
  save: SaveCourse;
  /** A course was created: open its editor. */
  onCreated: (id: string) => void;
};

/** The five outcome lines the form shows, filled from the saved outcomes. */
export function outcomeLines(outcomes: readonly string[]): string[] {
  return Array.from({ length: MAX_OUTCOMES }, (_, index) => outcomes[index] ?? "");
}

/** The first field marked invalid, which takes focus so its message is read. */
const FIRST_INVALID = "input[aria-invalid='true']";

/** A new course before anything is typed. */
const EMPTY: CourseFields = {
  title: "",
  slug: "",
  summary: "",
  outcomes: outcomeLines([]),
  titleAr: "",
  summaryAr: "",
  outcomesAr: outcomeLines([]),
  track: "python",
  level: "beginner",
  announced: false,
};

const typedAnything = (fields: CourseFields) =>
  fields.title !== "" ||
  fields.slug !== "" ||
  fields.summary !== "" ||
  fields.outcomes.some((line) => line !== "");

type Invalid = { field: CourseField; index?: number }[];

export function CourseDetailsForm({ save, onCreated }: CourseDetailsFormProps) {
  const [fields, setFields] = useState<CourseFields>(EMPTY);
  const [invalid, setInvalid] = useState<Invalid>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [slugTaken, setSlugTaken] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const focusAfterCommit = useFocusAfterCommit(form);
  const outcomesHintId = useId();

  const leave = useLeaveWarning(typedAnything(fields), words.unsavedWarning);

  const isInvalid = (field: CourseField, index?: number) =>
    invalid.some((entry) => entry.field === field && entry.index === index);

  function edit(next: Partial<CourseFields>) {
    setFields((current) => ({ ...current, ...next }));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure(null);
    setSlugTaken(false);
    const checked = checkCourseFields(fields);
    if (!checked.ok) {
      setInvalid(checked.invalid);
      focusAfterCommit(FIRST_INVALID);
      return;
    }
    setInvalid([]);
    const { details } = checked;
    startTransition(async () => {
      const outcome = await settle(() => save({ details }));
      if (!outcome.ok) {
        if (outcome.error === "slug_taken") {
          // The Address field's own error, where the owner fixes it.
          setSlugTaken(true);
          focusAfterCommit(FIRST_INVALID);
          return;
        }
        setFailure(structureFailureText(outcome.error));
        return;
      }
      // The new course's editor opens; nothing is left unsaved here.
      leave.release();
      onCreated(outcome.value.id);
    });
  }

  return (
    <form ref={form} noValidate onSubmit={onSubmit} className="flex max-w-prose flex-col gap-5">
      <Field
        label={words.titleLabel}
        help={words.titleHint}
        value={fields.title}
        onChange={(title) => edit({ title })}
        isInvalid={isInvalid("title")}
        errorMessage={words.fieldInvalid.title}
      >
        <Input />
      </Field>
      <Field
        label={words.slugLabel}
        help={words.slugHint}
        value={fields.slug}
        onChange={(slug) => {
          setSlugTaken(false);
          edit({ slug });
        }}
        isInvalid={slugTaken || isInvalid("slug")}
        errorMessage={slugTaken ? structure.failure.slug_taken : words.fieldInvalid.slug}
      >
        <Input />
      </Field>
      <Field
        label={words.summaryLabel}
        help={words.summaryHint}
        value={fields.summary}
        onChange={(summary) => edit({ summary })}
        isInvalid={isInvalid("summary")}
        errorMessage={words.fieldInvalid.summary}
      >
        <Input />
      </Field>
      <fieldset aria-describedby={outcomesHintId} className="flex flex-col gap-4">
        <legend className="pbe-1 text-base font-medium text-text">{words.outcomesLabel}</legend>
        <p id={outcomesHintId} className="text-sm text-text-muted">
          {words.outcomesHint}
        </p>
        {fields.outcomes.map((line, index) => (
          <Field
            // The five lines never move, so their place is their identity.
            key={index}
            label={words.outcomeLabel(index + 1)}
            value={line}
            onChange={(value) =>
              edit({ outcomes: fields.outcomes.map((old, at) => (at === index ? value : old)) })
            }
            isInvalid={isInvalid("outcome", index)}
            errorMessage={words.fieldInvalid.outcome}
          >
            <Input />
          </Field>
        ))}
      </fieldset>
      {failure !== null && (
        <Notice kind="error" kindLabel={structure.errorLabel} announce="assertive">
          {failure}
        </Notice>
      )}
      <div>
        <Button type="submit" variant="primary" isPending={pending}>
          {pending ? words.creating : words.create}
        </Button>
      </div>
    </form>
  );
}
