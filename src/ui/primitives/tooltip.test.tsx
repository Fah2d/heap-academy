// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Tooltip } from "@/ui";

// docs/spec/13-lesson-declutter-plan.md section 2.4: shortcuts and an
// icon-only control's name are shown in a tooltip.

afterEach(cleanup);

function renderRun() {
  return render(
    <Tooltip content={<span dir="ltr">Ctrl + Enter</span>}>
      <Button variant="secondary">Run</Button>
    </Tooltip>,
  );
}

describe("Tooltip", () => {
  it("[FR-WSP-12] appears on keyboard focus and describes the control without naming it", async () => {
    renderRun();
    expect(screen.queryByRole("tooltip")).toBeNull();
    await userEvent.tab();
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip.textContent).toBe("Ctrl + Enter");
    const button = screen.getByRole("button", { name: "Run" });
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute("aria-describedby")).toContain(tooltip.id);
    expect(button.hasAttribute("aria-label")).toBe(false);
    expect(button.getAttribute("aria-labelledby")).toBeNull();
  });

  it("[FR-WSP-12] appears on hover", () => {
    vi.useFakeTimers();
    try {
      renderRun();
      const button = screen.getByRole("button", { name: "Run" });
      // React Aria shows a hover tooltip only while the pointer is in use, so
      // the pointer moves on the page first, as a mouse does before it hovers.
      fireEvent.pointerMove(document.body, { pointerType: "mouse" });
      fireEvent.mouseMove(document.body);
      fireEvent.pointerEnter(button, { pointerType: "mouse" });
      fireEvent.mouseEnter(button);
      // React Aria waits up to 1.5 s on a first hover; less once a tooltip
      // was shown a moment ago.
      act(() => {
        vi.advanceTimersByTime(1500);
      });
      expect(screen.getByRole("tooltip").textContent).toBe("Ctrl + Enter");
    } finally {
      vi.useRealTimers();
    }
  });

  it("[NFR-A11Y-03] closes on Escape and leaves focus on the control", async () => {
    renderRun();
    await userEvent.tab();
    await screen.findByRole("tooltip");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Run" }));
  });

  it("[NFR-A11Y-06] an icon-only control keeps its own name beside the tooltip", async () => {
    render(
      <Tooltip content="Reset">
        <Button variant="ghost" icon={<svg />} label="Reset" />
      </Tooltip>,
    );
    await userEvent.tab();
    const tooltip = await screen.findByRole("tooltip");
    const button = screen.getByRole("button", { name: "Reset" });
    expect(button.getAttribute("aria-label")).toBe("Reset");
    expect(button.getAttribute("aria-describedby")).toContain(tooltip.id);
  });

  it("[ADR-0014] has the plan's look: surface 3, strong border, 4 px radius, 12 px text, no shadow", async () => {
    renderRun();
    await userEvent.tab();
    const classes = (await screen.findByRole("tooltip")).className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining([
        "bg-surface-3",
        "border",
        "border-border-strong",
        "rounded-chip",
        "text-2xs",
        "text-text",
        "px-2",
        "py-tooltip",
        "transition-opacity",
      ]),
    );
    expect(classes.filter((name) => name.includes("shadow"))).toEqual([]);
  });
});

describe("Tooltip, turned off", () => {
  it("[FR-WSP-12] shows nothing while off, and keeps the control's element", async () => {
    const { rerender } = render(
      <Tooltip content="Ctrl + Enter">
        <Button variant="secondary">Run</Button>
      </Tooltip>,
    );
    const button = screen.getByRole("button", { name: "Run" });
    rerender(
      <Tooltip content="Ctrl + Enter" isDisabled>
        <Button variant="secondary">Stop</Button>
      </Tooltip>,
    );
    expect(screen.getByRole("button", { name: "Stop" })).toBe(button);
    await userEvent.tab();
    expect(document.activeElement).toBe(button);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("Tooltip, in the page's landmarks", () => {
  // axe `region`: content outside every landmark fails, so the tooltip goes
  // to the end of the main landmark when the page has one.
  it("[NFR-A11Y-02] is placed inside the main landmark", async () => {
    render(
      <main id="main">
        <Tooltip content="Ctrl + Enter">
          <Button variant="secondary">Run</Button>
        </Tooltip>
      </main>,
    );
    await userEvent.tab();
    const tooltip = await screen.findByRole("tooltip");
    expect(screen.getByRole("main").contains(tooltip)).toBe(true);
  });
});

describe("Tooltip, beside its control", () => {
  // Reset sits at the top of its pane; above it, the tooltip would cover the
  // header (WP-13.2 design review, round 2).
  it("[NFR-A11Y-06] shows at the control's start when asked", async () => {
    render(
      <Tooltip content="Reset code" placement="start">
        <Button variant="ghost" icon={<svg />} label="Reset code" />
      </Tooltip>,
    );
    await userEvent.tab();
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip.getAttribute("data-placement")).toBe("left");
  });
});
