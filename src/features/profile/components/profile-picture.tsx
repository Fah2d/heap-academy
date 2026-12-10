"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { FileTrigger } from "react-aria-components";
import {
  AVATAR_CHANGES_PER_HOUR,
  AVATAR_QUALITY,
  AVATAR_SIZE,
  centredCrop,
  type Crop,
  encodeLosslessWebp,
  MAX_AVATAR_BYTES,
  MAX_SOURCE_BYTES,
  moveCrop,
} from "@/domain/avatar";
import type { Translator } from "@/messages/translator";
import { Avatar, Button, ConfirmDialog, Notice } from "@/ui";

/** What every action can answer (the action wrapper's own failures). */
type ActionFailure =
  "rate_limited" | "unavailable" | "invalid_input" | "not_signed_in" | "not_found";
/** updateAvatar's failures: the wrapper's, and the server's check of the picture. */
type UpdateFailure = ActionFailure | "too_large" | "not_an_image";

type Answer<Failure extends string> = { ok: true } | { ok: false; error: Failure };

export type PictureActions = {
  updateAvatar: (input: { picture: string }) => Promise<Answer<UpdateFailure>>;
  removeAvatar: (input: Record<string, never>) => Promise<Answer<ActionFailure>>;
};

/** The files the picker offers (docs/spec/12-profile-picture-plan.md section 3). */
const ACCEPTED = ["image/png", "image/jpeg", "image/webp"];

type Placing = { bitmap: ImageBitmap; crop: Crop };
type Message = { kind: "success" | "error"; text: string };

/** Base64 of bytes, a slice at a time so a large picture does not overflow the call stack. */
function base64(bytes: Uint8Array): string {
  let text = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(text);
}

/**
 * The placed square as WebP bytes: the browser's own encoder at quality 0.85,
 * or, where the canvas cannot write WebP (WebKit answers with a PNG), the
 * lossless encoder of src/domain/avatar.ts. Either way the picture is drawn
 * again from its pixels, so no metadata of the original file (a photo's
 * location among them) is kept.
 */
async function webpOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", AVATAR_QUALITY);
  });
  if (blob?.type === "image/webp") return new Uint8Array(await blob.arrayBuffer());
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("profile picture: no 2D context");
  return encodeLosslessWebp(
    context.getImageData(0, 0, AVATAR_SIZE, AVATAR_SIZE).data,
    AVATAR_SIZE,
    AVATAR_SIZE,
  );
}

function saveFailure(t: Translator<"profile">, error: UpdateFailure, hasPicture: boolean): string {
  switch (error) {
    case "too_large":
      return t("pictureTooDetailed");
    case "not_an_image":
      return t("pictureNotImage");
    case "rate_limited":
      return t("pictureRateLimited", { count: AVATAR_CHANGES_PER_HOUR });
    case "not_signed_in":
      return t("pictureSignedOut");
    case "unavailable":
    case "invalid_input":
    case "not_found":
      return hasPicture ? t("pictureFailedKept") : t("pictureFailed");
    default:
      return error satisfies never;
  }
}

function removeFailure(t: Translator<"profile">, error: ActionFailure): string {
  switch (error) {
    case "rate_limited":
      return t("pictureRateLimited", { count: AVATAR_CHANGES_PER_HOUR });
    case "not_signed_in":
      return t("pictureSignedOut");
    case "unavailable":
    case "invalid_input":
    case "not_found":
      return t("removeFailed");
    default:
      return error satisfies never;
  }
}

/**
 * The learner's picture, and changing or removing it (FR-PRF-02;
 * docs/spec/12-profile-picture-plan.md sections 3 and 4). The picked file
 * never leaves the browser as it is: a square of it is drawn at 256 by 256
 * and only that is sent. `children` is the display name and its editor,
 * which sit beside the picture so both are changed in one place.
 */
export function ProfilePicture({
  name,
  src,
  frame,
  actions,
  children,
}: {
  name: string;
  /** The current picture's address, or nothing when the learner has none. */
  src: string | undefined;
  /** The frame the learner wears, or null (docs/spec/15-leaderboard-and-frames-plan.md section 3.3). */
  frame: string | null;
  actions: PictureActions;
  children: ReactNode;
}) {
  const t = useTranslations("profile");
  const router = useRouter();
  const helpId = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  // The picture just saved, shown while the page renders again with it; or
  // `null` once it is removed. Kept with the address it replaces, so a new
  // address from the server wins.
  const [local, setLocal] = useState<{ shown: string | null; replacing: string | undefined }>();
  // Focus owed to Change picture after the control that had it goes away
  // (Save, Cancel, or a removed picture's Remove).
  const pictureGroup = useRef<HTMLDivElement>(null);
  const placeRegion = useRef<HTMLDivElement>(null);
  const [owesFocus, setOwesFocus] = useState(false);
  const [saving, startSaving] = useTransition();
  const [removing, startRemoving] = useTransition();

  const shown = local !== undefined && local.replacing === src ? local.shown : (src ?? null);
  const hasPicture = shown !== null;

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (placing === null || context === null || context === undefined) return;
    const { bitmap, crop } = placing;
    context.clearRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    context.drawImage(bitmap, crop.x, crop.y, crop.side, crop.side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  }, [placing]);

  useEffect(() => () => placing?.bitmap.close(), [placing?.bitmap]);

  // Change picture goes away when a picture is picked: focus moves to the
  // circle, which says what it is and takes the arrow keys at once.
  const isPlacing = placing !== null;
  useEffect(() => {
    if (isPlacing) placeRegion.current?.focus();
  }, [isPlacing]);

  // Given once Change picture can take it: it is disabled until a removal
  // has ended, which is after the removal's own updates, and a frame later,
  // because Remove's dialog keeps the page inert until it has gone. React
  // Aria's return of focus to Remove, which no longer exists, then finds the
  // focus placed and leaves it.
  useEffect(() => {
    if (!owesFocus || removing) return;
    const frame = requestAnimationFrame(() => {
      // Change picture is the group's first button.
      pictureGroup.current?.querySelector<HTMLButtonElement>("button")?.focus();
      setOwesFocus(false);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [owesFocus, removing]);

  async function pick(files: FileList | null) {
    const file = files?.[0];
    if (file === undefined) return;
    setMessage(null);
    if (!ACCEPTED.includes(file.type)) {
      setMessage({ kind: "error", text: t("pictureNotImage") });
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      setMessage({
        kind: "error",
        text: t("pictureTooLarge", { megabytes: MAX_SOURCE_BYTES / (1024 * 1024) }),
      });
      return;
    }
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      // A file whose type says picture but whose bytes the browser cannot read.
      setMessage({ kind: "error", text: t("pictureNotImage") });
      return;
    }
    setPlacing({ bitmap, crop: centredCrop(bitmap.width, bitmap.height) });
  }

  function move(dx: number, dy: number) {
    setPlacing((current) =>
      current === null
        ? null
        : {
            ...current,
            crop: moveCrop(current.crop, current.bitmap.width, current.bitmap.height, dx, dy),
          },
    );
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY };
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (drag.current === null || placing === null) return;
    // Screen pixels to picture pixels: the shown square is the crop's side.
    const scale = placing.crop.side / event.currentTarget.clientWidth;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    drag.current = { x: event.clientX, y: event.clientY };
    // Dragging the picture right shows more of its left side.
    move(-dx * scale, -dy * scale);
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (placing === null) return;
    const step = Math.max(1, Math.round(placing.crop.side / 20));
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const delta = moves[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    move(...delta);
  }

  function stopPlacing() {
    setPlacing(null);
    setOwesFocus(true);
  }

  function save() {
    const element = canvas.current;
    if (element === null || saving) return;
    setMessage(null);
    startSaving(async () => {
      let answer: Answer<UpdateFailure>;
      let picture = "";
      try {
        const bytes = await webpOf(element);
        if (bytes.length > MAX_AVATAR_BYTES) {
          setMessage({ kind: "error", text: t("pictureTooDetailed") });
          return;
        }
        picture = base64(bytes);
        answer = await actions.updateAvatar({ picture });
      } catch {
        answer = { ok: false, error: "unavailable" };
      }
      if (!answer.ok) {
        setMessage({ kind: "error", text: saveFailure(t, answer.error, hasPicture) });
        return;
      }
      setLocal({ shown: `data:image/webp;base64,${picture}`, replacing: src });
      setMessage({ kind: "success", text: t("pictureSaved") });
      stopPlacing();
      router.refresh();
    });
  }

  function remove() {
    setMessage(null);
    startRemoving(async () => {
      let answer: Answer<ActionFailure>;
      try {
        answer = await actions.removeAvatar({});
      } catch {
        answer = { ok: false, error: "unavailable" };
      }
      if (!answer.ok) {
        setMessage({ kind: "error", text: removeFailure(t, answer.error) });
        return;
      }
      setLocal({ shown: null, replacing: src });
      setMessage({ kind: "success", text: t("pictureRemoved") });
      setOwesFocus(true);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-4 sm:gap-5">
        <Avatar name={name} src={shown ?? undefined} size="profile" alt={name} frame={frame} />
        <div className="flex min-w-0 flex-1 flex-col gap-3">{children}</div>
      </div>
      {/* A row of its own under the picture, apart from the name's editor. */}
      {placing === null && (
        <div
          ref={pictureGroup}
          role="group"
          aria-label={t("pictureLabel")}
          className="flex flex-wrap gap-3"
        >
          <FileTrigger acceptedFileTypes={ACCEPTED} onSelect={(files) => void pick(files)}>
            <Button variant="secondary" isDisabled={removing}>
              {t("changePicture")}
            </Button>
          </FileTrigger>
          {hasPicture && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" isPending={removing}>
                  {removing ? t("removingPicture") : t("removePicture")}
                </Button>
              }
              title={t("removeTitle")}
              body={t("removeBody")}
              confirmLabel={t("removePicture")}
              cancelLabel={t("cancel")}
              destructive
              onConfirm={remove}
            />
          )}
        </div>
      )}
      {placing !== null && (
        <div className="flex flex-col items-start gap-3">
          <p id={helpId} className="max-inline-prose text-sm text-text-dim">
            {t("placeHelp")}
          </p>
          {/* The square drawn here is the picture that is sent; the circle
              shows what the header and the profile will show of it. */}
          <div
            ref={placeRegion}
            role="group"
            aria-label={t("placeLabel")}
            aria-describedby={helpId}
            tabIndex={0}
            onKeyDown={keyDown}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            className="size-crop cursor-grab touch-none overflow-hidden rounded-pill border border-border-field bg-surface-3 active:cursor-grabbing"
          >
            <canvas
              ref={canvas}
              width={AVATAR_SIZE}
              height={AVATAR_SIZE}
              aria-hidden="true"
              className="size-full"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onPress={save} isPending={saving}>
              {saving ? t("savingPicture") : t("savePicture")}
            </Button>
            <Button variant="secondary" onPress={stopPlacing} isDisabled={saving}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}
      {message !== null && (
        <Notice
          kind={message.kind}
          kindLabel={message.kind === "error" ? t("errorLabel") : t("successLabel")}
          announce={message.kind === "error" ? "assertive" : "polite"}
        >
          {message.text}
        </Notice>
      )}
    </div>
  );
}
