// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Badge, type BadgeStatus } from "@/ui";

afterEach(cleanup);

describe("Badge", () => {
  it("[ADR-0014] shows a level in the success color with its border", () => {
    render(<Badge variant="level">Beginner</Badge>);
    const badge = screen.getByText("Beginner");
    expect(badge.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["border-success-border", "text-success", "rounded-chip"]),
    );
  });

  it("[FR-CAT-01] shows a soon course in the muted text color, apart from a level", () => {
    render(<Badge variant="soon">Soon</Badge>);
    const classes = screen.getByText("Soon").className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["border-border-hover", "text-text-muted"]));
    expect(classes).not.toContain("text-success");
  });

  it("[FR-LDB-01] marks one item with a muted word that carries no state", () => {
    render(<Badge variant="tag">You</Badge>);
    const classes = screen.getByText("You").className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["border-border-hover", "text-text-muted"]));
    expect(classes).not.toContain("text-accent");
  });

  it.each([
    ["published", "Published", "text-success"],
    ["draft", "Draft", "text-warn"],
    ["archived", "Archived", "text-text-faint"],
  ] as const satisfies ReadonlyArray<readonly [BadgeStatus, string, string]>)(
    "[NFR-A11Y-07] shows the %s status by its word, with color only repeating it",
    (status, word, tone) => {
      const { container } = render(
        <Badge variant="status" status={status}>
          {word}
        </Badge>,
      );
      expect(container.textContent).toBe(word);
      const badge = container.firstElementChild;
      expect(badge?.className).toContain(tone);
      expect(badge?.querySelector('[aria-hidden="true"]')).not.toBeNull();
    },
  );
});
