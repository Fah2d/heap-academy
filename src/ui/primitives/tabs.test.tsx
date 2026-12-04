// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { Tabs } from "@/ui";

afterEach(cleanup);

const items = [
  { id: "english", title: "English", content: <p>English fields</p> },
  { id: "arabic", title: "Arabic", content: <p>Arabic fields</p> },
];

describe("Tabs, underline style", () => {
  it("[ADR-0014] marks the selected tab with the 2 px accent bar on its block-end edge", async () => {
    render(<Tabs label="Language" items={items} />);
    const english = screen.getByRole("tab", { name: "English" });
    const classes = english.className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining([
        "border-be-(length:--marker-width)",
        "border-transparent",
        "data-selected:border-accent",
        "data-selected:text-text",
        "text-sm",
        "min-h-target",
      ]),
    );
    expect(english.getAttribute("aria-selected")).toBe("true");
    expect(english.hasAttribute("data-selected")).toBe(true);
    await userEvent.click(screen.getByRole("tab", { name: "Arabic" }));
    expect(english.hasAttribute("data-selected")).toBe(false);
    expect(screen.getByRole("tabpanel").textContent).toBe("Arabic fields");
  });

  it("[NFR-A11Y-03] moves between tabs with the arrow keys and Home and End", async () => {
    render(<Tabs label="Language" items={items} />);
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "English" }));
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Arabic" }).getAttribute("aria-selected")).toBe("true");
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "English" }).getAttribute("aria-selected")).toBe("true");
  });
});
