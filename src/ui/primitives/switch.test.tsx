// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Switch } from "@/ui";

afterEach(cleanup);

function Controlled({ isDisabled = false }: { isDisabled?: boolean }) {
  const [on, setOn] = useState(false);
  return (
    <Switch
      label="Show as soon"
      help="Shows the title and summary."
      isSelected={on}
      onChange={setOn}
      isDisabled={isDisabled}
    />
  );
}

describe("Switch", () => {
  it("[NFR-A11Y-01] is a switch named by its label and described by its help", () => {
    render(<Controlled />);
    const control = screen.getByRole("switch", { name: "Show as soon" });
    expect(control.getAttribute("aria-describedby")).toBe(
      screen.getByText("Shows the title and summary.").id,
    );
  });

  it("[NFR-A11Y-03] turns on and off by click, and by Space from the keyboard", async () => {
    render(<Controlled />);
    const control = screen.getByRole("switch", { name: "Show as soon" });
    expect((control as HTMLInputElement).checked).toBe(false);
    await userEvent.tab();
    expect(document.activeElement).toBe(control);
    await userEvent.keyboard(" ");
    expect((control as HTMLInputElement).checked).toBe(true);
    await userEvent.click(screen.getByText("Show as soon"));
    expect((control as HTMLInputElement).checked).toBe(false);
  });

  it("[NFR-A11Y-01] does nothing while disabled, and says so", async () => {
    const onChange = vi.fn();
    render(<Switch label="Show as soon" isSelected={false} onChange={onChange} isDisabled />);
    const control = screen.getByRole("switch", { name: "Show as soon" });
    expect((control as HTMLInputElement).disabled).toBe(true);
    await userEvent.click(screen.getByText("Show as soon"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("[NFR-A11Y-03] draws the focus ring on its track, since its input is hidden", () => {
    const css = readFileSync(join(process.cwd(), "src", "ui", "base.css"), "utf8");
    expect(css).toMatch(
      /\[data-focus-visible\] > \.switch-track \{\s*outline: var\(--focus-ring-width\) solid var\(--focus\);/,
    );
    render(<Controlled />);
    expect(document.querySelector(".switch-track")).not.toBeNull();
  });
});
