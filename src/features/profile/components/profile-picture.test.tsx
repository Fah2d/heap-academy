// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AVATAR_CHANGES_PER_HOUR,
  encodeLosslessWebp,
  MAX_AVATAR_BYTES,
  MAX_SOURCE_BYTES,
} from "@/domain/avatar";
import { catalogs, MessagesProvider, translator } from "@/messages/testing";
import { type PictureActions, ProfilePicture } from "./profile-picture";

const words = catalogs.en.profile;
const t = translator("en");
const tooLarge = t("profile.pictureTooLarge", { megabytes: 10 });
const rateLimited = t("profile.pictureRateLimited", { count: 10 });

const mocks = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));

// jsdom draws nothing: a canvas whose context records what is drawn, and a
// browser canvas that writes WebP or, like WebKit, falls back to PNG.
const drawn: unknown[][] = [];
const PIXELS = new Uint8ClampedArray(256 * 256 * 4).fill(255);
let canvasWritesWebp = true;
const BROWSER_WEBP = Uint8Array.from([
  ...new TextEncoder().encode("RIFF"),
  4,
  0,
  0,
  0,
  ...new TextEncoder().encode("WEBP"),
]);

beforeEach(() => {
  vi.clearAllMocks();
  drawn.length = 0;
  canvasWritesWebp = true;
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async (file: File) => {
      if (file.name.startsWith("broken")) throw new Error("cannot decode");
      return { width: 400, height: 300, close: vi.fn() };
    }),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () =>
      ({
        clearRect: () => undefined,
        drawImage: (...args: unknown[]) => drawn.push(args),
        getImageData: () => ({ data: PIXELS }),
      }) as never,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (callback) {
    callback(
      canvasWritesWebp
        ? new Blob([BROWSER_WEBP], { type: "image/webp" })
        : new Blob([Uint8Array.from([0x89, 0x50])], { type: "image/png" }),
    );
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function actions(over: Partial<PictureActions> = {}) {
  return {
    updateAvatar: vi.fn<PictureActions["updateAvatar"]>(async () => ({ ok: true })),
    removeAvatar: vi.fn<PictureActions["removeAvatar"]>(async () => ({ ok: true })),
    ...over,
  };
}

function picture(ui: { src?: string; used?: PictureActions; locale?: "en" | "ar" }): ReactElement {
  return (
    <MessagesProvider locale={ui.locale ?? "en"}>
      <ProfilePicture name="Sam" src={ui.src} frame={null} actions={ui.used ?? actions()}>
        <p>name editor</p>
      </ProfilePicture>
    </MessagesProvider>
  );
}

function choose(file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (input === null) throw new Error("no file input");
  fireEvent.change(input, { target: { files: [file] } });
}

const photo = (name = "photo.jpg", type = "image/jpeg", size = 1000) =>
  new File([new Uint8Array(size)], name, { type });

/** Waits for the live region to draw its sentence, a frame after the region itself. */
async function announced(role: "alert" | "status", text: string) {
  await waitFor(() => {
    expect(screen.getByRole(role).textContent).toContain(text);
  });
}

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

describe("[FR-PRF-02] the profile picture", () => {
  it("shows the learner's initial, named for them, with only Change picture when there is no picture", () => {
    render(picture({}));
    expect(screen.getByRole("img", { name: "Sam" }).textContent).toBe("S");
    expect(screen.getByRole("button", { name: words.changePicture })).toBeTruthy();
    expect(screen.queryByRole("button", { name: words.removePicture })).toBeNull();
    expect(screen.getByText("name editor")).toBeTruthy();
  });

  it("shows the picture and offers Remove picture when there is one", () => {
    render(picture({ src: "/api/avatar?v=abc" }));
    expect(screen.getByRole("img", { name: "Sam" }).tagName).toBe("IMG");
    expect(screen.getByRole("button", { name: words.removePicture })).toBeTruthy();
  });

  it("offers only PNG, JPEG and WebP files", () => {
    render(picture({}));
    expect(document.querySelector('input[type="file"]')?.getAttribute("accept")).toBe(
      "image/png,image/jpeg,image/webp",
    );
  });

  it.each([
    ["a file that is not a picture", photo("notes.txt", "text/plain"), words.pictureNotImage],
    ["a GIF", photo("moving.gif", "image/gif"), words.pictureNotImage],
    ["a picture the browser cannot read", photo("broken.png", "image/png"), words.pictureNotImage],
    ["a file over 10 MB", photo("big.jpg", "image/jpeg", MAX_SOURCE_BYTES + 1), tooLarge],
  ])("refuses %s, says why, and sends nothing", async (_name, file, text) => {
    const used = actions();
    render(picture({ used }));
    choose(file);
    await announced("alert", text);
    expect(screen.queryByRole("group", { name: words.placeLabel })).toBeNull();
    expect(used.updateAvatar).not.toHaveBeenCalled();
  });

  it("draws the largest centred square of the picked picture at 256 by 256", async () => {
    render(picture({}));
    choose(photo());
    await screen.findByRole("group", { name: words.placeLabel });
    expect(drawn.at(-1)?.slice(1)).toEqual([50, 0, 300, 300, 0, 0, 256, 256]);
  });

  it("moves the square with the arrow keys, and stops at the picture's edge", async () => {
    const user = userEvent.setup();
    render(picture({}));
    choose(photo());
    const place = await screen.findByRole("group", { name: words.placeLabel });
    expect(place.getAttribute("aria-describedby")).toBe(
      screen.getByText(words.placeHelp).getAttribute("id"),
    );
    // Change picture has gone: focus is on the circle, which takes the arrows at once.
    await waitFor(() => {
      expect(document.activeElement).toBe(place);
    });
    await user.keyboard("{ArrowLeft}");
    expect(drawn.at(-1)?.slice(1, 3)).toEqual([65, 0]);
    for (let press = 0; press < 10; press += 1) await user.keyboard("{ArrowLeft}");
    expect(drawn.at(-1)?.slice(1, 3)).toEqual([100, 0]);
    await user.keyboard("{ArrowDown}");
    expect(drawn.at(-1)?.slice(1, 3)).toEqual([100, 0]);
  });

  it("moves the square when the picture is dragged", async () => {
    render(picture({}));
    choose(photo());
    const place = await screen.findByRole("group", { name: words.placeLabel });
    Object.defineProperty(place, "clientWidth", { value: 150 });
    place.setPointerCapture = () => undefined;
    fireEvent.pointerDown(place, { pointerId: 1, clientX: 100, clientY: 100 });
    // 10 screen pixels at 150 px for a 300 px square: 20 picture pixels.
    fireEvent.pointerMove(place, { pointerId: 1, clientX: 110, clientY: 100 });
    expect(drawn.at(-1)?.slice(1, 3)).toEqual([30, 0]);
    fireEvent.pointerUp(place, { pointerId: 1 });
    fireEvent.pointerMove(place, { pointerId: 1, clientX: 140, clientY: 100 });
    expect(drawn.at(-1)?.slice(1, 3)).toEqual([30, 0]);
  });

  it("sends the browser's WebP, says it is saved, shows it at once, and returns focus", async () => {
    const user = userEvent.setup();
    const used = actions();
    render(picture({ used }));
    choose(photo());
    await screen.findByRole("group", { name: words.placeLabel });
    await user.click(screen.getByRole("button", { name: words.savePicture }));
    expect(used.updateAvatar).toHaveBeenCalledWith({ picture: base64(BROWSER_WEBP) });
    await announced("status", words.pictureSaved);
    expect(screen.getByRole("img", { name: "Sam" }).getAttribute("src")).toContain(
      `data:image/webp;base64,${base64(BROWSER_WEBP)}`,
    );
    expect(mocks.refresh).toHaveBeenCalled();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: words.changePicture }),
      );
    });
  });

  it("writes a lossless WebP itself where the canvas cannot write WebP", async () => {
    canvasWritesWebp = false;
    const user = userEvent.setup();
    const used = actions();
    render(picture({ used }));
    choose(photo());
    await screen.findByRole("group", { name: words.placeLabel });
    await user.click(screen.getByRole("button", { name: words.savePicture }));
    expect(used.updateAvatar).toHaveBeenCalledWith({
      picture: base64(encodeLosslessWebp(PIXELS, 256, 256)),
    });
  });

  it("refuses a placed picture that comes out over 256 KB, and sends nothing", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (callback) {
      callback(new Blob([new Uint8Array(MAX_AVATAR_BYTES + 1)], { type: "image/webp" }));
    });
    const user = userEvent.setup();
    const used = actions();
    render(picture({ used }));
    choose(photo());
    await screen.findByRole("group", { name: words.placeLabel });
    await user.click(screen.getByRole("button", { name: words.savePicture }));
    await announced("alert", words.pictureTooDetailed);
    expect(used.updateAvatar).not.toHaveBeenCalled();
  });

  it("shows Saving while the picture is sent", async () => {
    const user = userEvent.setup();
    // Answered only at the end: React waits for every action started in a
    // transition before it ends any of them, so one left pending would keep
    // the tests after it pending too.
    let answer: (value: { ok: true }) => void = () => undefined;
    const used = actions({
      updateAvatar: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    render(picture({ used }));
    choose(photo());
    await screen.findByRole("group", { name: words.placeLabel });
    await user.click(screen.getByRole("button", { name: words.savePicture }));
    const saving = await screen.findByRole("button", { name: words.savingPicture });
    expect(saving.getAttribute("data-pending")).toBe("true");
    expect(screen.getByRole("button", { name: words.cancel }).hasAttribute("disabled")).toBe(true);
    answer({ ok: true });
    await announced("status", words.pictureSaved);
  });

  it.each([
    ["unavailable", "/api/avatar?v=abc", words.pictureFailedKept],
    ["unavailable", undefined, words.pictureFailed],
    ["rate_limited", undefined, rateLimited],
    ["invalid_input", undefined, words.pictureFailed],
    ["not_found", "/api/avatar?v=abc", words.pictureFailedKept],
    ["not_signed_in", undefined, words.pictureSignedOut],
    ["too_large", undefined, words.pictureTooDetailed],
    ["not_an_image", undefined, words.pictureNotImage],
  ] as const)(
    "says why a picture was not saved (%s), and keeps the old one",
    async (error, src, text) => {
      const user = userEvent.setup();
      const used = actions({ updateAvatar: async () => ({ ok: false, error }) });
      render(picture({ used, ...(src !== undefined && { src }) }));
      choose(photo());
      await screen.findByRole("group", { name: words.placeLabel });
      await user.click(screen.getByRole("button", { name: words.savePicture }));
      await announced("alert", text);
      // Still placing, so the learner can try again.
      expect(screen.getByRole("group", { name: words.placeLabel })).toBeTruthy();
      expect(
        (await screen.findByRole("button", { name: words.savePicture })).hasAttribute("disabled"),
      ).toBe(false);
      if (src !== undefined) {
        expect(screen.getByRole("img", { name: "Sam" }).getAttribute("src")).toContain(src);
      }
      expect(mocks.refresh).not.toHaveBeenCalled();
    },
  );

  it("says a picture that throws on the way was not saved", async () => {
    const user = userEvent.setup();
    const used = actions({ updateAvatar: () => Promise.reject(new Error("offline")) });
    render(picture({ used }));
    choose(photo());
    await screen.findByRole("group", { name: words.placeLabel });
    await user.click(screen.getByRole("button", { name: words.savePicture }));
    await announced("alert", words.pictureFailed);
  });

  it("sends nothing on Cancel and returns focus to Change picture", async () => {
    const user = userEvent.setup();
    const used = actions();
    render(picture({ used }));
    choose(photo());
    await screen.findByRole("group", { name: words.placeLabel });
    await user.click(screen.getByRole("button", { name: words.cancel }));
    expect(screen.queryByRole("group", { name: words.placeLabel })).toBeNull();
    expect(used.updateAvatar).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: words.changePicture }),
      );
    });
  });

  it("asks before removing the picture, then removes it and shows the initial", async () => {
    const user = userEvent.setup();
    const used = actions();
    render(picture({ used, src: "/api/avatar?v=abc" }));
    await user.click(screen.getByRole("button", { name: words.removePicture }));
    const dialog = screen.getByRole("alertdialog", { name: words.removeTitle });
    expect(within(dialog).getByText(words.removeBody)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: words.removePicture }));
    expect(used.removeAvatar).toHaveBeenCalledWith({});
    await announced("status", words.pictureRemoved);
    expect(screen.getByRole("img", { name: "Sam" }).textContent).toBe("S");
    expect(screen.queryByRole("button", { name: words.removePicture })).toBeNull();
    expect(mocks.refresh).toHaveBeenCalled();
    // Remove has gone, so focus moves to Change picture once it is enabled again.
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: words.changePicture }),
      );
    });
  });

  it("removes nothing when the question is cancelled", async () => {
    const user = userEvent.setup();
    const used = actions();
    render(picture({ used, src: "/api/avatar?v=abc" }));
    await user.click(screen.getByRole("button", { name: words.removePicture }));
    await user.click(screen.getByRole("button", { name: words.cancel }));
    expect(used.removeAvatar).not.toHaveBeenCalled();
  });

  it.each([
    ["unavailable", words.removeFailed],
    ["rate_limited", rateLimited],
    ["not_signed_in", words.pictureSignedOut],
  ] as const)("keeps the picture when removing fails (%s), and says so", async (error, text) => {
    const user = userEvent.setup();
    const used = actions({ removeAvatar: async () => ({ ok: false, error }) });
    render(picture({ used, src: "/api/avatar?v=abc" }));
    await user.click(screen.getByRole("button", { name: words.removePicture }));
    await user.click(screen.getByRole("button", { name: words.removePicture }));
    await announced("alert", text);
    expect(screen.getByRole("img", { name: "Sam" }).tagName).toBe("IMG");
  });

  it("[NFR-I18N-03] writes the size limit in Arabic with Latin digits (design review 2, MINOR 3)", async () => {
    render(picture({ locale: "ar" }));
    choose(photo("big.jpg", "image/jpeg", MAX_SOURCE_BYTES + 1));
    await announced("alert", "حجم هذا الملف أكبر من 10 MB. اختر صورة أصغر.");
  });

  it("[NFR-I18N-03] writes the hourly limit in Arabic with its plural and Latin digits (design review 2, MINOR 3)", async () => {
    const user = userEvent.setup();
    const used = actions({ removeAvatar: async () => ({ ok: false, error: "rate_limited" }) });
    render(picture({ locale: "ar", used, src: "/api/avatar?v=abc" }));
    const ar = catalogs.ar.profile;
    await user.click(screen.getByRole("button", { name: ar.removePicture }));
    await user.click(screen.getByRole("button", { name: ar.removePicture }));
    expect(AVATAR_CHANGES_PER_HOUR).toBe(10);
    await announced("alert", "يمكنك تغيير صورتك 10 مرات في الساعة. حاول مرة أخرى بعد أقل من ساعة.");
  });

  it("[NFR-I18N-04] speaks Arabic under /ar", () => {
    render(picture({ locale: "ar", src: "/api/avatar?v=abc" }));
    const ar = catalogs.ar.profile;
    expect(screen.getByRole("button", { name: ar.changePicture })).toBeTruthy();
    expect(screen.getByRole("button", { name: ar.removePicture })).toBeTruthy();
    expect(screen.getByRole("group", { name: ar.pictureLabel })).toBeTruthy();
  });
});
