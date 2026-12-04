// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Container, PageHeader } from "@/ui";

afterEach(cleanup);

describe("Container", () => {
  it("[NFR-I18N-02] centers the page column with the gutter on both inline sides", () => {
    render(
      <Container as="main">
        <p>Body</p>
      </Container>,
    );
    const main = screen.getByRole("main");
    expect(main.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["max-w-page", "mx-auto", "px-gutter"]),
    );
  });

  it("[ADR-0014] holds lesson text to the prose measure when asked", () => {
    const { container } = render(<Container width="prose">Text</Container>);
    expect(container.firstElementChild?.className).toContain("max-w-prose");
    expect(container.firstElementChild?.tagName).toBe("DIV");
  });
});

describe("PageHeader", () => {
  it("[ADR-0014] gives the page its h1, the lede, and the action", () => {
    render(
      <PageHeader
        title="Courses"
        lede="Short lessons you finish in the browser."
        action={<button type="button">New course</button>}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Courses" })).toBeTruthy();
    expect(screen.getByText("Short lessons you finish in the browser.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New course" })).toBeTruthy();
  });

  it("[ADR-0014] draws nothing for a lede or action it was not given", () => {
    const { container } = render(<PageHeader title="Profile" />);
    expect(container.querySelectorAll("p")).toHaveLength(0);
    expect(container.querySelector("header")?.children).toHaveLength(1);
  });
});
