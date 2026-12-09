// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { siInstagram, siTiktok, siYoutube } from "simple-icons";
import { afterEach, describe, expect, it } from "vitest";
import { ExternalLink, SocialIcon } from "@/ui";

afterEach(cleanup);

describe("SocialIcon", () => {
  it.each([
    ["youtube", siYoutube.path],
    ["tiktok", siTiktok.path],
    ["instagram", siInstagram.path],
  ] as const)("[FR-SYS-03] draws the %s mark unaltered, in the text colour", (network, path) => {
    const { container } = render(<SocialIcon network={network} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("data-social-icon")).toBe(network);
    expect(svg?.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(svg?.getAttribute("fill")).toBe("currentColor");
    expect(svg?.querySelector("path")?.getAttribute("d")).toBe(path);
  });

  it("[NFR-A11Y-01] is hidden from assistive technology, so a link keeps its own name", () => {
    render(
      <ExternalLink
        href="https://www.youtube.com/@heap_dev"
        variant="nav"
        name="YouTube (opens in a new tab)"
      >
        <SocialIcon network="youtube" />
        YouTube
      </ExternalLink>,
    );
    const link = screen.getByRole("link", { name: "YouTube (opens in a new tab)" });
    const svg = link.querySelector("[data-social-icon]");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
    expect(link.textContent).toBe("YouTube");
  });
});
