// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Pill } from "@/ui";

afterEach(cleanup);

describe("Pill", () => {
  it("[ADR-0014] is a toggle button that reports its state with aria-pressed", async () => {
    const onChange = vi.fn();
    render(<Pill onChange={onChange}>Beginner</Pill>);
    const pill = screen.getByRole("button", { name: "Beginner" });
    expect(pill.getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(pill);
    expect(pill.getAttribute("aria-pressed")).toBe("true");
    expect(onChange).toHaveBeenLastCalledWith(true);
    await userEvent.click(pill);
    expect(pill.getAttribute("aria-pressed")).toBe("false");
  });

  it("[NFR-A11Y-03] toggles from the keyboard", async () => {
    render(<Pill>Beginner</Pill>);
    await userEvent.tab();
    await userEvent.keyboard(" ");
    expect(screen.getByRole("button", { name: "Beginner" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("[ADR-0014] follows its owner's selection", () => {
    const { rerender } = render(<Pill isSelected={false}>Python</Pill>);
    const pill = screen.getByRole("button", { name: "Python" });
    expect(pill.getAttribute("aria-pressed")).toBe("false");
    rerender(<Pill isSelected>Python</Pill>);
    expect(pill.getAttribute("aria-pressed")).toBe("true");
    expect(pill.hasAttribute("data-selected")).toBe(true);
  });

  it("[NFR-A11Y-07] shows selected by a 3 to 1 border and brighter text, not by fill alone", () => {
    render(<Pill>Python</Pill>);
    const classes = screen.getByRole("button", { name: "Python" }).className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining([
        "rounded-pill",
        "min-h-target",
        "data-selected:bg-surface-3",
        "data-selected:text-text",
        "data-selected:border-border-field",
      ]),
    );
  });

  it("[ADR-0014] does nothing when disabled", async () => {
    render(<Pill isDisabled>Python</Pill>);
    const pill = screen.getByRole("button", { name: "Python" });
    await userEvent.click(pill);
    expect(pill.getAttribute("aria-pressed")).toBe("false");
    expect(pill).toHaveProperty("disabled", true);
  });
});
