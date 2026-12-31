// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * round-profile-1893.js — domes and drums of the lagoon halls drawn round (T-4576).
 *
 * The owner, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please
 * improve the fidelity of it". The halls' domes are turned from a handful of measured profile
 * points joined by straight courses, on rings of the traced polygon's own corners, so a dome
 * showed a kinked outline against the sky and a 60 m drum showed twenty flat walls. Two pure
 * helpers, no three.js: the builders keep their measured points and corners and draw through
 * them more finely.
 */

/**
 * A curve through every one of `points` ([a, b, ...rest]; a and b are the two profile
 * coordinates in metres, in whichever order the builder keeps them), `m` courses to a span.
 * A natural cubic spline over the chord length, so the turn a straight profile made at each
 * measured point is spread along the whole outline. Each new point carries the `rest` (a
 * colour) of the measured point that ends its span, which is what a builder that paints a
 * course by its upper point expects. m <= 1 returns the points as given.
 */
export function smoothProfile(points, m) {
  const n = points.length;
  if (!(m > 1) || n < 3) return points.map((p) => [...p]);
  const t = [0];
  for (let i = 1; i < n; i++) t.push(t[i - 1] + (Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]) || 1e-6));
  // Second derivatives at the measured points, zero at both ends (the Thomas algorithm).
  const bent = [0, 1].map((c) => {
    const low = Array(n).fill(0), mid = Array(n).fill(1), high = Array(n).fill(0), rhs = Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const h0 = t[i] - t[i - 1], h1 = t[i + 1] - t[i];
      low[i] = h0; mid[i] = 2 * (h0 + h1); high[i] = h1;
      rhs[i] = 6 * ((points[i + 1][c] - points[i][c]) / h1 - (points[i][c] - points[i - 1][c]) / h0);
    }
    for (let i = 1; i < n; i++) { const w = low[i] / mid[i - 1]; mid[i] -= w * high[i - 1]; rhs[i] -= w * rhs[i - 1]; }
    const out = Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) out[i] = (rhs[i] - high[i] * (out[i + 1] ?? 0)) / mid[i];
    return out;
  });
  const out = [[...points[0]]];
  for (let i = 1; i < n; i++) {
    const h = t[i] - t[i - 1], rest = points[i].slice(2);
    for (let k = 1; k < m; k++) {
      const u = h * k / m, v = h - u;
      out.push([...[0, 1].map((c) => (bent[c][i - 1] * v ** 3 + bent[c][i] * u ** 3) / (6 * h)
        + (points[i - 1][c] / h - bent[c][i - 1] * h / 6) * v + (points[i][c] / h - bent[c][i] * h / 6) * u), ...rest]);
    }
    out.push([...points[i]]);
  }
  return out;
}

/**
 * The traced ring `pts` (a near-regular polygon standing for a round plan) as a ring of
 * `m` times as many points on a circle about its centre. `fit` 'in' keeps the circle inside
 * the polygon (it touches the middle of each side), so the footprint that bounds the walker
 * still encloses the wall; 'out' passes through the corners. The first point of every side
 * keeps the corner's bearing, so ribs and bays set out by corner stay where they were.
 */
export function roundRing(pts, m, fit = 'in') {
  const n = pts.length, c = [0, 1].map((k) => pts.reduce((s, p) => s + p[k] / n, 0));
  // 'in': the nearest side's distance from the centre; 'out': the corners' mean radius.
  const reach = (p, i) => {
    const q = pts[(i + 1) % n];
    return Math.abs((q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0])) / Math.hypot(q[0] - p[0], q[1] - p[1]);
  };
  const radius = fit === 'in' ? Math.min(...pts.map(reach)) : pts.reduce((s, p) => s + Math.hypot(p[0] - c[0], p[1] - c[1]) / n, 0);
  const bearing = pts.map((p) => Math.atan2(p[1] - c[1], p[0] - c[0]));
  const out = [];
  for (let i = 0; i < n; i++) {
    let turn = bearing[(i + 1) % n] - bearing[i];
    turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    for (let k = 0; k < m; k++) {
      const a = bearing[i] + turn * k / m;
      out.push([c[0] + radius * Math.cos(a), c[1] + radius * Math.sin(a)]);
    }
  }
  return out;
}

/**
 * A turned form for the halls' sculpture: rings of `sides` points through `rows`
 * ([x, y, z, rx, rz, fold]; y up, rx and rz the half-widths of an oval ring, a zero rx closes
 * the form to a point), handed to the builder's own `face(color, p, q, r[, s])`. `fold` (0..0.1)
 * gathers the ring into six hanging folds, for drapery. Rows run bottom to top. Faces are
 * wound outward for the halls' frames ([along, up, in] laid over east and north, which the
 * scene draws with north as -z); `flip` turns the winding for a builder whose frame is not. Figures are never stacks of posts
 * (the owner's standing rule), so a body, neck and head are one run of rows.
 */
export function turnedForm(face, rows, sides, color, flip = false) {
  const at = ([cx, y, cz, rx, rz, fold = 0], i) => {
    const a = 2 * Math.PI * i / sides, m = 1 + fold * Math.cos(6 * a + y * 1.7);
    return [cx + rx * m * Math.cos(a), y, cz + rz * m * Math.sin(a)];
  };
  const put = (...p) => face(color, ...(flip ? p.reverse() : p));
  for (let j = 1; j < rows.length; j++) for (let i = 0; i < sides; i++) {
    const lo = rows[j - 1], hi = rows[j];
    if (!hi[3]) { if (lo[3]) put(at(lo, i), at(lo, i + 1), at(hi, i)); }
    else if (!lo[3]) put(at(lo, i), at(hi, i + 1), at(hi, i));
    else put(at(lo, i), at(lo, i + 1), at(hi, i + 1), at(hi, i));
  }
}

/** Rows of an egg for turnedForm: centre [x, y, z], half-widths [rx, ry, rz]. */
export function ballRows([cx, cy, cz], [rx, ry, rz], stacks) {
  return Array.from({ length: stacks + 1 }, (_, j) => {
    const a = Math.PI * (j / stacks - .5), r = j % stacks ? Math.cos(a) : 0;
    return [cx, cy + ry * Math.sin(a), cz, rx * r, rz * r];
  });
}

/**
 * A limb through `joints` ([x, y, z] each: shoulder, elbow, wrist) of the given `radii`:
 * every ring sits square to the limb where it bends, so an arm has an elbow and no gap.
 */
export function limbForm(face, joints, radii, sides, color, flip = false) {
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const rings = joints.map((p, j) => {
    const t = unit(sub(joints[Math.min(j + 1, joints.length - 1)], joints[Math.max(j - 1, 0)]));
    const side = unit(cross(t, Math.abs(t[2]) > .9 ? [1, 0, 0] : [0, 0, 1])), up = cross(side, t);
    return Array.from({ length: sides }, (_, i) => {
      const a = 2 * Math.PI * i / sides, c = Math.cos(a) * radii[j], e = Math.sin(a) * radii[j];
      return [p[0] + side[0] * c + up[0] * e, p[1] + side[1] * c + up[1] * e, p[2] + side[2] * c + up[2] * e];
    });
  });
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < sides; i++) {
    const q = [rings[j - 1][i], rings[j - 1][(i + 1) % sides], rings[j][(i + 1) % sides], rings[j][i]];
    face(color, ...(flip ? q.reverse() : q));
  }
}

/**
 * Rows of a draped standing figure for turnedForm: feet at [x, y, z], `k` its scale (the
 * figure stands 3.03 k tall to the crown of the head; the rows end at the neck), `sway` how
 * far the shoulders lean across (metres at scale 1; the weight rests on one hip). `simple`
 * (Light) keeps eight plain rows. The skirt hangs in folds that die out at the girdle.
 */
export function drapedRows([x, y, z], k, sway = 0, simple = false) {
  const row = (h, rx, rz, fold = 0) => [x + sway * k * Math.min(1, h / 2.4), y + h * k, z, rx * k, rz * k, simple ? 0 : fold];
  return simple ? [row(0, .46, .4), row(.55, .36, .31), row(1.42, .32, .25), row(1.7, .23, .18),
    row(2.2, .29, .23), row(2.38, .35, .19), row(2.54, .1, .1), row(2.66, .085, .09)] :
    [row(0, .46, .4, .1), row(.1, .43, .37, .1), row(.55, .36, .31, .085), row(1.05, .32, .27, .06),
      row(1.42, .32, .25, .035), row(1.62, .25, .195, .015), row(1.7, .23, .18), row(1.78, .235, .185),
      row(1.95, .26, .205), row(2.2, .29, .23), row(2.38, .35, .19), row(2.47, .27, .15),
      row(2.54, .1, .1), row(2.66, .085, .09)];
}

/**
 * A raised wing's flight feathers: `count` feathers hung from the arm (`bone`, a line of
 * [x, y, z] points, shoulder to tip) to the trailing edge (`trail`, root to tip), each lapping
 * the next and standing a little proud of it toward the front (the smaller third coordinate),
 * so the wing is carved in steps and not a board. `tints` alternate on the faces; the backs
 * (`back`) sit behind, never in the same plane. `mirror` is the left wing; `flip` as above.
 */
export function featherWing(face, bone, trail, count, tints, back, mirror = false, flip = false) {
  const along = (line, t) => {
    const k = Math.min(line.length - 1 - 1e-6, Math.max(0, t) * (line.length - 1)), j = Math.floor(k);
    return line[j].map((c, i) => c + (line[j + 1][i] - c) * (k - j));
  };
  const order = mirror !== flip ? [0, 2, 1, 0, 3, 2, 0, 4, 3] : [0, 1, 2, 0, 2, 3, 0, 3, 4];
  for (let i = 0; i < count; i++) {
    const t0 = i / count, t1 = Math.min(1, (i + 1.25) / count), lap = .05 + .03 * (i % 2);
    const a = along(bone, t0), b = along(bone, t1), e = along(trail, Math.min(1, t0 + .02)), g = along(trail, t1);
    // The feather's tip hangs past the edge, away from the arm.
    const reach = [0, 1, 2].map((c) => (e[c] + g[c] - a[c] - b[c]) / 2), len = Math.hypot(...reach) || 1;
    const tip = [0, 1, 2].map((c) => (e[c] + g[c]) / 2 + reach[c] / len * .15 * Math.min(1, len));
    const rear = [a, e, tip, g, b], front = rear.map(([x, y, z]) => [x, y, z - lap]);
    for (let q = 0; q < 9; q += 3) {
      // Arm and edge meet at the wing's tip: the last feather has no third facet there.
      const [p, r, t] = [0, 1, 2].map((c) => rear[order[q + c]]);
      const u = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], v = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
      if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-5) continue;
      face(tints[i % tints.length], front[order[q]], front[order[q + 1]], front[order[q + 2]]);
      face(back, t, r, p);
    }
  }
}
