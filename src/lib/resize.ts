// Photos are made smaller in the browser before they leave it: at most 1,600 pixels on the long side,
// re-encoded as JPEG, which also drops the camera's EXIF data (its GPS position among it). Turned the
// right way up first, from the photo's own orientation. The server checks the result again.

import { PHOTO_LIMITS } from "../../shared/interview.ts";

export class PhotoError extends Error {}

/** Files larger than this aren't even opened: no phone photo is this big. */
const MAX_ORIGINAL_BYTES = 40 * 1024 * 1024;

/** The size a photo is drawn at: the long side at most `longSide`, never enlarged. */
export function fitWithin(width: number, height: number, longSide: number = PHOTO_LIMITS.longSide): { width: number; height: number } {
  const scale = Math.min(1, longSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function resizePhoto(file: File): Promise<Blob> {
  if (file.size > MAX_ORIGINAL_BYTES) throw new PhotoError("That photo is too big.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoError("That file isn't a photo Tala can open. Try a JPEG or PNG.");
  }
  try {
    const size = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new PhotoError("This browser can't make the photo smaller. Try another browser.");
    ctx.fillStyle = "#ffffff"; // transparent PNGs get a white background, as JPEG has no transparency
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    for (const quality of [0.86, 0.75, 0.6]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (!blob || blob.type !== "image/jpeg") throw new PhotoError("This browser can't make the photo smaller. Try another browser.");
      if (blob.size <= PHOTO_LIMITS.bytes) return blob;
    }
    throw new PhotoError("That photo is too big.");
  } finally {
    bitmap.close();
  }
}
