/**
 * curve-line-1871.js: the things of 1871 that bend in plan, drawn as bends.
 *
 * The owner, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please
 * improve the fidelity of it" (the 1871 smooth sweep, third round). A rail, a park's carriage
 * drive or a pond's bank is recorded as points, and the renderer drew the straight lines between
 * them: rails with an elbow every few metres, a drive of oblong slabs whose square corners stuck
 * out at each turn. The records' points stay where they are; only the line between them changes:
 *   - roundBends: the corner at a point turned as one curve that touches both its lines, never
 *     leaving the space between them. For points close along a curve (rails, traced banks).
 *   - splineThrough: a curve through every point. For points far apart along a curve (a drive).
 * Both add points only where the line turns, so a straight run costs what it did.
 */

const RAD = Math.PI / 180;

/** How far (radians, signed) the line turns at b. */
export function turnAt(a, b, c) {
  const x = b[0] - a[0], y = b[1] - a[1], u = c[0] - b[0], v = c[1] - b[1];
  return Math.atan2(x * v - y * u, x * u + y * v);
}

/**
 * `pts` with each corner of `least` to `corner` degrees turned as a curve reaching at most
 * `reach` metres (and half a segment) along its lines, in steps of about `step` degrees.
 * A point on a rail is left within reach * tan(turn / 4) of its record. A point may carry more
 * than its place (a track its bed's height), turned with it.
 */
export function roundBends(pts, { reach = Infinity, step = 3, least = 0.5, corner = 180, closed = false } = {}) {
  const n = pts.length, out = [];
  if (n < 3) return pts.slice();
  for (let i = 0; i < n; i++) {
    const b = pts[i];
    if (!closed && (i === 0 || i === n - 1)) { out.push(b); continue; }
    const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], turn = Math.abs(turnAt(a, b, c)) / RAD;
    const p = Math.hypot(a[0] - b[0], a[1] - b[1]), q = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const t = Math.min(reach, p / 2, q / 2);
    if (turn < least || turn > corner || !(t > 0.02)) { out.push(b); continue; }
    const s = b.map((x, j) => x + (a[j] - x) * t / p), e = b.map((x, j) => x + (c[j] - x) * t / q);
    const k = Math.max(1, Math.round(turn / step)), w = Math.cos(turn * RAD / 2);  // the weight that makes the curve a circle's arc
    for (let j = 0; j <= k; j++) {
      const f = j / k, g = 1 - f, m = 2 * f * g * w, d = g * g + m + f * f;
      const x = b.map((y, h) => (s[h] * g * g + y * m + e[h] * f * f) / d), l = out[out.length - 1];
      if (!l || Math.hypot(l[0] - x[0], l[1] - x[1]) > (j ? 0.004 : 0.08)) out.push(x);   // one bend begins where the last ended
    }
  }
  return out;
}

/**
 * A curve through every one of `pts` (a centripetal Catmull-Rom, which does not loop or
 * overshoot), in steps of about `step` degrees of turning. A corner of more than `corner`
 * degrees between two sides longer than `side` stays a corner: the line comes to it and leaves
 * it straight.
 */
export function splineThrough(pts, { step = 5, corner = 60, side = 0, closed = false } = {}) {
  const n = pts.length;
  if (n < 3) return pts.slice();
  const at = (i) => pts[closed ? (i + n) % n : i];
  const far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) > side;
  const sharp = (i) => (!closed && (i <= 0 || i >= n - 1)) || (Math.abs(turnAt(at(i - 1), at(i), at(i + 1))) > corner * RAD
    && far(at(i - 1), at(i)) && far(at(i), at(i + 1)));
  const out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p1 = at(i), p2 = at(i + 1);
    const mirror = (p, q) => [2 * p[0] - q[0], 2 * p[1] - q[1]];
    const p0 = sharp(i) ? mirror(p1, p2) : at(i - 1), p3 = sharp(i + 1) ? mirror(p2, p1) : at(i + 2);
    const turn = (Math.abs(turnAt(p0, p1, p2)) + Math.abs(turnAt(p1, p2, p3))) / 2 / RAD;
    const k = Math.max(1, Math.ceil(turn / step));
    const root = (a, b) => Math.sqrt(Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1])));
    const d1 = root(p0, p1), d2 = root(p1, p2), d3 = root(p2, p3);
    const m = (j) => [
      d2 * ((p1[j] - p0[j]) / d1 - (p2[j] - p0[j]) / (d1 + d2) + (p2[j] - p1[j]) / d2),
      d2 * ((p2[j] - p1[j]) / d2 - (p3[j] - p1[j]) / (d2 + d3) + (p3[j] - p2[j]) / d3)];
    const [ma, mb] = [m(0), m(1)];
    for (let s = 0; s < k; s++) {
      const t = s / k, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2];
      out.push(s ? [0, 1].map((j) => h[0] * p1[j] + h[1] * [ma, mb][j][0] + h[2] * p2[j] + h[3] * [ma, mb][j][1]) : p1);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/**
 * Where a rail's straight pieces end between s0 and s1 of a path (`at(s)`: { e, n, te, tn, y }): as
 * far apart as `most` metres where the track runs straight and even, closer where it bends, so that
 * no piece leaves the track by more than `off` metres or turns more than `turn` degrees on the last.
 */
export function railStations(at, s0, s1, { off = 0.008, turn = 2, most = 20, pitch = 1 } = {}) {
  const n = Math.max(1, Math.ceil((s1 - s0) / pitch)), P = [];
  for (let i = 0; i <= n; i++) P.push(at(s0 + (s1 - s0) * i / n));
  const cos = Math.cos(turn * RAD), out = [P[0]], hop = Math.max(1, Math.floor(most * n / Math.max(s1 - s0, 1e-6)));
  const straight = (i, j) => {
    const a = P[i], b = P[j], x = b.e - a.e, y = b.n - a.n, l = Math.hypot(x, y) || 1;
    if (a.te * b.te + a.tn * b.tn < cos) return false;
    for (let k = i + 1; k < j; k++) {
      const q = P[k], f = (k - i) / (j - i);
      if (Math.abs((q.e - a.e) * y - (q.n - a.n) * x) / l > off || Math.abs(a.y + (b.y - a.y) * f - q.y) > off) return false;
    }
    return true;
  };
  for (let i = 0; i < n;) {
    let j = i + 1;
    while (j < n && j - i < hop && straight(i, j + 1)) j++;
    out.push(P[j]); i = j;
  }
  return out;
}

/** At each point of a line, the offset to its right for a band one metre to the right, mitred. */
export function mitres(pts, closed = false) {
  const n = pts.length;
  const right = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; };
  return pts.map((p, i) => {
    const r1 = i || closed ? right(pts[(i + n - 1) % n], p) : null, r2 = i < n - 1 || closed ? right(p, pts[(i + 1) % n]) : null;
    if (!r1 || !r2) return r1 ?? r2;
    const x = r1[0] + r2[0], y = r1[1] + r2[1], l2 = x * x + y * y;
    return l2 > 1 ? [2 * x / l2, 2 * y / l2] : r2;   // past a 120 degree turn no mitre: the bands butt
  });
}

/* ---- the parks' drives, walks and ponds (landmarks.js lays them) ---- */

/** The grounds whose ways and banks were traced round a curve, with the turn that is a real corner in each. */
const CURVED = {
  lincoln_park_ground_1871: 65, union_park_ground_1871: 60, jefferson_park_ground_1871: 65, groveland_park_ground_1871: 60,
  woodland_park_ground_1871: 60, university_grounds_walks_1871: 60,
};
const WAYS = new Set(['drive', 'park_path']);
const OUTLINES = new Set(['pond', 'island', 'walk']);
const STEP_LONG_M = 8;     // a pond traced in longer steps than this is a curve through its points
const LONG_SIDES_M = 180;  // two sides this long together, at a turn over 30 degrees, meet at the ground's own corner
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** A run of a way's oblong slabs, each running on into the next, as one line: [points, width, closed]. */
function wayLine(run, closed) {
  const w = run[0].w, end = (s, which) => s[which], pts = [];
  const meet = (s, t) => {   // where two slabs' centre lines cross; the middle of their overlap when they run on straight
    const d = [s.b[0] - s.a[0], s.b[1] - s.a[1]], f = [t.b[0] - t.a[0], t.b[1] - t.a[1]], den = d[0] * f[1] - d[1] * f[0];
    const m = mid(end(s, 'b'), end(t, 'a'));
    if (Math.abs(den) < 0.03 * s.l * t.l) return m;
    const k = ((t.a[0] - s.a[0]) * f[1] - (t.a[1] - s.a[1]) * f[0]) / den, x = [s.a[0] + d[0] * k, s.a[1] + d[1] * k];
    return Math.hypot(x[0] - m[0], x[1] - m[1]) < w ? x : m;
  };
  if (!closed) pts.push(run[0].a);
  for (let i = 1; i < run.length; i++) pts.push(meet(run[i - 1], run[i]));
  if (closed) pts.push(meet(run[run.length - 1], run[0])); else pts.push(run[run.length - 1].b);
  return [pts, w, closed];
}

/** One ground's polygons with its traced ways and banks drawn as curves. */
function curveGround(g) {
  const corner = CURVED[g.id];
  const slab = (p) => {
    if (!WAYS.has(p.kind) || p.pts.length !== 4) return null;
    const [l0, l1, r1, r0] = p.pts, a = mid(l0, r0), b = mid(l1, r1);
    return { p, a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]), w: Math.hypot(l0[0] - r0[0], l0[1] - r0[1]) };
  };
  const joins = (s, t) => {
    if (!s || !t || s.p.kind !== t.p.kind || Math.abs(s.w - t.w) > 0.3 || Math.hypot(s.b[0] - t.a[0], s.b[1] - t.a[1]) > s.w * 0.75 + 0.3) return false;
    const turn = Math.abs(turnAt(s.a, s.b, [s.b[0] + t.b[0] - t.a[0], s.b[1] + t.b[1] - t.a[1]])) / RAD;
    return turn <= corner && !(s.l + t.l > LONG_SIDES_M && turn > 30);
  };
  const polys = [];
  for (let i = 0; i < g.polys.length; i++) {
    const p = g.polys[i], first = slab(p);
    if (!first) {
      if (!OUTLINES.has(p.kind) || p.pts.length < 9) { polys.push(p); continue; }
      let L = 0; p.pts.forEach((a, k) => { const b = p.pts[(k + 1) % p.pts.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); });
      const jagged = g.id === 'jefferson_park_ground_1871';   // its bank was read off a scan stair by stair: no corner there is one
      polys.push({ ...p, pts: p.kind === 'pond' && L / p.pts.length > STEP_LONG_M ? roundBends(splineThrough(p.pts, { corner, closed: true, step: 12 }), { reach: 2, corner, closed: true, step: 9, least: 12 })
        : roundBends(p.pts, { reach: 2, corner: jagged ? 180 : corner, closed: true, step: jagged ? 45 : 10, least: 2 }) });
      continue;
    }
    const run = [first];
    for (let t; i + 1 < g.polys.length && joins(run[run.length - 1], t = slab(g.polys[i + 1])); i++) run.push(t);
    if (run.length === 1) { polys.push(p); continue; }
    const closed = run.length > 3 && joins(run[run.length - 1], run[0]);
    const [line, w] = wayLine(run, closed), curve = splineThrough(line, { corner: 50, side: 30, closed }),
      pts = roundBends(curve, { reach: 12, least: 50, step: 6, closed }), off = mitres(pts, closed);
    const side = (k, s) => [pts[k][0] + off[k][0] * s * w / 2, pts[k][1] + off[k][1] * s * w / 2];
    for (let k = 0; k < pts.length - (closed ? 0 : 1); k++) {
      const m = (k + 1) % pts.length;
      polys.push({ ...p, pts: [side(k, -1), side(m, -1), side(m, 1), side(k, 1)] });
    }
  }
  return { ...g, polys };
}

const curved = new WeakMap();
/** A landmarks doc with its 1871 parks' ways and banks drawn as curves; any other year's as it is. */
export function curveGrounds(doc) {
  if (doc?.scene !== '1871' || !doc.grounds) return doc;
  let out = curved.get(doc);
  if (!out) {
    curved.set(doc, out = { ...doc, grounds: doc.grounds.map((g) => (CURVED[g.id] && g.polys ? curveGround(g) : g)) });
    curved.set(out, out);
  }
  return out;
}
