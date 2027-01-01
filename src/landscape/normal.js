// The direction a face looks. Without three.js, so that the model and the viewer use the same formula.

/** Newell normal, not of length 1. x0 and y0 shift large coordinates to the origin. */
export function normal(ring, x0 = 0, y0 = 0) {
  const n = [0, 0, 0];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    n[0] += (p[1] - q[1]) * (p[2] + q[2]);
    n[1] += (p[2] - q[2]) * (p[0] + q[0] - 2 * x0);
    n[2] += (p[0] - q[0]) * (p[1] + q[1] - 2 * y0);
  });
  return n;
}
