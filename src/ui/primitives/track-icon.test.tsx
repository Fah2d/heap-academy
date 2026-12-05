// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TrackIcon } from "@/ui";

afterEach(cleanup);

// The marks the owner approved (docs/spec/11-arabic-and-catalog-plan.md
// section 5) live in /brand; the interface draws them inline. These tests
// fail when a drawing differs from its file.
const root = process.cwd();
const read = (...path: string[]) => readFileSync(join(root, ...path), "utf8");
const parse = (file: string) =>
  new DOMParser().parseFromString(read("brand", file), "image/svg+xml").documentElement;

const tokens = read("src", "ui", "tokens.css");
const token = (name: string) =>
  new RegExp(`${name}:\\s*(#[0-9a-f]{6});`, "i").exec(tokens)?.[1]?.toLowerCase();

const drawn = (track: "python" | "machine-learning" | "java") => {
  const { container } = render(<TrackIcon track={track} />);
  const svg = container.querySelector("svg");
  if (svg === null) throw new Error("no svg");
  return svg;
};

describe("the Python logo", () => {
  const logo = parse("python-logo.svg");

  it("[FR-CAT-01] is the Devicon file, saved byte for byte", () => {
    const sha = createHash("sha256")
      .update(readFileSync(join(root, "brand", "python-logo.svg")))
      .digest("hex");
    expect(sha).toBe("71493b4a732f0532b3a03a7a95da3ee11a65766367c8303b901ffbe7bf91a3a2");
    expect(read("brand", "README.md")).toContain(sha);
  });

  it("[FR-CAT-01] draws the file's two snakes, unchanged, and nothing else", () => {
    const svg = drawn("python");
    const filePaths = [...logo.querySelectorAll("path")];
    // The third path is the grey shadow ellipse, left out (brand/README.md).
    expect(filePaths).toHaveLength(3);
    expect(filePaths[2]?.getAttribute("opacity")).toBe(".444");
    const snakes = (paths: Element[]) =>
      paths.map((path) => ({
        d: path.getAttribute("d"),
        transform: path.getAttribute("transform"),
      }));
    expect(snakes([...svg.querySelectorAll("path")])).toEqual(snakes(filePaths.slice(0, 2)));
    expect(svg.getAttribute("viewBox")).toBe(logo.getAttribute("viewBox"));
  });

  it("[FR-CAT-01] fills each snake with the file's gradient: its line, placement and colors", () => {
    const svg = drawn("python");
    const gradient = (element: Element) => ({
      units: element.getAttribute("gradientUnits"),
      transform: element.getAttribute("gradientTransform"),
      line: ["x1", "y1", "x2", "y2"].map((name) => element.getAttribute(name)),
    });
    const fileGradients = [...logo.querySelectorAll("linearGradient")];
    const drawnGradients = [...svg.querySelectorAll("linearGradient")];
    expect(drawnGradients.map(gradient)).toEqual(fileGradients.map(gradient));
    // Each snake points at its own gradient.
    const [blue, yellow] = [...svg.querySelectorAll("path")];
    expect(blue?.getAttribute("fill")).toBe(`url(#${drawnGradients[0]?.id ?? "none"})`);
    expect(yellow?.getAttribute("fill")).toBe(`url(#${drawnGradients[1]?.id ?? "none"})`);
    // The stop colors come from tokens.css, which must hold the file's.
    const fileStops = fileGradients.map((element) =>
      [...element.querySelectorAll("stop")].map((stop) =>
        stop.getAttribute("stop-color")?.toLowerCase(),
      ),
    );
    const drawnStops = drawnGradients.map((element) =>
      [...element.querySelectorAll("stop")].map((stop) =>
        token(`--${stop.getAttribute("class") ?? ""}`),
      ),
    );
    expect(drawnStops).toEqual(fileStops);
  });

  it("[FR-CAT-01] names its gradients apart, so two cards on a page do not share them", () => {
    const { container } = render(
      <>
        <TrackIcon track="python" />
        <TrackIcon track="python" />
      </>,
    );
    const ids = [...container.querySelectorAll("linearGradient")].map((element) => element.id);
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) expect(id).toMatch(/^[\w-]+$/);
  });

  it("[NFR-A11Y-08] turns half a turn on a linked card's hover or focus over 600 ms and back, and not under reduced motion", () => {
    const css = read("src", "ui", "card.css");
    // 600 ms there and 600 ms back, each eased, so the logo settles as drawn:
    // held at 180 degrees its snakes would sit in each other's colors.
    expect(css).toMatch(
      /\.card-track\[data-interactive\]:is\(:hover, :focus-within\) \.python-logo-turn \{\s*animation: python-logo-turn calc\(var\(--motion-logo-turn\) \* 2\) ease-in-out;/,
    );
    expect(css).toMatch(/@keyframes python-logo-turn \{\s*50% \{\s*rotate: 180deg;\s*\}\s*\}/);
    expect(tokens).toMatch(/--motion-logo-turn:\s*600ms;/);
    const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n {2}\}/.exec(
      css,
    )?.[1];
    expect(reduced).toContain(".python-logo-turn");
    expect(reduced).toMatch(/animation:\s*none !important;/);
  });
});

describe("the track icons", () => {
  const geometry = (svg: Element) => ({
    viewBox: svg.getAttribute("viewBox"),
    strokeWidth: svg.getAttribute("stroke-width"),
    strokeLinecap: svg.getAttribute("stroke-linecap"),
    strokeLinejoin: svg.getAttribute("stroke-linejoin"),
    parts: [...svg.querySelectorAll("path, circle")].map((part) => ({
      part: part.getAttribute("data-part"),
      d: part.getAttribute("d"),
      cx: part.getAttribute("cx"),
      cy: part.getAttribute("cy"),
      r: part.getAttribute("r"),
    })),
  });

  it.each([
    ["machine-learning", "track-machine-learning.svg", "--track-machine-learning"],
    ["java", "track-java.svg", "--track-java"],
  ] as const)(
    "[FR-CAT-01] draws %s as %s: monoline, 2-unit stroke on the 56-unit grid, in its track's color",
    (track, file, color) => {
      const brand = parse(file);
      const svg = drawn(track);
      expect(geometry(svg)).toEqual(geometry(brand));
      expect(geometry(brand)).toMatchObject({ viewBox: "0 0 56 56", strokeWidth: "2" });
      expect(brand.getAttribute("fill")).toBe("none");
      expect(brand.getAttribute("stroke")?.toLowerCase()).toBe(token(color));
      expect(svg.getAttribute("class")).toContain(`stroke-track-${track}`);
    },
  );
});

describe("every track mark", () => {
  it.each(["python", "machine-learning", "java"] as const)(
    "[NFR-A11Y-01] %s is decoration: hidden from screen readers, never focusable, 40 px",
    (track) => {
      const svg = drawn(track);
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.getAttribute("focusable")).toBe("false");
      expect(svg.getAttribute("class")).toContain("size-glyph");
      expect(tokens).toMatch(/--spacing-glyph:\s*2\.5rem;/);
    },
  );
});
