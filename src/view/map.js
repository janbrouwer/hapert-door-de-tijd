// Draws the map live on a cell: vectors to a canvas, filtered on the chosen year.
const { sin, abs, floor } = Math;
const pseudoRandom = (a, b) => {
  const v = sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - floor(v);
};

// Muted colors, as on a printed topographic map
const COLORS = {
  field: ['#ddd6bd', '#d6ceb2', '#d9d4c1', '#cfc6a9', '#e0dac5'],
  grassland: ['#c5ceb0', '#ccd4ba', '#bdc8a8'],
  pasture: ['#bdc9a9', '#b7c4a2'],
  heath: ['#c2b0bb', '#baa8b3'],
  woodland: ['#9aa88b', '#93a184'],
  greenery: ['#c3ceb0', '#bcc8a8'],
  yard: ['#e2dccf', '#dcd5c7'],
  sand: ['#e6dcc3'],
  water: ['#a9c0cc'],
  'sand-path': ['#efe8d6'],
  verge: ['#ced6bd'],
  road: ['#f3f2ef'],
  'cycle-path': ['#dccac0'],
  sidewalk: ['#e6e4e0'],
  paved: ['#dedcd8'],
  other: ['#d3d3c4'],
};
const SQUARE = 8; // meters per square in the reconstructions

function drawReconstruction(c, kind, x0, y0, size, X, Y, k) {
  for (let y = floor(y0 / SQUARE) * SQUARE; y < y0 + size; y += SQUARE)
    for (let x = floor(x0 / SQUARE) * SQUARE; x < x0 + size; x += SQUARE) {
      const t = pseudoRandom(x, y);
      const rough = sin(x * 0.011) + sin(y * 0.013 + x * 0.006);
      if (kind === 'river') {
        const channel = abs(y - 700 - 160 * sin(x * 0.0042)) < 110 || abs(y - 1230 - 90 * sin(x * 0.006 + 1)) < 55;
        c.fillStyle = channel ? (t > 0.5 ? '#a9c0cc' : '#a4bcc9') : t > 0.5 ? '#d9cfb8' : '#d3c8af';
      } else if (kind === 'sand') c.fillStyle = t > 0.5 ? '#e4dac2' : '#dfd4ba';
      else if (kind === 'open') c.fillStyle = rough > 0.7 ? '#c2b0bb' : t > 0.5 ? '#b4be9c' : '#aeb995';
      else
        c.fillStyle =
          rough > 0.9 ? '#c2b0bb' : rough < -0.9 ? (t > 0.5 ? '#ddd6bd' : '#d6ceb2') : t > 0.5 ? '#b4be9c' : '#aeb995';
      c.fillRect(X(x) - 0.5, Y(y + SQUARE) - 0.5, SQUARE * k + 1, SQUARE * k + 1);
    }
}

/**
 * boundary: outside it the map stays transparent. year: chosen year.
 * reconstruction: null from the cadastre on, 'ground' if the viewer colors the ground from GeoTOP (then only the boundary matters),
 * otherwise the made-up pattern 'river' | 'sand' | 'open' | 'fields'.
 */
export function drawMap(canvas, { x0, y0, size, landUse, boundary, year, reconstruction }) {
  const c = canvas.getContext('2d');
  const k = canvas.width / size;
  const X = (x) => (x - x0) * k;
  const Y = (y) => canvas.height - (y - y0) * k;
  c.fillStyle = COLORS.other[0];
  c.fillRect(0, 0, canvas.width, canvas.height);
  if (reconstruction && reconstruction !== 'ground') drawReconstruction(c, reconstruction, x0, y0, size, X, Y, k);
  for (const area of reconstruction === 'ground' ? [] : landUse) {
    if (
      year < area.from ||
      year >= area.to ||
      (reconstruction && !(area.kind === 'water' && reconstruction !== 'river') && area.kind !== 'sand-path')
    )
      continue;
    const palette = COLORS[area.kind] ?? COLORS.other;
    c.beginPath();
    for (const ring of area.rings) {
      ring.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))));
      c.closePath();
    }
    c.fillStyle = palette[(area.tint ?? 0) % palette.length];
    c.fill('evenodd');
    if (size <= 200 && ['field', 'grassland', 'pasture', 'yard'].includes(area.kind)) {
      c.strokeStyle = 'rgba(70,70,50,.28)';
      c.lineWidth = 0.5 * k;
      c.stroke();
    }
  }
  if (!boundary) return;
  c.globalCompositeOperation = 'destination-in';
  c.beginPath();
  for (const face of boundary)
    for (const ring of face) {
      ring.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))));
      c.closePath();
    }
  c.fill('evenodd');
  c.globalCompositeOperation = 'source-over';
}
