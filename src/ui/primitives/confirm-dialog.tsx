"use client";

import type { ReactNode } from "react";
import { Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "./button";
import { DialogActions } from "./dialog";

type BaseProps = {
  title: string;
  /** What happens if the reader confirms, and what cannot be undone. */
  body: string;
  /**
   * What the reader should see before deciding, after the body: such as the
   * name and picture that joining the leaderboard makes public.
   */
  details?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** For archiving and deleting: the confirm button is the destructive one. */
  destructive?: boolean;
  /** Called once when the reader confirms; the dialog then closes. */
  onConfirm: () => void;
};

/**
 * Either a trigger opens it, or the owner opens it (after a failed check, for
 * example) and hears when it closes.
 */
export type ConfirmDialogProps = BaseProps &
  (
    | {
        /** The control that opens the dialog: a `Button`. */
        trigger: ReactNode;
        isOpen?: never;
        onOpenChange?: never;
      }
    | { trigger?: never; isOpen: boolean; onOpenChange: (isOpen: boolean) => void }
  );

/**
 * A question that must be answered before going on: an `alertdialog`. React
 * Aria keeps focus inside while it is open and returns it to the trigger when
 * it closes. Escape cancels; a click outside does not, so a stray click never
 * loses the question. Focus starts on Cancel, the choice that changes
 * nothing.
 */
export function ConfirmDialog({
  title,
  body,
  details,
  confirmLabel,
  cancelLabel,
  destructive = false,
  onConfirm,
  trigger,
  isOpen,
  onOpenChange,
}: ConfirmDialogProps) {
  const overlay = (
    <ModalOverlay
      {...(isOpen !== undefined && { isOpen })}
      {...(onOpenChange !== undefined && { onOpenChange })}
      className="fixed inset-0 z-10 flex items-center justify-center bg-backdrop p-gutter"
    >
      <Modal className="w-full max-w-dialog rounded-panel border border-border-strong bg-surface-2">
        <Dialog role="alertdialog" className="flex flex-col gap-4 p-5">
          {({ close }) => (
            <>
              <Heading slot="title" className="text-lg font-semibold text-text">
                {title}
              </Heading>
              <p className="text-md text-text-muted">{body}</p>
              {details}
              <DialogActions>
                <Button variant="secondary" surface="raised" autoFocus onPress={close}>
                  {cancelLabel}
                </Button>
                <Button
                  variant={destructive ? "destructive" : "primary"}
                  surface="raised"
                  onPress={() => {
                    onConfirm();
                    close();
                  }}
                >
                  {confirmLabel}
                </Button>
              </DialogActions>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
  if (trigger === undefined) return overlay;
  return (
    <DialogTrigger>
      {trigger}
      {overlay}
    </DialogTrigger>
  );
}
