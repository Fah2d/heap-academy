// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Avatar } from "@/ui";
import { initialOf } from "./avatar";

afterEach(cleanup);

describe("[FR-PRF-02] Avatar", () => {
  it.each([
    ["sam", "S"],
    ["  نورة", "ن"],
    ["سامي", "س"],
    ["émile", "É"],
    ["🐍 Py", "🐍"],
    ["👩🏽‍💻 Dev", "👩🏽‍💻"],
    ["", ""],
  ])("takes the first grapheme of %j", (name, initial) => {
    expect(initialOf(name)).toBe(initial);
  });

  it("draws the same letter whatever the runtime's locale, so server and browser agree", () => {
    // A Turkish browser's own upper case of "i" is "İ".
    const turkish = vi.spyOn(String.prototype, "toLocaleUpperCase").mockImplementation(function (
      this: string,
    ) {
      return this.replaceAll("i", "İ").toUpperCase();
    });
    expect(initialOf("ilker")).toBe("I");
    turkish.mockRestore();
  });

  it("shows the initial on --surface-3 in --text, hidden from assistive technology beside the name", () => {
    const { container } = render(<Avatar name="Sam" size="header" alt="" />);
    const circle = container.firstElementChild;
    expect(circle?.getAttribute("aria-hidden")).toBe("true");
    expect(circle?.textContent).toBe("S");
    expect(circle?.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["bg-surface-3", "text-text", "rounded-pill", "size-avatar"]),
    );
  });

  it("names the initial as the learner where it stands for them", () => {
    render(<Avatar name="سامي" size="profile" alt="سامي" />);
    const image = screen.getByRole("img", { name: "سامي" });
    expect(image.className.split(/\s+/)).toContain("size-avatar-lg");
  });

  it("shows the picture with its size and text alternative", () => {
    render(<Avatar name="Sam" src="/api/avatar?v=abc" size="profile" alt="Sam" />);
    const image = screen.getByRole("img", { name: "Sam" });
    expect(image.tagName).toBe("IMG");
    expect(image.getAttribute("src")).toMatch(/(^|\/\/[^/]+)\/api\/avatar\?v=abc$/);
    expect(image.getAttribute("loading")).toBe("lazy");
    expect(image.getAttribute("width")).toBe("96");
    expect(image.getAttribute("height")).toBe("96");
  });

  // docs/spec/15-leaderboard-and-frames-plan.md sections 2.3 and 2.5.
  it("[FR-LDB-01] draws a leaderboard row's picture at 40 px, with a fixed width and height", () => {
    const { container, rerender } = render(<Avatar name="Sam" size="row" alt="" />);
    expect(container.firstElementChild?.className.split(/\s+/)).toContain("size-avatar-row");
    rerender(<Avatar name="Sam" src="/api/leaderboard/picture/abc" size="row" alt="" />);
    const image = container.querySelector("img");
    expect(image?.getAttribute("width")).toBe("40");
    expect(image?.getAttribute("height")).toBe("40");
    expect(image?.getAttribute("alt")).toBe("");
  });

  it("[FR-LDB-01] loads a picture at once when asked, and lazily otherwise", () => {
    const { container, rerender } = render(
      <Avatar name="Sam" src="/api/leaderboard/picture/abc" size="row" alt="" eager />,
    );
    expect(container.querySelector("img")?.getAttribute("loading")).toBe("eager");
    rerender(<Avatar name="Sam" src="/api/leaderboard/picture/abc" size="row" alt="" />);
    expect(container.querySelector("img")?.getAttribute("loading")).toBe("lazy");
  });

  it("falls back to the initial when the picture cannot be loaded", () => {
    const { container } = render(
      <Avatar name="Sam" src="/api/avatar?v=gone" size="header" alt="" />,
    );
    const image = container.querySelector("img");
    if (image === null) throw new Error("no picture");
    fireEvent.error(image);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("S");
  });
});

// docs/spec/15-leaderboard-and-frames-plan.md section 3.3.
const frameCss = readFileSync(join(process.cwd(), "src", "ui", "frame.css"), "utf8");
// The frames frame.css draws; src/features/profile/frames-catalog.test.ts holds
// them to src/domain/frames.ts and to the catalog.
const FRAMES = [...frameCss.matchAll(/^\.avatar-frame\[data-frame="([a-z0-9-]+)"\]::before/gm)].map(
  (match) => match[1] ?? "",
);

describe("[FR-FRM-03] Avatar with a frame", () => {
  it("knows the eight frames", () => {
    expect(FRAMES).toHaveLength(8);
  });

  it("draws the shop's picture at 56 px, with a fixed width and height", () => {
    const { container, rerender } = render(<Avatar name="Sam" size="shop" alt="" />);
    expect(container.firstElementChild?.className.split(/\s+/)).toContain("size-avatar-shop");
    rerender(<Avatar name="Sam" src="/api/avatar?v=abc" size="shop" alt="" />);
    const image = container.querySelector("img");
    expect(image?.getAttribute("width")).toBe("56");
    expect(image?.getAttribute("height")).toBe("56");
  });

  it("left out, draws the bare picture with no room for a ring", () => {
    const { container } = render(<Avatar name="Sam" size="header" alt="" />);
    expect(container.querySelector(".avatar-frame")).toBeNull();
  });

  it("as null, keeps the room of a ring and draws none", () => {
    const { container } = render(<Avatar name="Sam" size="row" alt="" frame={null} />);
    const box = container.querySelector(".avatar-frame");
    expect(box?.getAttribute("data-size")).toBe("row");
    expect(box?.hasAttribute("data-frame")).toBe(false);
  });

  it.each(
    FRAMES.flatMap((id) =>
      (["header", "row", "shop", "profile"] as const).map((size) => [id, size] as const),
    ),
  )("draws %s at the %s size around the picture, which keeps its size", (id, size) => {
    const pixels = { header: "28", row: "40", shop: "56", profile: "96" }[size];
    const { container } = render(
      <Avatar name="Sam" src="/api/avatar?v=abc" size={size} alt="" frame={id} />,
    );
    const box = container.querySelector(".avatar-frame");
    expect(box?.getAttribute("data-frame")).toBe(id);
    expect(box?.getAttribute("data-size")).toBe(size);
    expect(container.querySelector("img")?.getAttribute("width")).toBe(pixels);
    expect(frameCss).toContain(`.avatar-frame[data-frame="${id}"]::before`);
  });

  it("draws a frame around the initial too", () => {
    const { container } = render(<Avatar name="Sam" size="profile" alt="Sam" frame="ring-mint" />);
    const box = container.querySelector(".avatar-frame");
    expect(box?.getAttribute("data-frame")).toBe("ring-mint");
    expect(screen.getByRole("img", { name: "Sam" }).textContent).toBe("S");
  });

  it("draws no ring for an ID it does not know: no rule names it", () => {
    const { container } = render(<Avatar name="Sam" size="row" alt="" frame="ring-gold" />);
    expect(container.querySelector(".avatar-frame")).not.toBeNull();
    expect(frameCss).not.toContain("ring-gold");
  });

  it("adds nothing for assistive technology: the name or the card says it", () => {
    const { container } = render(<Avatar name="Sam" size="header" alt="" frame="ring-sky" />);
    const box = container.querySelector(".avatar-frame");
    expect(box?.getAttribute("role")).toBeNull();
    expect(box?.getAttribute("aria-label")).toBeNull();
    expect(box?.textContent).toBe("S");
  });
});
