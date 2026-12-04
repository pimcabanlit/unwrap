// Reads a JPEG's size and removes its metadata before it is stored. The page re-encodes every photo as
// JPEG in the browser, which already drops EXIF, but the function can't trust the page: a photo sent
// straight to the API could carry its GPS position. So every upload is parsed up to the image data,
// and APP1 to APP15 segments (EXIF, XMP, IPTC and the like), JFXX thumbnails and comments are dropped,
// as is anything after the end of the image, except the ICC
// colour profile (APP2 "ICC_PROFILE") and Adobe's colour-transform flag (APP14), which change how the
// photo looks and say nothing about where it was taken.

export type Jpeg = { bytes: Uint8Array; width: number; height: number };

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
const JFIF = [0x4a, 0x46, 0x49, 0x46, 0x00]; // "JFIF\0"
const ICC = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00]; // "ICC_PROFILE\0"

/** Whether the first bytes are a JPEG's (FF D8 FF). */
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function keepSegment(marker: number, bytes: Uint8Array, start: number, end: number): boolean {
  if (marker === 0xfe) return false; // COM
  if (marker === 0xee) return true; // APP14 Adobe
  if (marker === 0xe0) return JFIF.every((b, i) => start + i < end && bytes[start + i] === b); // JFIF, not a JFXX thumbnail
  if (marker === 0xe2) return ICC.every((b, i) => start + i < end && bytes[start + i] === b);
  if (marker >= 0xe1 && marker <= 0xef) return false; // APP1 to APP15
  return true; // tables, frame and scan headers and the rest
}

/**
 * The photo's size and its bytes without metadata, or null when it isn't a JPEG that can be read.
 * Every segment is read, including those between a progressive photo's scans, and anything after the
 * end-of-image marker (a second image some phones append, with its own EXIF) is dropped.
 */
export function stripJpeg(bytes: Uint8Array): Jpeg | null {
  if (!looksLikeJpeg(bytes)) return null;
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let width = 0;
  let height = 0;
  let scanned = false;
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    while (i < bytes.length && bytes[i] === 0xff) i++; // fill bytes
    if (i >= bytes.length) return null;
    const marker = bytes[i]!;
    const at = i - 1;
    i++;
    if (marker === 0xd9) {
      // End of image: keep it and drop whatever follows.
      if (!scanned) return null;
      parts.push(bytes.subarray(at, i));
      return { bytes: concat(parts), width, height };
    }
    if (marker === 0xd8) return null;
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      parts.push(bytes.subarray(at, i));
      continue;
    }
    if (i + 2 > bytes.length) return null;
    const len = (bytes[i]! << 8) | bytes[i + 1]!;
    if (len < 2 || i + len > bytes.length) return null;
    const dataStart = i + 2;
    const end = i + len;
    if (SOF.has(marker)) {
      if (len < 7) return null;
      height = (bytes[dataStart + 1]! << 8) | bytes[dataStart + 2]!;
      width = (bytes[dataStart + 3]! << 8) | bytes[dataStart + 4]!;
    }
    if (keepSegment(marker, bytes, dataStart, end)) parts.push(bytes.subarray(at, end));
    i = end;
    if (marker === 0xda) {
      // Start of scan: image data follows, up to the next marker (FF then anything but 00, FF or a restart).
      if (!width || !height) return null;
      scanned = true;
      let j = i;
      while (j < bytes.length) {
        if (bytes[j] === 0xff && j + 1 < bytes.length) {
          const next = bytes[j + 1]!;
          if (next !== 0x00 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) break;
        }
        j++;
      }
      parts.push(bytes.subarray(i, j));
      if (j >= bytes.length) return { bytes: concat(parts), width, height }; // cut off before its end marker
      i = j;
    }
  }
  return scanned ? { bytes: concat(parts), width, height } : null;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
