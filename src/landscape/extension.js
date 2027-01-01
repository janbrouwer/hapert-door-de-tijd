// Cuts a building in two along a straight line, so that a later annex only appears in its own year.

/** The part of a ring where distance(p) is not negative (Sutherland-Hodgman). */
function clip(ring, distance) {
  return ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const [a, b] = [distance(p), distance(q)];
    const result = a >= 0 ? [p] : [];
    if (a * b < 0) result.push(p.map((v, k) => v + ((q[k] - v) * a) / (a - b)));
    return result;
  });
}

/**
 * faces: [kind, ring, ...holes]. line: two points [x, y]; what lies to the right, seen from the first to the second,
 * only exists from `from`. Returns { faces, years }, with years per face.
 */
export function splitExtension(faces, [[ax, ay], [bx, by]], from) {
  const left = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  const onLine = (p) => Math.abs(left(p)) < 0.1 * Math.hypot(bx - ax, by - ay); // within 10 cm: a corner from the BAG never lies exactly on the line
  const sides = [
    [left, undefined],
    [(p) => -left(p), { from }],
  ];
  const pieces = faces.flatMap((face) => {
    const [kind, ...rings] = face;
    const points = rings.flat();
    const whole = sides.find(([distance]) => points.every((p) => distance(p) >= 0));
    if (whole) return [[face, whole[1]]];
    return sides.flatMap(([distance, years]) => {
      const [outline, ...holes] = rings.map((ring) => clip(ring, distance));
      if (outline.length < 3) return [];
      const part = [[[kind, outline, ...holes.filter((hole) => hole.length > 2)], years]];
      // Under a cut roof you would look inside the old part: a wall down to the ground goes there
      // shortcut: a hole in the roof or a U-shaped roof on the cut gets a wall across the opening, solve when a building is built that way
      if (kind === 'roof' && !years)
        outline.forEach((p, i) => {
          const q = outline[(i + 1) % outline.length];
          if (onLine(p) && onLine(q)) part.push([['wall', [q, p, [p[0], p[1], 0], [q[0], q[1], 0]]], years]);
        });
      return part;
    });
  });
  return { faces: pieces.map(([v]) => v), years: pieces.map(([, j]) => j) };
}
