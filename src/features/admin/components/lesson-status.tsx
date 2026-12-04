"use client";

import { useEffect, useId, useRef } from "react";
import { type ContentStatus, statusMoves } from "@/domain/admin/structure";
import { lessonStatus as words, structure } from "@/messages/admin";
import { Button, ConfirmDialog, Notice } from "@/ui";
import type { AdminAction } from "../types";

// The status of one lesson in the editor's Settings tab
// (docs/spec/10-redesign-plan.md section 5.2; docs/spec/03-experience.md
// section 7.6; FR-ADM-09): what it is now, who can see it, and the moves of
// docs/spec/04-content-system.md section 4.3 other than Publish, which is
// "Save and publish" in the header. Each move asks first and says what
// learners will see: moving back to draft, archiving, and restoring.

export type SetLessonStatusInput = { id: string; loadedAt: string; status: ContentStatus };
export type SetLessonStatus = AdminAction<SetLessonStatusInput, { updatedAt: string }>;

export type LessonStatusControlsProps = {
  status: ContentStatus;
  pending: boolean;
  /** A save is running: the moves wait, so they use the version it leaves. */
  busy: boolean;
  failure: string | null;
  /** The failure is a newer version or status: offer a reload. */
  stale: boolean;
  /** The status the last move reached, for the live region. */
  changed: ContentStatus | null;
  onMove: (to: ContentStatus) => void;
};

/** The question each move asks: archive, restore an archived lesson, or take one off the site. */
function question(from: ContentStatus, to: Exclude<ContentStatus, "published">) {
  if (to === "archived") return "archived" as const;
  return from === "archived" ? ("restore" as const) : ("draft" as const);
}

export function LessonStatusControls({
  status,
  pending,
  busy,
  failure,
  stale,
  changed,
  onMove,
}: LessonStatusControlsProps) {
  const headingId = useId();
  // The pressed button is gone after a move, so focus goes to the sentence
  // that says the new status.
  const statusLine = useRef<HTMLParagraphElement>(null);
  const focusStatus = useRef(false);
  useEffect(() => {
    if (!focusStatus.current) return;
    focusStatus.current = false;
    statusLine.current?.focus();
  }, [status]);
  useEffect(() => {
    if (failure !== null) focusStatus.current = false;
  }, [failure]);

  const move = (to: ContentStatus) => {
    focusStatus.current = true;
    onMove(to);
  };
  const moves = statusMoves(status).filter(
    (to): to is Exclude<ContentStatus, "published"> => to !== "published",
  );

  return (
    <div role="group" aria-labelledby={headingId} className="flex max-w-prose flex-col gap-4">
      <h2 id={headingId} className="text-lg font-semibold text-text">
        {words.heading}
      </h2>
      <p ref={statusLine} tabIndex={-1} className="text-base text-text">
        {words.now(words.name[status])} {words.explain[status]}
      </p>
      {failure !== null && (
        <div className="flex flex-col gap-3">
          <Notice kind="error" kindLabel={structure.errorLabel} announce="assertive">
            {failure}
          </Notice>
          {stale && (
            <div>
              <Button variant="secondary" onPress={() => window.location.reload()}>
                {structure.reload}
              </Button>
            </div>
          )}
        </div>
      )}
      {/* Kept in the page for the live region. After a move, focus on the
          status line already shows the new status, so only "Changing status"
          is shown. */}
      <p role="status" className={pending ? "text-sm text-text-muted" : "sr-only"}>
        {pending ? words.changing : changed === null ? "" : words.changed(words.name[changed])}
      </p>
      <div className="flex flex-wrap gap-3">
        {moves.map((to) => {
          const key = question(status, to);
          const label = words.action[key];
          return (
            <ConfirmDialog
              key={to}
              title={words.confirmTitle[key]}
              body={words.confirmBody[key]}
              confirmLabel={label}
              cancelLabel={words.cancel}
              destructive={to === "archived"}
              onConfirm={() => move(to)}
              trigger={
                // One primary action per page: Save, in the header.
                <Button
                  variant={to === "archived" ? "destructive" : "secondary"}
                  isPending={pending}
                  isDisabled={busy}
                >
                  {label}
                </Button>
              }
            />
          );
        })}
      </div>
    </div>
  );
}
