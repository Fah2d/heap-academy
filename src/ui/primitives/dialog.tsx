"use client";

import type { ReactNode } from "react";
import {
  Dialog as AriaDialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
} from "react-aria-components";

export type DialogProps = {
  /** The control that opens the dialog: a `Button` primitive. */
  trigger: ReactNode;
  title: string;
  /** The body. Receives `close` so an action inside can close the dialog. */
  children: (close: () => void) => ReactNode;
  defaultOpen?: boolean;
};

/**
 * The row of buttons at the end of a dialog. Below the `md` breakpoint the
 * buttons stack at full width, so two labels of different lengths never wrap
 * into a ragged pair.
 */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 md:flex-row md:justify-end">{children}</div>;
}

/**
 * A modal dialog that hosts a form, such as the typed confirmation before an
 * account is deleted. A question answered by Confirm or Cancel alone is a
 * `ConfirmDialog`. Escape closes it, focus stays inside while it is open, and
 * focus returns to the trigger when it closes. React Aria provides all three.
 */
export function Dialog({ trigger, title, children, defaultOpen = false }: DialogProps) {
  return (
    <DialogTrigger defaultOpen={defaultOpen}>
      {trigger}
      {/* Not dismissed by a click outside: a dialog that holds a form, such as
          the typed DELETE confirmation, would lose what was typed. Escape and
          the dialog's own buttons close it. */}
      <ModalOverlay className="fixed inset-0 z-10 flex items-center justify-center bg-backdrop p-gutter">
        <Modal className="w-full max-w-dialog rounded-panel border border-border-strong bg-surface-2">
          <AriaDialog className="flex flex-col gap-4 p-5">
            {({ close }) => (
              <>
                <Heading slot="title" className="text-lg font-semibold text-text">
                  {title}
                </Heading>
                {children(close)}
              </>
            )}
          </AriaDialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
