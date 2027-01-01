// Serving dishes and their shadows stand on the linen, just above the wood.
export const LINEN_HEIGHT_M = 0.012;

// The hotel linen is reconstructed. Keep the dishes on a level top, let the sides
// fall just clear of the apron and gather the surplus length into four lower points.
// The caller prints the top. Draw 28 strips and four corner triangles in the room's existing trim batch.
export function drawTablecloth(D, P, w, d, k, t, white) {
  const paint = 'lime_plaster', x = w / 2 + 0.025, z = d / 2 + 0.025;
  const top = [[-x, t, z], [x, t, z], [x, t, -z], [-x, t, -z]].map(P);
  const shade = a => white.map(c => Math.round(a * c));

  const skirt = [];
  for (let side = 0; side < 4; side++) {
    const a = top[side], b = top[(side + 1) % 4];
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const dx = (b[0] - a[0]) / length, dz = (b[2] - a[2]) / length;
    // Uneven pleats beneath a taut edge. Deep folds near each corner fade
    // into a small ripple between the chairs. Vary them by table, not frame.
    const stops = side % 2 ? [0, 0.06, 0.16, 0.5, 0.84, 0.94, 1]
      : [0, 0.04, 0.1, 0.27, 0.5, 0.73, 0.9, 0.96, 1];
    for (const [i, u] of stops.entries()) {
      const j = Math.min(i, stops.length - 1 - i);
      const v = Math.sin(4.3 * i + 1.7 * side + 2.1 * k);
      const peak = j === 0, hollow = j === 1;
      const out = peak ? 0.045 : hollow ? -0.01 : (j % 2 ? -0.006 : 0.01) + 0.005 * v;
      const drop = (peak ? 0.336 : hollow ? 0.286 : 0.26) + 0.007 * v;
      const p = peak ? (u ? b : a) : [a[0] + dx * u * length, a[1], a[2] + dz * u * length];
      const q = [p[0] - dz * out, p[1] - t - drop, p[2] + dx * out];
      skirt.push({ p, q, high: shade(hollow ? 0.9 : 1), low: shade(hollow ? 0.59 : peak ? 0.86 : 0.78 + out * 6) });
    }
  }

  // Shared normals soften the roll over the edge and follow each fold at
  // the hem, including the join between the last and first strips.
  const at = i => skirt[(i + skirt.length) % skirt.length];
  for (const [i, row] of skirt.entries()) {
    const a = at(i - 1).q, b = at(i + 1).q;
    const dx = a[2] - b[2], dz = b[0] - a[0], width = Math.hypot(dx, dz);
    const n = rise => {
      const length = width * Math.hypot(1, rise);
      return [dx / length, width * rise / length, dz / length];
    };
    row.upper = n(0.35);
    row.lower = n(0.03);
  }
  for (const [i, a] of skirt.entries()) {
    const b = at(i + 1);
    if (a.p === b.p) {
      D.face(paint, [a.high, a.low, b.low], [a.p, a.q, b.q], null, [a.upper, a.lower, b.lower]);
    } else {
      D.face(paint, [a.high, a.low, b.low, b.high], [a.p, a.q, b.q, b.p], null, [a.upper, a.lower, b.lower, b.upper]);
    }
  }
  return top;
}
