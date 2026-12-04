// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProgressBar } from "@/ui";

afterEach(cleanup);

describe("ProgressBar", () => {
  it("[ADR-0014] exposes role progressbar with its value, name, and value in words", () => {
    render(
      <ProgressBar label="Course progress" value={3} maxValue={12} valueLabel="3 of 12 lessons" />,
    );
    const bar = screen.getByRole("progressbar", { name: "Course progress" });
    expect(bar.getAttribute("aria-valuenow")).toBe("3");
    expect(bar.getAttribute("aria-valuemax")).toBe("12");
    expect(bar.getAttribute("aria-valuetext")).toBe("3 of 12 lessons");
    expect(screen.getByText("3 of 12 lessons")).toBeTruthy();
  });

  it("[ADR-0014] fills to its share of the track and eases over the bar's duration", () => {
    const { container } = render(<ProgressBar label="Progress" value={25} />);
    const fill = container.querySelector(".bg-accent");
    expect(fill).not.toBeNull();
    expect((fill as HTMLElement).style.inlineSize).toBe("25%");
    expect(fill?.className).toContain("duration-(--motion-bar)");
    expect(fill?.parentElement?.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["h-bar", "bg-surface-3"]),
    );
  });

  it("[ADR-0014] keeps a hidden label for screen readers only", () => {
    render(<ProgressBar label="Course progress" labelVisibility="hidden" value={50} />);
    const bar = screen.getByRole("progressbar", { name: "Course progress" });
    expect(screen.getByText("Course progress").parentElement?.className).toContain("sr-only");
    expect(bar.getAttribute("aria-valuenow")).toBe("50");
  });
});
