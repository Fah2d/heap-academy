// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EmptyState } from "@/ui";

afterEach(cleanup);

describe("EmptyState", () => {
  it("[ADR-0014] says what is empty as a heading, why, and the next step", () => {
    render(
      <EmptyState
        title="No courses yet"
        body="Create the first course to see it here."
        action={<button type="button">New course</button>}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "No courses yet" })).toBeTruthy();
    expect(screen.getByText("Create the first course to see it here.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New course" })).toBeTruthy();
  });

  it("[ADR-0014] takes its heading level from the outline and draws no image", () => {
    const { container } = render(<EmptyState title="No lessons" body="Add one." level={3} />);
    expect(screen.getByRole("heading", { level: 3, name: "No lessons" })).toBeTruthy();
    expect(container.querySelector("svg, img")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
