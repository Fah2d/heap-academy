import NextLink from "next/link";
import type { ReactNode } from "react";
import { cx } from "../class-names";
import { Launch } from "../icons";

/**
 * - `inline`: a link in running text, always underlined, because amber on the
 *   text color measures only 2.09 to 1 against the words around it.
 * - `standalone`: a link that stands alone as the next step, such as "Go to
 *   the home page". Underlined, and at least 44 px tall.
 * - `muted`: as `standalone`, in the muted text color, for a way on that is
 *   not the screen's next step, such as the previous and next lessons at the
 *   end of a lesson's instructions, where amber is kept for the next lesson
 *   once it has passed (docs/spec/13-lesson-declutter-plan.md section 1.5).
 * - `heading`: a link that is a whole heading, such as a course title in a
 *   list. As `standalone`, at the heading's weight (DESIGN.md section 5), and
 *   laid out at the height of its text.
 * - `nav`: a header navigation link. Muted, not underlined, marked when current.
 * - `action`: navigation that is the screen's one main action, such as "New
 *   course". It looks like the primary button, and it is still a link.
 * - `secondary`: a secondary button that goes somewhere, such as "Browse
 *   courses" beside the home page's action, or the lesson editor's Preview
 *   beside Validate. At the action link's size, so the two match side by side.
 * - `row`: an item's title in a list of like items, such as a lesson on its
 *   course page. In the text color and underlined, so amber stays for the
 *   one row marked current (`aria-current="step"`), where it turns amber.
 */
export type LinkVariant =
  "inline" | "standalone" | "muted" | "heading" | "nav" | "action" | "secondary" | "card" | "row";

export type LinkProps = {
  href: string;
  variant: LinkVariant;
  /** For `nav`: this link is the current page. */
  current?: boolean;
  /**
   * The browser loads a new document instead of navigating on the client, so
   * the page arrives with its own response headers. The sign-in page needs
   * this: only its policy may frame the bot challenge.
   */
  fullLoad?: boolean;
  children: ReactNode;
};

/** The underline every text link carries, whatever its color. */
const underline =
  "underline decoration-1 underline-offset-(--link-underline-offset) hover:decoration-2";
const underlined = cx("text-accent", underline);

const classes: Record<LinkVariant, string> = {
  inline: underlined,
  standalone: cx(underlined, "inline-flex min-h-target items-center font-medium"),
  muted: cx(
    underline,
    "inline-flex min-h-target items-center font-medium text-text-muted transition-colors hover:text-text",
  ),
  // The 44 px target reaches past the line box, by padding that a negative
  // margin of the same size takes back, so a one-line title takes exactly the
  // room of its line, as a wrapped title does, at any line height.
  heading: cx(
    underlined,
    "inline-flex min-block-target items-center -my-(--target-reach) py-(--target-reach) font-semibold",
  ),
  nav: "inline-flex min-h-target min-w-target items-center justify-center border-be-(length:--marker-width) text-sm no-underline",
  action:
    "inline-flex min-h-target min-w-target items-center justify-center rounded-control border border-transparent bg-accent px-4 text-base font-medium text-accent-fg no-underline transition-colors hover:bg-accent-hover active:bg-accent-press",
  secondary:
    "inline-flex min-h-target min-w-target items-center justify-center rounded-control border border-border-control px-4 text-base font-medium text-text-muted no-underline transition-colors hover:bg-surface-2 hover:text-text active:translate-y-(--press-shift) active:bg-surface-3",
  row: "inline-flex min-h-target items-center font-medium text-text underline decoration-1 underline-offset-(--link-underline-offset) hover:decoration-2 in-aria-[current=step]:text-accent",
  // A card's title: its ::after covers the card (an interactive Card is
  // positioned), so the whole card leads where the title does. Another link
  // in the card sits above it.
  card: "font-semibold text-text no-underline decoration-1 underline-offset-(--link-underline-offset) after:absolute after:inset-0 after:rounded-panel hover:underline",
};

// Exclusive sets: when two utilities set one property, the stylesheet's order
// decides, not the class attribute's, so the current link must not also carry
// the resting color and border.
const navCurrent = "border-accent font-semibold text-text";
const navRest = "border-transparent text-text-muted hover:text-text";

export function Link({ href, variant, current = false, fullLoad = false, children }: LinkProps) {
  const isCurrent = variant === "nav" && current;
  const shared = {
    href,
    "aria-current": isCurrent ? ("page" as const) : undefined,
    className: cx(classes[variant], variant === "nav" && (isCurrent ? navCurrent : navRest)),
  };
  return fullLoad ? <a {...shared}>{children}</a> : <NextLink {...shared}>{children}</NextLink>;
}

/**
 * - `inline`: in running text, as the `inline` link.
 * - `nav`: beside the footer's links, in their muted style.
 * - `muted`: a way on that is not the screen's next step, underlined in the
 *   muted color with a 44 px target, as the `muted` link: the community
 *   under the action once a course is complete (WP-14.3 design review, m2).
 * - `secondary`: a secondary button that leaves the site, such as the home
 *   page's "Join the community" beside its main action.
 */
export type ExternalLinkVariant = "inline" | "nav" | "muted" | "secondary";

/** How the link says it opens a new tab, to a screen reader. */
type NewTabName =
  | {
      /** Read after the link's text, such as "(opens in a new tab)". */
      newTabLabel: string;
      /** The label's language, where the link's text is in another one. */
      newTabLanguage?: { lang: string; dir: "ltr" | "rtl" };
      name?: never;
    }
  | {
      /**
       * The link's whole name, its text followed by the new-tab words, such
       * as "YouTube (opens in a new tab)", where one message holds both.
       */
      name: string;
      newTabLabel?: never;
      newTabLanguage?: never;
    };

export type ExternalLinkProps = {
  href: string;
  /** `inline` when absent. */
  variant?: ExternalLinkVariant;
  children: ReactNode;
} & NewTabName;

const externalClasses: Record<ExternalLinkVariant, string> = {
  inline: underlined,
  nav: cx(classes.nav, navRest, "gap-1"),
  muted: cx(classes.muted, "gap-1"),
  secondary: cx(classes.secondary, "gap-2"),
};

/**
 * A link that leaves the site: it opens in a new tab with no opener and no
 * referrer (docs/spec/04-content-system.md section 5;
 * docs/spec/14-launch-gaps-plan.md section 3.1), and says so to every reader,
 * by the external-link icon and by words for screen readers.
 */
export function ExternalLink({
  href,
  variant = "inline",
  newTabLabel,
  newTabLanguage,
  name,
  children,
}: ExternalLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={name}
      className={externalClasses[variant]}
    >
      {children}
      {newTabLabel !== undefined && (
        <span className="sr-only" {...newTabLanguage}>
          {" "}
          {newTabLabel}
        </span>
      )}
      <Launch
        aria-hidden="true"
        size={16}
        className={variant === "inline" ? "ms-1 inline-block align-text-bottom" : "shrink-0"}
      />
    </a>
  );
}
