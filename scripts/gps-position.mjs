// Finds the position that a camera or phone wrote into a photo: that can be the home of whoever took it.
const GPS_BLOCK = 0x8825;

/** The EXIF data of a JPEG, the form in which cameras and phones write it, and XMP in any format. */
export function holdsGpsPosition(image) {
  if (image.includes('GPSLatitude')) return true;
  const at = image.indexOf('Exif\0\0');
  return at >= 0 && tagsOf(image.subarray(at + 6)).includes(GPS_BLOCK);
}

/** The tags in the first directory of a TIFF block. A block that is cut off gives what is there. */
function tagsOf(tiff) {
  const isLittle = tiff.toString('latin1', 0, 2) === 'II';
  const read = (at, size) =>
    at + size > tiff.length ? 0 : isLittle ? tiff.readUIntLE(at, size) : tiff.readUIntBE(at, size);
  const start = read(4, 4);
  return Array.from({ length: read(start, 2) }, (_, i) => read(start + 2 + 12 * i, 2));
}
