// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Card, TrackIcon } from "@/ui";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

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

  it("[NFR-A11Y-08] turns half a turn and back over 600 ms each way while turning, and not under reduced motion", () => {
    const css = read("src", "ui", "card.css");
    // 600 ms there and 600 ms back, each eased, so the logo settles as drawn:
    // held at 180 degrees its snakes would sit in each other's colors.
    expect(css).toMatch(
      /\.card-track\[data-interactive\] \.python-logo-turn\[data-turning\] \{\s*animation: python-logo-turn calc\(var\(--motion-logo-turn\) \* 2\) ease-in-out;/,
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

describe("the Python logo's turn on a linked card", () => {
  const card = () => {
    const { container, unmount } = render(
      <Card as="li" interactive track="python">
        <a href="/courses/a">A</a>
        <a href="/learn/a/b">B</a>
      </Card>,
    );
    const item = container.querySelector("li");
    const group = container.querySelector(".python-logo-turn");
    if (item === null || group === null) throw new Error("no card or logo");
    return { item, group, links: [...item.querySelectorAll("a")], unmount };
  };
  /** Stubs the reduced-motion setting; the result changes it as the system would. */
  const reducedMotion = (matches: boolean) => {
    const listeners = new Set<() => void>();
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches,
      media: query,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }));
    return () => {
      for (const listener of listeners) listener();
    };
  };

  it("[NFR-A11Y-08] starts when the pointer enters, and runs to its end after the pointer leaves", () => {
    reducedMotion(false);
    const { item, group } = card();
    fireEvent.pointerEnter(item);
    expect(group.hasAttribute("data-turning")).toBe(true);
    // Leaving does not stop it: only the end of the turn does.
    fireEvent.pointerLeave(item);
    expect(group.hasAttribute("data-turning")).toBe(true);
    fireEvent.animationEnd(group);
    expect(group.hasAttribute("data-turning")).toBe(false);
  });

  it("[NFR-A11Y-08] starts when focus moves into the card, not when it moves between the card's links", () => {
    reducedMotion(false);
    const { group, links } = card();
    const [first, second] = links;
    if (first === undefined || second === undefined) throw new Error("two links");
    first.focus();
    expect(group.hasAttribute("data-turning")).toBe(true);
    fireEvent.animationEnd(group);
    // Tab to the card's second link: the focus comes from inside the card.
    second.focus();
    expect(group.hasAttribute("data-turning")).toBe(false);
  });

  it("[NFR-A11Y-08] marks the logo once it can turn, so a journey hovers only then", () => {
    const { group } = card();
    expect(group.hasAttribute("data-turn-armed")).toBe(true);
  });

  it("[NFR-A11Y-08] does not start again as the pointer moves over the card's text after a turn", () => {
    reducedMotion(false);
    const { item, group, links } = card();
    fireEvent.pointerEnter(item);
    fireEvent.animationEnd(group);
    // pointerover bubbles from every child; only entering the card counts.
    fireEvent.pointerOver(links[0]!);
    fireEvent.mouseOver(links[0]!);
    expect(group.hasAttribute("data-turning")).toBe(false);
  });

  it("[NFR-A11Y-08] ends when the browser cancels the turn", () => {
    reducedMotion(false);
    const { item, group } = card();
    fireEvent.pointerEnter(item);
    fireEvent(group, new Event("animationcancel"));
    expect(group.hasAttribute("data-turning")).toBe(false);
  });

  it("[NFR-A11Y-08] does not start when focus comes back to the same link with the window", () => {
    reducedMotion(false);
    const { group, links } = card();
    const [first] = links;
    if (first === undefined) throw new Error("a link");
    first.focus();
    expect(group.hasAttribute("data-turning")).toBe(true);
    fireEvent.animationEnd(group);
    fireEvent.blur(window);
    fireEvent.focusIn(first);
    expect(group.hasAttribute("data-turning")).toBe(false);
  });

  it("[NFR-A11Y-08] stops listening once the card is gone", () => {
    reducedMotion(false);
    const { item, group, unmount } = card();
    const removed = vi.spyOn(item, "removeEventListener");
    unmount();
    expect(group.hasAttribute("data-turn-armed")).toBe(false);
    expect(removed.mock.calls.map(([type]) => type).sort()).toEqual(["focusin", "pointerenter"]);
    fireEvent.pointerEnter(item);
    expect(group.hasAttribute("data-turning")).toBe(false);
  });

  it("[NFR-A11Y-08] ends a turn when reduced motion is turned on in the middle of it", () => {
    const change = reducedMotion(false);
    const { item, group } = card();
    fireEvent.pointerEnter(item);
    expect(group.hasAttribute("data-turning")).toBe(true);
    change();
    expect(group.hasAttribute("data-turning")).toBe(false);
  });

  it("[NFR-A11Y-08] does not start under reduced motion", () => {
    reducedMotion(true);
    const { item, group } = card();
    fireEvent.pointerEnter(item);
    expect(group.hasAttribute("data-turning")).toBe(false);
  });

  it("[NFR-A11Y-08] does not turn on a card that leads nowhere", () => {
    reducedMotion(false);
    const { container } = render(
      <Card as="li" soon track="python">
        <p>A</p>
      </Card>,
    );
    const item = container.querySelector("li");
    if (item === null) throw new Error("no card");
    fireEvent.pointerEnter(item);
    expect(container.querySelector("[data-turning]")).toBeNull();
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
