// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Notice, type NoticeKind } from "@/ui";

// Announcement and the word before the sentence are in primitives.test.tsx.

afterEach(cleanup);

describe("Notice, muted box", () => {
  it.each(["information", "warning", "error", "success"] as const satisfies readonly NoticeKind[])(
    "[ADR-0014] draws the %s notice as a muted box with no icon",
    (kind) => {
      const { container } = render(
        <Notice kind={kind} kindLabel="Note">
          Nothing is saved.
        </Notice>,
      );
      expect(container.querySelector("svg")).toBeNull();
      const box = container.firstElementChild;
      expect(box?.className.split(/\s+/)).toEqual(
        expect.arrayContaining(["bg-surface", "border-border-strong", "text-text-muted"]),
      );
      expect(container.textContent).toBe("Note: Nothing is saved.");
    },
  );

  it.each([undefined, "assertive"] as const)(
    "[ADR-0014] holds its details inside the box, after the sentence (announce: %s)",
    async (announce) => {
      const { container } = render(
        <Notice
          kind="error"
          kindLabel="Error"
          {...(announce === undefined ? {} : { announce })}
          details={<button type="button">Reload</button>}
        >
          Nothing was saved.
        </Notice>,
      );
      // An announced notice is drawn a frame after its live region.
      const button = await screen.findByRole("button", { name: "Reload" });
      const box = container.querySelector(".bg-surface");
      expect(box?.contains(button)).toBe(true);
      expect(box?.textContent).toBe("Error: Nothing was saved.Reload");
    },
  );

  it("[NFR-A11Y-07] names an error by its word, in the danger color", () => {
    render(
      <Notice kind="error" kindLabel="Error">
        Python could not start.
      </Notice>,
    );
    expect(screen.getByText("Error:").className).toContain("text-danger");
  });
});
