// Chooses which faces from the register stay next to a model of our own, and adds them after the faces of the model.
import { inside } from './boundary.js';

/** The middle of the bounding rectangle: that way it does not matter that an outline has more points in some places. */
const center = (ring) =>
  [0, 1].map((axis) => (Math.min(...ring.map((p) => p[axis])) + Math.max(...ring.map((p) => p[axis]))) / 2);

/** A face is dropped if the middle of its outer ring lies within an outline from `without`. The other faces are there from the year `from`. */
export function selectRegister(faces, { from, without }) {
  const outlines = without.map((ring) => [[[...ring, ring[0]]]]);
  const kept = faces.filter(([, outline]) => !outlines.some((o) => inside(o, ...center(outline))));
  return { faces: kept, years: kept.map(() => ({ from })) };
}

/** The model followed by the chosen faces from the register. They look like an ordinary building and color as certain in the certainty view: that is `evidence` null. The outlines in `without` are RD coordinates here. */
export function withRegister({ faces, evidence, years }, registerFaces, { from, without }, origin) {
  const core = selectRegister(registerFaces, {
    from,
    without: without.map((ring) => ring.map((p) => p.map((w, i) => w - origin[i]))),
  });
  const own = (list) => faces.map((_, i) => list?.[i]); // the lists `evidence` and `years` of a model may be shorter or missing
  return {
    faces: [...faces, ...core.faces],
    evidence: [...own(evidence), ...core.faces.map(() => null)],
    years: [...own(years), ...core.years],
  };
}
