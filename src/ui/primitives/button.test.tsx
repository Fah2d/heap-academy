// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "@/ui";

// The behavior the features rely on (pending announcements, icons) is in
// primitives.test.tsx; these cover the redesign's variants and sizes.

afterEach(cleanup);

const classesOf = (name: string) => screen.getByRole("button", { name }).className.split(/\s+/);

describe("Button variants and sizes", () => {
  it("[ADR-0014] draws primary in the accent with its own text color, hover, and press", () => {
    render(<Button variant="primary">Run</Button>);
    expect(classesOf("Run")).toEqual(
      expect.arrayContaining([
        "bg-accent",
        "text-accent-fg",
        "data-hovered:bg-accent-hover",
        "data-pressed:bg-accent-press",
        "data-pressed:translate-y-(--press-shift)",
        "rounded-control",
      ]),
    );
  });

  it("[ADR-0014] draws secondary with the control border and muted text, and ghost with no border", () => {
    render(
      <>
        <Button variant="secondary">Reset</Button>
        <Button variant="ghost">Cancel</Button>
      </>,
    );
    expect(classesOf("Reset")).toEqual(
      expect.arrayContaining(["border-border-control", "text-text-muted"]),
    );
    expect(classesOf("Cancel")).toEqual(
      expect.arrayContaining(["border-transparent", "bg-transparent", "text-text-muted"]),
    );
  });

  it("[NFR-A11Y-06] keeps the 44 px target at both sizes, with 13 px or 14 px type", () => {
    render(
      <>
        <Button variant="secondary" size="sm">
          Small
        </Button>
        <Button variant="secondary">Medium</Button>
      </>,
    );
    expect(classesOf("Small")).toEqual(
      expect.arrayContaining(["min-h-target", "min-w-target", "text-xs"]),
    );
    expect(classesOf("Medium")).toEqual(
      expect.arrayContaining(["min-h-target", "min-w-target", "text-sm"]),
    );
  });

  it("[ADR-0014] a ghost button runs its action from the keyboard and not when disabled", async () => {
    const onPress = vi.fn();
    const { rerender } = render(
      <Button variant="ghost" onPress={onPress}>
        Cancel
      </Button>,
    );
    screen.getByRole("button", { name: "Cancel" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(onPress).toHaveBeenCalledOnce();
    rerender(
      <Button variant="ghost" isDisabled onPress={onPress}>
        Cancel
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Cancel" });
    expect(button).toHaveProperty("disabled", true);
    await userEvent.click(button);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it("[ADR-0014] a pending button ignores presses and says it is busy", async () => {
    const onPress = vi.fn();
    render(
      <Button variant="primary" isPending onPress={onPress}>
        Publish
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Publish" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.hasAttribute("data-pending")).toBe(true);
    await userEvent.click(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
