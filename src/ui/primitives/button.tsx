"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from "react-aria-components";
import { cx } from "../class-names";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";

/** `sm` (13 px) for dense rows such as the dashboard's tables; `md` (14 px) everywhere else. */
export type ButtonSize = "sm" | "md";

/** The surface the button sits on. Hover is one step above it (DESIGN.md section 4.5). */
export type ButtonSurface = "base" | "raised";

/**
 * A button shows words, with an optional icon before them, or only an icon.
 * An icon-only button must have an accessible name, from the message catalog
 * (DESIGN.md section 8), so `label` is required whenever words are absent.
 */
type ButtonContent =
  | {
      /** An icon shown before the label; it is hidden from assistive technology. */
      icon?: ReactNode;
      children: ReactNode;
      label?: never;
    }
  | {
      /** The button's whole face; it is hidden from assistive technology. */
      icon: ReactNode;
      /** The accessible name of an icon-only button. */
      label: string;
      children?: never;
    };

export type ButtonProps = Omit<
  AriaButtonProps,
  "className" | "style" | "children" | "aria-label"
> & {
  variant: ButtonVariant;
  surface?: ButtonSurface;
  size?: ButtonSize;
  /** Full width, as a view's main action is on a phone (03-experience.md section 6.8). */
  block?: boolean;
  /**
   * The keys that press it, as `aria-keyshortcuts` reads them ("Control+Enter").
   * React Aria passes no such attribute on, so it is set on the element.
   */
  keyShortcuts?: string;
} & ButtonContent;

// Both sizes keep the 44 px target (NFR-A11Y-06): `sm` is smaller type and
// padding, not a smaller hit area.
const shared =
  "inline-flex min-h-target min-w-target items-center justify-center gap-2 rounded-control border font-medium transition-colors data-pressed:translate-y-(--press-shift) data-disabled:bg-transparent data-disabled:text-text-faint data-pending:bg-transparent data-pending:text-text-faint data-pending:translate-y-0";

// Off or busy, a button with a border or a fill shows a 1 px --border edge
// (DESIGN.md section 4.5). A ghost button has no border in any state, so
// Reset with the starter code in place adds no edge to the workspace
// (docs/spec/13-lesson-declutter-plan.md section 0).
const edgeWhenOff = "data-disabled:border-border data-pending:border-border";

const sizes: Record<ButtonSize, string> = {
  sm: "px-3 text-xs",
  md: "px-4 text-sm",
};

const hover: Record<ButtonSurface, string> = {
  base: "data-hovered:bg-surface-2",
  raised: "data-hovered:bg-surface-3",
};

function variantClasses(variant: ButtonVariant, surface: ButtonSurface): string {
  switch (variant) {
    case "primary":
      return cx(
        "border-transparent bg-accent text-accent-fg data-hovered:bg-accent-hover data-pressed:bg-accent-press",
        edgeWhenOff,
      );
    case "secondary":
      return cx(
        "border-border-control bg-transparent text-text-muted data-hovered:text-text data-pressed:bg-surface-3",
        edgeWhenOff,
        hover[surface],
      );
    case "ghost":
      return cx(
        "border-transparent bg-transparent text-text-muted data-hovered:text-text data-pressed:bg-surface-3",
        hover[surface],
      );
    case "destructive":
      return cx(
        "border-danger bg-transparent text-danger data-pressed:bg-surface-3",
        edgeWhenOff,
        hover[surface],
      );
    default: {
      const unreachable: never = variant;
      return unreachable;
    }
  }
}

/**
 * React Aria announces a focused button going pending with a node in its
 * shared live region that is labelled by the button's id, and keeps that
 * node for seconds. When the finished action removes the button, as
 * publishing removes Publish, the node is left naming nothing: it reads as
 * empty and fails axe's role-img-alt rule. The nodes this button labelled
 * go with it. Its element may still be in the document at that moment, as
 * when the router leaves a page, so whether it is there is not asked.
 */
function forgetAnnouncements(id: string) {
  for (const node of document.querySelectorAll("[role='img'][aria-labelledby]")) {
    const labels = (node.getAttribute("aria-labelledby") ?? "").split(" ");
    if (labels.includes(id)) node.remove();
  }
}

/**
 * React Aria waits a moment before the first announcement in a document, so
 * a button that the finished action removes quickly can be gone before its
 * node arrives. One watcher per document drops such a node as it lands: every
 * element that labels it is already gone.
 */
const watchedDocuments = new WeakSet<Document>();

function dropUnnamedAnnouncements(records: MutationRecord[]) {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (!(node instanceof Element) || node.getAttribute("role") !== "img") continue;
      if (node.closest("[data-live-announcer]") === null) continue;
      const labels = (node.getAttribute("aria-labelledby") ?? "").split(" ");
      if (labels.every((label) => node.ownerDocument.getElementById(label) === null)) {
        node.remove();
      }
    }
  }
}

function watchAnnouncements(page: Document) {
  if (watchedDocuments.has(page)) return;
  watchedDocuments.add(page);
  new MutationObserver(dropUnnamedAnnouncements).observe(page.body, {
    childList: true,
    subtree: true,
  });
}

/**
 * One primary button per screen; secondary for the other actions; ghost for a
 * quiet action beside others, such as Cancel in a toolbar; destructive for
 * deleting and archiving, never with a red fill.
 */
export function Button({
  variant,
  surface = "base",
  size = "md",
  icon,
  block = false,
  keyShortcuts,
  children,
  label,
  ...props
}: ButtonProps) {
  const element = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const button = element.current;
    if (button === null) return;
    if (keyShortcuts === undefined) button.removeAttribute("aria-keyshortcuts");
    else button.setAttribute("aria-keyshortcuts", keyShortcuts);
  }, [keyShortcuts]);
  const ownId = useId();
  const id = props.id ?? ownId;
  useEffect(() => {
    watchAnnouncements(document);
    return () => forgetAnnouncements(id);
  }, [id]);
  return (
    <AriaButton
      ref={element}
      {...props}
      id={id}
      {...(label !== undefined && { "aria-label": label })}
      className={cx(
        shared,
        // An icon-only button is a 44 px square (NFR-A11Y-06).
        label === undefined ? sizes[size] : "size-target px-0",
        variantClasses(variant, surface),
        block && "w-full",
      )}
    >
      {icon !== undefined && (
        <span aria-hidden="true" className="inline-flex">
          {icon}
        </span>
      )}
      {children}
    </AriaButton>
  );
}
