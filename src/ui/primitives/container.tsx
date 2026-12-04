import type { ReactNode } from "react";
import { cx } from "../class-names";

export type ContainerProps = {
  /** The element, so a page's landmark can be its own container. */
  as?: "div" | "section" | "header" | "footer" | "main";
  /** `prose` holds lesson text to its 60 to 75 character measure. */
  width?: "page" | "prose";
  children: ReactNode;
};

/**
 * The page column: 1120 px at most, centered, with the gutter on both inline
 * sides, 16 px under 640 px and 32 px above (docs/spec/10-redesign-plan.md
 * section 1.3).
 */
export function Container({ as: Element = "div", width = "page", children }: ContainerProps) {
  return (
    <Element
      className={cx("mx-auto w-full px-gutter", width === "page" ? "max-w-page" : "max-w-prose")}
    >
      {children}
    </Element>
  );
}
