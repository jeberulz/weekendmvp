import { AVATAR_MAX_BYTES, AVATAR_MAX_SOURCE_BYTES, AVATAR_SIZE_PX } from "./avatar";

/**
 * WP118: browser-only. Turns a picked image into a centred square JPEG of at
 * most 512 px before upload. Re-encoding through a canvas drops camera
 * metadata such as location, and fills transparency with the card colour.
 */

export type AvatarPrepareError = "source_too_large" | "unreadable" | "encode_failed";

export class AvatarPrepareFailure extends Error {
  constructor(readonly reason: AvatarPrepareError) {
    super(reason);
    this.name = "AvatarPrepareFailure";
  }
}

const BACKGROUND = "#fffdf9";
const QUALITIES = [0.9, 0.82, 0.74, 0.66, 0.58];

async function decode(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    // Browsers apply the photo's EXIF orientation when they draw an <img>.
    await image.decode();
    if (image.naturalWidth === 0 || image.naturalHeight === 0) throw new AvatarPrepareFailure("unreadable");
    return image;
  } catch (error) {
    if (error instanceof AvatarPrepareFailure) throw error;
    throw new AvatarPrepareFailure("unreadable");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvas(side: number) {
  const element = document.createElement("canvas");
  element.width = side;
  element.height = side;
  const context = element.getContext("2d");
  if (context === null) throw new AvatarPrepareFailure("encode_failed");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return { element, context };
}

/** Halves the size in steps, so a large photo stays sharp at 512 px. */
function squareCrop(image: HTMLImageElement): HTMLCanvasElement {
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const target = Math.max(1, Math.min(AVATAR_SIZE_PX, side));
  const sx = (image.naturalWidth - side) / 2;
  const sy = (image.naturalHeight - side) / 2;

  let current = Math.max(target, side);
  while (current / 2 >= target * 2) current = Math.round(current / 2);
  let step = canvas(current);
  step.context.fillStyle = BACKGROUND;
  step.context.fillRect(0, 0, current, current);
  step.context.drawImage(image, sx, sy, side, side, 0, 0, current, current);

  while (current > target) {
    const next = Math.max(target, Math.round(current / 2));
    const smaller = canvas(next);
    smaller.context.drawImage(step.element, 0, 0, current, current, 0, 0, next, next);
    step = smaller;
    current = next;
  }
  return step.element;
}

function toJpeg(element: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => element.toBlob(resolve, "image/jpeg", quality));
}

export async function prepareAvatar(file: Blob): Promise<ArrayBuffer> {
  if (file.size > AVATAR_MAX_SOURCE_BYTES) throw new AvatarPrepareFailure("source_too_large");
  const square = squareCrop(await decode(file));
  for (const quality of QUALITIES) {
    const blob = await toJpeg(square, quality);
    if (blob === null) break;
    if (blob.size <= AVATAR_MAX_BYTES) return await blob.arrayBuffer();
  }
  throw new AvatarPrepareFailure("encode_failed");
}
