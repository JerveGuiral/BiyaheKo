/**
 * Remove metadata from a JPEG without re-encoding: drops APP1–APP15 (EXIF, XMP, GPS…)
 * and COM segments, keeps APP0 (JFIF) and everything needed to decode the image.
 * The app also strips metadata on the device; this is the server-side safety net (plan §13.2).
 */
export function stripJpegMetadata(input: Buffer): Buffer {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) {
    throw new Error('not_a_jpeg');
  }
  const out: Buffer[] = [input.subarray(0, 2)];
  let i = 2;
  while (i < input.length) {
    if (input[i] !== 0xff) throw new Error('corrupt_jpeg');
    const marker = input[i + 1]!;
    // Fill bytes.
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    // Start of scan: the rest is entropy-coded image data, copy it unchanged.
    if (marker === 0xda) {
      out.push(input.subarray(i));
      break;
    }
    // Standalone markers without a length.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(input.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (marker === 0xd9) {
      out.push(input.subarray(i, i + 2));
      break;
    }
    if (i + 4 > input.length) throw new Error('corrupt_jpeg');
    const len = input.readUInt16BE(i + 2);
    const end = i + 2 + len;
    if (len < 2 || end > input.length) throw new Error('corrupt_jpeg');
    const isMetadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadata) out.push(input.subarray(i, end));
    i = end;
  }
  return Buffer.concat(out);
}

export function hasExif(input: Buffer): boolean {
  let i = 2;
  while (i + 4 <= input.length && input[i] === 0xff) {
    const marker = input[i + 1]!;
    if (marker === 0xda) return false;
    const len = input.readUInt16BE(i + 2);
    if (marker === 0xe1) return true;
    i += 2 + len;
  }
  return false;
}
