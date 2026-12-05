// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Card } from "@/ui";

// jsdom gives modules a URL that is not a file path, so read from the root.
const ui = join(process.cwd(), "src", "ui");

afterEach(cleanup);

describe("Card", () => {
  it("[ADR-0014] is a plain surface with the card border and radius", () => {
    render(<Card as="article">Python basics</Card>);
    const card = screen.getByRole("article");
    const classes = card.className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining(["bg-surface", "border-border-strong", "rounded-panel"]),
    );
    expect(classes).not.toContain("card-track");
    expect(card.hasAttribute("data-track")).toBe(false);
  });

  it("[ADR-0014] draws the track's edge fade with the track named", () => {
    render(
      <Card as="article" track="python">
        Python basics
      </Card>,
    );
    const card = screen.getByRole("article");
    expect(card.className.split(/\s+/)).toContain("card-track");
    expect(card.className.split(/\s+/)).not.toContain("bg-surface");
    expect(card.dataset["track"]).toBe("python");
  });

  it("[NFR-I18N-02] fades from the inline start in both directions through one angle token", () => {
    const css = readFileSync(join(ui, "card.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toContain("var(--card-fade-angle)");
    expect(css).toContain('.card-track[data-track="python"]');
    expect(css).not.toMatch(/\b(?:90|270)deg\b/);
    // Unlayered, beside the `:root` value, so it is not outranked by it:
    // e2e/learner-screens-journey.spec.ts reads the angle the browser applies.
    const tokens = readFileSync(join(ui, "tokens.css"), "utf8");
    expect(tokens).toMatch(/\[dir="rtl"\]\s*\{\s*--card-fade-angle:\s*270deg;/);
  });

  it.each(["python", "machine-learning", "java"] as const)(
    "[FR-CAT-01] draws the %s fade at full strength, or at half on a soon card",
    (track) => {
      render(
        <>
          <Card as="li" track={track} interactive>
            Open
          </Card>
          <Card as="li" track={track} soon>
            Soon
          </Card>
        </>,
      );
      const [open, soon] = screen.getAllByRole("listitem");
      expect(open?.hasAttribute("data-soon")).toBe(false);
      expect(soon?.hasAttribute("data-soon")).toBe(true);
      const css = readFileSync(join(ui, "card.css"), "utf8");
      expect(css).toMatch(
        new RegExp(
          `\\.card-track\\[data-track="${track}"\\] \\{\\s*--card-tint: var\\(--track-${track}-tint\\);`,
        ),
      );
      expect(css).toMatch(
        new RegExp(
          `\\.card-track\\[data-track="${track}"\\]\\[data-soon\\] \\{\\s*--card-tint: var\\(--track-${track}-tint-soon\\);`,
        ),
      );
      const tokens = readFileSync(join(ui, "tokens.css"), "utf8");
      expect(tokens).toMatch(/--card-fade-strength:\s*0\.18;/);
      expect(tokens).toMatch(/--card-fade-strength-soon:\s*0\.09;/);
      expect(tokens).toContain(`--track-${track}-tint-soon: rgb(`);
    },
  );

  it("[ADR-0014] lightens its border under the pointer only when it leads somewhere", () => {
    render(
      <>
        <Card as="li" interactive>
          Linked
        </Card>
        <Card as="li">Still</Card>
      </>,
    );
    const [linked, still] = screen.getAllByRole("listitem");
    expect(linked?.className).toContain("hover:border-border-hover");
    expect(still?.className).not.toContain("hover:border-border-hover");
    // The Python logo's turn (card.css) follows the same mark.
    expect(linked?.hasAttribute("data-interactive")).toBe(true);
    expect(still?.hasAttribute("data-interactive")).toBe(false);
  });
});
