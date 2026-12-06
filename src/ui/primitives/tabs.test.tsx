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
  // docs/spec/13-lesson-declutter-plan.md section 2.6: the bar is --text-2,
  // not amber, everywhere tabs are used.
  it("[ADR-0014] marks the selected tab with a 2 px --text-2 bar on its block-end edge, never amber", async () => {
    render(<Tabs label="Language" items={items} />);
    const english = screen.getByRole("tab", { name: "English" });
    const classes = english.className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining([
        "border-be-(length:--marker-width)",
        "border-transparent",
        "data-selected:border-text-2",
        "data-selected:font-semibold",
        "data-selected:text-text",
        "text-sm",
        "min-h-target",
      ]),
    );
    expect(classes.filter((name) => name.includes("accent"))).toEqual([]);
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

  it("[FR-ADM-04] keepMounted keeps a hidden panel's fields in the page, inert, with their state", async () => {
    const fields = [
      { id: "english", title: "English", content: <input aria-label="Title" /> },
      { id: "arabic", title: "Arabic", content: <input aria-label="Arabic title" /> },
    ];
    render(<Tabs label="Language" items={fields} keepMounted />);
    const arabic = screen.getByLabelText("Arabic title");
    expect(arabic.closest("[inert]")).not.toBeNull();
    expect(screen.getByLabelText("Title").closest("[inert]")).toBeNull();
    await userEvent.type(screen.getByLabelText("Title"), "Loops");
    await userEvent.click(screen.getByRole("tab", { name: "Arabic" }));
    await userEvent.click(screen.getByRole("tab", { name: "English" }));
    expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("Loops");
  });
});
