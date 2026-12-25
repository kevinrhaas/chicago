// SPDX-License-Identifier: GPL-3.0-or-later
// T-4615. The ground of the Terminal Station's yard. Each of the 35 tracks lay on its own
// ribbon of ballast and the park's mown lawn showed between them (walkthrough audit of
// 2026-12-24, finding 93-25). A working yard's ground is filled: these ribbons lay one sheet
// of cinders from track to track across the fan and a little beyond its outer tracks.
//
// No photograph of the yard's ground has been read, so the surface is reconstructed
// (L-1893-terminal-yard-cinders-4615), as the lakefront yard's is (L-ic-tracks-2478). The
// tracks themselves are the traced fan (data/traces/fairgrounds/1893/rail-yard.json) and do
// not move.

/** The yard's cinders, the tone the project's other cinder ground uses. */
export const YARD_CINDER = '#5a544c';
/** Metres between the sheet's cross sections, and how far it runs past the outer tracks. */
export const YARD_STEP_M = 6;
export const YARD_MARGIN_M = 3.2;

/** Points every `step` metres along a polyline of [e, n], its last point included. */
export function alongLine(points, step = YARD_STEP_M) {
  const out = [points[0].slice(0, 2)];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const [e0, n0] = points[i - 1], [e1, n1] = points[i], d = Math.hypot(e1 - e0, n1 - n0);
    if (!d) continue;
    let s = step - carry;
    for (; s <= d; s += step) out.push([e0 + (e1 - e0) * s / d, n0 + (n1 - n0) * s / d]);
    carry = d - (s - step);
  }
  const last = points.at(-1), tail = out.at(-1);
  if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) > .5) out.push(last.slice(0, 2));
  return out;
}

/** The point of polyline `B` nearest `p`, its distance, and whether it is B's far end. */
export function nearestOn(B, p) {
  let best = null, d2 = Infinity, end = false;
  for (let i = 1; i < B.length; i++) {
    const [e0, n0] = B[i - 1], [e1, n1] = B[i], de = e1 - e0, dn = n1 - n0, len = de * de + dn * dn;
    const t = len ? Math.max(0, Math.min(1, ((p[0] - e0) * de + (p[1] - n0) * dn) / len)) : 0;
    const q = [e0 + de * t, n0 + dn * t], d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
    if (d < d2) { d2 = d; best = q; end = i === B.length - 1 && t === 1; }
  }
  return { point: best, distance: Math.sqrt(d2), end };
}

/**
 * The sheet as quads of four [e, n] corners. `lines` are the fair's rail lines; the terminal
 * fan is `terminal_01` to `terminal_35`, buffer end first. Each sample of a track is joined
 * to the nearest point of the next track, so a ribbon stays square to the rails round the
 * curve and closes to nothing where a short track runs into its lead. The fan closes in
 * threes, a short track either side of each lead; past the short tracks the ribbon runs from
 * lead to lead.
 */
export function terminalYardQuads(lines, { step = YARD_STEP_M, margin = YARD_MARGIN_M, reach = 16 } = {}) {
  const tracks = lines.filter((l) => /^terminal_\d+$/.test(l.id))
    .sort((a, b) => a.id.localeCompare(b.id)).map((l) => alongLine(l.points, step));
  const quads = [];
  if (tracks.length < 2) return quads;
  const ribbon = (A, across) => {
    let before = across(A[0], 0);
    for (let j = 1; j < A.length; j++) {
      const here = across(A[j], j);
      const w0 = before && Math.hypot(before[0] - A[j - 1][0], before[1] - A[j - 1][1]);
      const w1 = here && Math.hypot(here[0] - A[j][0], here[1] - A[j][1]);
      if (before && here && Math.max(w0, w1) > .05) quads.push([A[j - 1], A[j], here, before]);
      before = here;
    }
  };
  const beside = (B) => (p) => { const near = nearestOn(B, p); return near.distance <= reach && !(near.end && near.distance > 1) ? near.point : null; };
  for (let i = 1; i < tracks.length; i++) ribbon(tracks[i - 1], beside(tracks[i]));
  const longest = Math.max(...tracks.map((t) => t.length));
  const leads = tracks.map((t, i) => (t.length > longest * .9 ? i : -1)).filter((i) => i >= 0);
  for (let k = 1; k < leads.length; k++) {
    const A = tracks[leads[k - 1]], B = tracks[leads[k]], short = tracks[leads[k - 1] + 1];
    if (short === B) continue;
    const from = A.findIndex((p) => nearestOn(short, p).end);
    if (from >= 0) ribbon(A.slice(Math.max(0, from - 1)), beside(B));
  }
  // beyond the outermost track on each side: square to the rail, away from its neighbour
  const outside = (A, B) => {
    let sign = 0;
    ribbon(A, (p, j) => {
      const a = A[Math.max(0, j - 1)], b = A[Math.min(A.length - 1, j + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const x = -(b[1] - a[1]) / d, y = (b[0] - a[0]) / d;
      if (!sign) { const q = nearestOn(B, p).point; sign = (q[0] - p[0]) * x + (q[1] - p[1]) * y > 0 ? -1 : 1; }
      return [p[0] + sign * x * margin, p[1] + sign * y * margin];
    });
  };
  for (const [end, dir, l, inner] of [[0, 1, leads[0], leads[1]], [tracks.length - 1, -1, leads.at(-1), leads.at(-2)]]) {
    outside(tracks[end], tracks[end + dir]);
    if (l !== end && inner !== undefined) outside(tracks[l].slice(tracks[end].length - 2), tracks[inner]);
  }
  return quads;
}
