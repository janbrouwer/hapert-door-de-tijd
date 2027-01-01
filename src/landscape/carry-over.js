// A new cell starts with the images already on screen: which piece of which image goes where.
// A rect is [x0, y0, x1, y1] in meters. All images have the south on top: the first row lies on y0.

const contains = ([a, b, c, d], [e, f, g, h]) => a <= e && b <= f && c >= g && d >= h;

/**
 * The pieces to draw the image of the rect target, with res meters per pixel.
 * pieces: [{ box, res, rect, image }]: the image lies over rect, and shows within box something of res meters per pixel.
 * Result: coarse first, so that the sharpest ends on top; at equal sharpness the later one wins. sourceRect is the crop
 * of the image, targetRect the place on the canvas, both [x, y, width, height] in pixels.
 */
export function selectPieces(target, pieces, res) {
  const selected = pieces
    .flatMap((d) => {
      // Whole pixels, so that neighbouring pieces join exactly
      const [a, b, c, e] = [Math.max, Math.max, Math.min, Math.min].map((pick, i) =>
        Math.round((pick(d.box[i], target[i]) - target[i % 2]) / res),
      );
      if (c <= a || e <= b) return [];
      const box = [a, b, c, e].map((p, i) => target[i % 2] + p * res);
      const [x0, y0, x1, y1] = d.rect;
      const sx = d.image.width / (x1 - x0);
      const sy = d.image.height / (y1 - y0);
      return [
        {
          ...d,
          res: Math.max(res, d.res),
          box,
          sourceRect: [(box[0] - x0) * sx, (box[1] - y0) * sy, (box[2] - box[0]) * sx, (box[3] - box[1]) * sy],
          targetRect: [a, b, c - a, e - b],
        },
      ];
    })
    .sort((p, q) => q.res - p.res);
  return selected.filter((p, i) => !selected.slice(i + 1).some((q) => contains(q.box, p.box)));
}

/** Do the boxes of pieces together cover the whole rect? A crack of up to tolerance meters does not count. */
export function covered([x0, y0, x1, y1], pieces, tolerance = 0) {
  if (x1 - x0 <= tolerance || y1 - y0 <= tolerance) return true;
  const piece = pieces.find(
    ({ box: [a, b, c, d] }) => a < x1 - tolerance && c > x0 + tolerance && b < y1 - tolerance && d > y0 + tolerance,
  );
  if (!piece) return false;
  const [a, b, c, d] = piece.box;
  const [left, right] = [Math.max(a, x0), Math.min(c, x1)];
  return [
    [x0, y0, Math.min(a, x1), y1],
    [Math.max(c, x0), y0, x1, y1],
    [left, y0, right, Math.min(b, y1)],
    [left, Math.max(d, y0), right, y1],
  ].every((rest) => covered(rest, pieces, tolerance));
}
