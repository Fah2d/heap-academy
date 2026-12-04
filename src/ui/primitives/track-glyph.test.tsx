// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TrackGlyph } from "@/ui";

afterEach(cleanup);

// The approved glyph (docs/spec/10-redesign-plan.md section 0) lives in
// /brand; the interface draws it inline so its parts can move on hover.
const brandFile = readFileSync(join(process.cwd(), "brand", "track-glyph.svg"), "utf8");
const brand = new DOMParser().parseFromString(brandFile, "image/svg+xml").documentElement;

const geometry = (svg: Element) => ({
  viewBox: svg.getAttribute("viewBox"),
  strokeWidth: svg.getAttribute("stroke-width"),
  strokeLinecap: svg.getAttribute("stroke-linecap"),
  paths: [...svg.querySelectorAll("path")].map((path) => ({
    part: path.getAttribute("data-part"),
    d: path.getAttribute("d"),
  })),
  dot: [...svg.querySelectorAll("circle")].map((circle) => ({
    cx: circle.getAttribute("cx"),
    cy: circle.getAttribute("cy"),
    r: circle.getAttribute("r"),
  })),
});

describe("TrackGlyph", () => {
  it("[FR-CAT-01] draws the geometry of brand/track-glyph.svg", () => {
    const { container } = render(<TrackGlyph track="python" />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    if (svg === null) return;
    expect(geometry(svg)).toEqual(geometry(brand));
    expect(geometry(brand).paths).toHaveLength(3);
  });

  it("[NFR-A11Y-01] is decoration: hidden from screen readers and never focusable", () => {
    const { container } = render(<TrackGlyph track="python" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
  });

  it("[FR-CAT-01] colors the brackets as identifiers and the curve and dot as the track", () => {
    const { container } = render(<TrackGlyph track="python" />);
    const part = (name: string) =>
      container.querySelector(`[data-part="${name}"]`)?.getAttribute("class") ?? "";
    expect(part("bracket-start")).toContain("stroke-code-ident");
    expect(part("bracket-end")).toContain("stroke-code-ident");
    expect(part("curve")).toContain("stroke-track-python");
    expect(part("dot")).toContain("fill-track-python");
  });

  it("[NFR-A11Y-08] names each moving part for card.css, which stops them under reduced motion", () => {
    const css = readFileSync(join(process.cwd(), "src", "ui", "card.css"), "utf8");
    expect(css).toMatch(/\.track-glyph-curve/);
    expect(css).toMatch(/\.track-glyph-bracket-start/);
    expect(css).toMatch(/\.track-glyph-bracket-end/);
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
  });
});
