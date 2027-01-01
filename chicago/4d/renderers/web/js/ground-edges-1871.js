/**
 * ground-edges-1871.js: the worn edges of the 1871 lanes, paths and yards.
 *
 * The owner, 2026-12-25, over the depot's cinder lane beside the Adams House (Lake Street and
 * Michigan Avenue): "where the path meets the walkway is a crisp line and the area around the
 * walkway is very crisp, i would expect that to be blurry not quite so sharp". Every lane, path
 * and yard of data/landmarks/1871.json was a flat polygon cut out of the ground round it
 * (landmarks.js layCut, T-4155: one ground at every spot), so each ended on a ruled line.
 *
 * This lays a narrow strip astride each of those edges, in the path's own colour and surface,
 * whose vertex alpha falls from 1 just inside the edge to 0 a metre or so outside it. The shader
 * (landmarks.js groundMaterial, `edges`) breaks that fall up against noise and blends what is
 * left over the ground beneath: tongues of cinders and single stones thinning out, never a line.
 * Where a plank walk crosses such a ground, earth is banked low against the boards at its foot
 * and a little of it is trodden onto the planks' edge.
 *
 * The strips are decals: drawn after the ground they lie on, blended, writing no depth, so no
 * ground is doubled in the depth buffer and nothing can flicker against it. What is ours: how
 * wide each kind frays, and the earth at the walks (L-1871-ground-edges).
 */

/** Metres a kind of ground frays outside its edge. A kind not named here keeps its edge: laid
 *  flags, concrete, planked docks and pens, water. */
export const EDGE_OUT_M = Object.freeze({
  cinder_lane: 1.4, road: 1.4, drive: 0.7, park_path: 0.55, path: 0.6, walk: 0.5, gravel_walk: 0.5,
  weeds: 0.8, infield: 0.6, cinders: 1.6, packing_yard: 1.2, yard_alley: 1.0,
});
const EDGE_IN_M = 0.35;             // and how far inside it the strip starts, whole
const SEG_M = { full: 8, balanced: 10, light: 16 };
const CELL_M = 64;
/** The earth at a plank walk's foot: how far out it lies, and how high against the boards. */
export const FOOT = Object.freeze({ out: 1.15, mid: 0.4, rise: 0.1, midRise: 0.03 });
/** The earth trodden onto a plank walk from the ground beside it: metres in from its edge. */
export const TREAD_M = 0.5;

const boxOf = (pts) => {
  let e0 = Infinity, n0 = Infinity, e1 = -Infinity, n1 = -Infinity;
  for (const [e, n] of pts) { if (e < e0) e0 = e; if (e > e1) e1 = e; if (n < n0) n0 = n; if (n > n1) n1 = n; }
  return [e0, n0, e1, n1];
};
const inside = (pts, e, n) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > n) !== (yj > n) && e < (xj - xi) * (n - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** Things with a box, binned: `at(e, n)` gives those whose bin holds the point. */
function binned(items) {
  const cells = new Map();
  for (const it of items) {
    const [e0, n0, e1, n1] = it.box;
    for (let i = Math.floor(e0 / CELL_M); i <= Math.floor(e1 / CELL_M); i++) for (let j = Math.floor(n0 / CELL_M); j <= Math.floor(n1 / CELL_M); j++) {
      const key = i * 1048576 + j; let list = cells.get(key);
      if (!list) cells.set(key, list = []);
      list.push(it);
    }
  }
  return (e, n) => cells.get(Math.floor(e / CELL_M) * 1048576 + Math.floor(n / CELL_M)) ?? [];
}
const ringOf = (poly) => {
  const pts = (poly.pts ?? []).slice();
  if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  if (pts.length < 3) return null;
  let s = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; s += p[0] * q[1] - q[0] * p[1]; }
  return s < 0 ? pts.reverse() : pts;   // anticlockwise in (e, n): the outside is on the right of each edge
};

const put = (S, [e, n, h, a], c, lay) => { S.pos.push(e, h, -n); S.col.push(c[0], c[1], c[2], Math.round(a * 255)); S.lay.push(lay); };
// a quad from two cross-sections, each vertex [e, n, height, alpha], wound to face up
const quad = (S, A, B, C, D, c, lay) => {
  for (const [p, q, r] of [[A, B, C], [A, C, D]]) {
    const up = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (Math.abs(up) < 1e-7) continue;
    for (const v of up > 0 ? [p, q, r] : [p, r, q]) put(S, v, c, lay);
  }
};
const soup = () => ({ pos: [], col: [], lay: [] });
// T-4892: loose sand trails up the unpaved end of Erie Street. Leave less in the
// travelled middle than at the two kerbs. The same world-space noise as the worn
// paths breaks up this taper (landmarks.js groundMaterial). L-1871-erie-sand-4892.
function driftOnErie(S, w, over, wet, colour, layer) {
  const [end, back] = w.a[0] > w.b[0] ? [w.a, w.b] : [w.b, w.a];
  const L = Math.hypot(back[0] - end[0], back[1] - end[1]);
  const ue = (back[0] - end[0]) / L, un = (back[1] - end[1]) / L;
  const sections = [-1, -0.6, 0, 0.6, 1].map((side) => {
    const offset = side * w.width_m / 2;
    const at = (d, alpha) => [end[0] + ue * d - un * offset, end[1] + un * d + ue * offset, w.y + 0.003, alpha];
    // Carry full cover across the join, with a short fade back into the beach.
    return [at(-0.6, 0), at(0, 1), at(Math.min(L, 1.4 + 2 * side * side), 0)];
  });
  if (sections.some(row => row.some(([e, n]) => wet(e, n) || over(e, n)?.kind !== 'sand'))) return;
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    for (let j = 0; j < 2; j++) quad(S, a[j], a[j + 1], b[j + 1], b[j], colour, layer);
  }
}
/** The earth on the planks of one step of a walk's side: its edge from p to q, the lot out along (oe, on). */
const treadStep = (S, p, q, oe, on, top, c, lay) => {
  const at = ([e, n], d, al) => [e + oe * d, n + on * d, top + 0.003, al];
  quad(S, at(p, 0, 0.8), at(p, -TREAD_M, 0), at(q, -TREAD_M, 0), at(q, 0, 0.8), c, lay);
};
/**
 * The same earth on the walks' raised stretches (street-surfaces-1871.js gradeSteps), which are laid
 * after the ground: `laid` is where it lies on the walks under them. Made out here so that what is
 * kept until the streets exist is that short list alone: a function made inside groundEdges keeps
 * the whole ground build's working arrays with it, 100 MB and more through the city's load.
 */
function raisedTread(laid, level, seg) {
  return (floors) => {
    const S = soup(); const at = binned(laid);
    floors.forEach((f, i) => {
      // of a stretch raised two steps only its top one: the step under it is the next floor's support
      const up = floors[i + 1];
      if (!(f.y > level + 0.05)) return;             // a stone crossing's ribbon, not a raised walk
      if (up && up.y > f.y && Math.hypot(up.a[0] - f.a[0], up.a[1] - f.a[1]) < 0.5) return;
      const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
      if (!(L >= 0.5)) return;
      const ue = (f.b[0] - f.a[0]) / L, un = (f.b[1] - f.a[1]) / L, half = f.width_m / 2;
      const steps = Math.max(1, Math.ceil(L / seg));
      for (const s of [1, -1]) {
        const oe = -un * s, on = ue * s;
        const pt = (t) => [f.a[0] + ue * L * t + oe * half, f.a[1] + un * L * t + on * half];
        for (let k = 0; k < steps; k++) {
          const m = pt((k + 0.5) / steps);
          const under = at(m[0], m[1]).find(({ p, q, oe: e, on: n }) => {
            if (e * oe + n * on < 0.95 || Math.abs((m[0] - p[0]) * e + (m[1] - p[1]) * n) > 0.4) return false;
            const along = (m[0] - p[0]) * (q[0] - p[0]) + (m[1] - p[1]) * (q[1] - p[1]);
            return along >= -0.01 && along <= (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + 0.01;
          });
          if (under) treadStep(S, pt(k / steps), pt((k + 1) / steps), oe, on, f.y, under.c, under.lay);
        }
      }
    });
    return S;
  };
}

/**
 * @param {object} doc       data/landmarks/1871.json, its parks curved as the ground lays them
 * @param {object} o
 * @param {function} o.y       (e, n, over) => the height `over` metres above the ground there, held under the streets
 * @param {function} o.wet     (e, n) => is it water
 * @param {function} o.colour  (kind) => {r, g, b}, 0 to 1
 * @param {function} o.layer   (kind) => its photographed surface (landmarks.js groundPhotoLayer)
 * @param {Array} [o.walks]    the city's walk_surfaces
 * @param {string} [o.detail]
 * @returns {{ground: object, tread: object, sand: object, treadOn: function|null}} triangle soups of {pos, col, lay}:
 *   the strips on the ground, earth on the planks and sand on the road; and `treadOn(floors)`, the same earth on
 *   the walks' raised stretches (street-surfaces-1871.js gradeSteps), which are laid later
 */
export function groundEdges(doc, { y, wet, colour, layer, walks = null, detail = 'full' }) {
  const ground = soup(), tread = soup(), sand = soup(); let treadOn = null;
  const kinds = doc.ground_kinds ?? {};
  const seg = SEG_M[detail] ?? SEG_M.full;
  const polys = [];
  (doc.grounds ?? []).forEach((g, gi) => (g.polys ?? []).forEach((p, pi) => {
    const pts = ringOf(p); const kind = kinds[p.kind] ?? {};
    if (!pts) return;
    polys.push({ pts, box: boxOf(pts), kind: p.kind, drawn: kind.draw !== false, frays: g.feather_m > 0 || p.feather > 0,
      rank: Math.min(2, kind.layer ?? 0) * 1e8 + gi * 1e4 + pi });
  }));
  const at = binned(polys.filter((p) => p.drawn));
  const over = (e, n) => {      // the ground on top at a point, as landmarks.js groundOverlaps ranks them
    let top = null;
    for (const p of at(e, n)) if ((!top || p.rank > top.rank) && inside(p.pts, e, n)) top = p;
    return top;
  };
  const rgb = (k) => { const c = colour(k); return [c.r, c.g, c.b].map((x) => Math.min(255, Math.round(x * 255))); };

  for (const P of polys) {
    const out = EDGE_OUT_M[P.kind];
    if (!(out > 0) || !P.drawn || P.frays) continue;
    const { pts } = P; const n = pts.length; const c = rgb(P.kind); const lay = layer(P.kind);
    const outward = pts.map((p, i) => {       // each edge's own way out
      const q = pts[(i + 1) % n]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[1] - p[1]) / L, -(q[0] - p[0]) / L];
    });
    const mitre = pts.map((_, i) => {         // each corner's, so neighbouring strips meet
      const a = outward[(i + n - 1) % n], b = outward[i]; const k = 1 + a[0] * b[0] + a[1] * b[1];
      const s = k > 0.5 ? 1 / k : 2; return [(a[0] + b[0]) * s, (a[1] + b[1]) * s];
    });
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!(L > 0.05)) continue;
      const steps = Math.max(1, Math.ceil(L / seg)); const o = outward[i];
      const section = (t) => {
        const w = t <= 0 ? mitre[i] : t >= 1 ? mitre[(i + 1) % n] : o;
        const e = a[0] + (b[0] - a[0]) * t, m = a[1] + (b[1] - a[1]) * t;
        const p = [e - w[0] * EDGE_IN_M, m - w[1] * EDGE_IN_M], q = [e + w[0] * out, m + w[1] * out];
        return [[p[0], p[1], y(p[0], p[1], 0), 1], [q[0], q[1], y(q[0], q[1], 0), 0]];
      };
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps; const e = a[0] + (b[0] - a[0]) * t, m = a[1] + (b[1] - a[1]) * t;
        if (wet(e, m) || wet(e + o[0] * out, m + o[1] * out)) continue;
        // nothing is spilled on more of the same, or on a ground laid over this one
        const near = over(e + o[0] * 0.2, m + o[1] * 0.2);
        if (near && (near.kind === P.kind || near.rank > P.rank)) continue;
        const [p0, q0] = section(k / steps), [p1, q1] = section((k + 1) / steps);
        quad(ground, p0, q0, q1, p1, c, lay);
      }
    }
  }

  if (walks?.length) {
    // the ground's own earth, a little darker for the feet; trodden dirt beside boards or flags
    const looks = new Map();
    const lookOf = (kind) => {
      const k = EDGE_OUT_M[kind] > 0 || kind === 'fill' ? kind : 'verge';
      if (!looks.has(k)) looks.set(k, { c: rgb(k).map((x) => Math.round(x * 0.92)), lay: layer(k) });
      return looks.get(k);
    };
    // (a beach's sand is banked by landmarks.js bankWalks, T-4630)
    const lots = polys.filter((p) => p.drawn && p.kind !== 'sand');
    // only walks near a working ground: most of the city's are nowhere near one
    const reach = lots.reduce((B, { box }) => [Math.min(B[0], box[0]), Math.min(B[1], box[1]), Math.max(B[2], box[2]), Math.max(B[3], box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
    const near = [];
    let erie = null;
    for (const w of walks) {
      if (!w?.a || !w?.b || !(w.width_m > 0)) continue;
      const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (!(L > 0.05)) continue;
      // The easternmost segment, independent of how the grid divides or numbers its runs.
      if (w.kind === 'road' && w.id?.startsWith('erie_street_') && Number.isFinite(w.y)
        && (!erie || Math.max(w.a[0], w.b[0]) > Math.max(erie.a[0], erie.b[0]))) erie = w;
      const r = w.width_m / 2;
      const box = [Math.min(w.a[0], w.b[0]) - r, Math.min(w.a[1], w.b[1]) - r, Math.max(w.a[0], w.b[0]) + r, Math.max(w.a[1], w.b[1]) + r];
      if (box[2] > reach[0] - 2 && box[0] < reach[2] + 2 && box[3] > reach[1] - 2 && box[1] < reach[3] + 2) near.push({ w, L, box });
    }
    if (erie && kinds.sand) driftOnErie(sand, erie, over, wet, rgb('sand'), layer('sand'));
    const pavedAt = binned(near.filter(({ L }) => L < 2000));
    const paved = (e, n) => pavedAt(e, n).some(({ w, L }) => {
      const de = (w.b[0] - w.a[0]) / L, dn = (w.b[1] - w.a[1]) / L; const t = (e - w.a[0]) * de + (n - w.a[1]) * dn;
      return t >= 0 && t <= L && Math.abs((e - w.a[0]) * dn - (n - w.a[1]) * de) < w.width_m / 2 + 0.05;
    });
    const laid = [];
    const earthAt = (w, L, foot, S) => {
      const ue = (w.b[0] - w.a[0]) / L, un = (w.b[1] - w.a[1]) / L, half = w.width_m / 2;
      const steps = Math.max(1, Math.ceil(L / seg));
      for (const s of [1, -1]) {                       // left and right of a to b; the street's side is paved
        const oe = -un * s, on = ue * s;
        const pt = (t, d) => [w.a[0] + ue * L * t + oe * (half + d), w.a[1] + un * L * t + on * (half + d)];
        for (let k = 0; k < steps; k++) {
          const t0 = k / steps, t1 = (k + 1) / steps; const m = pt((t0 + t1) / 2, 0.5);
          const lot = over(m[0], m[1]);
          if (!lot || lot.kind === 'sand' || paved(m[0], m[1]) || wet(m[0], m[1])) continue;
          const { c, lay } = lookOf(lot.kind);
          const row = (d, up, al) => [t0, t1].map((t) => { const p = pt(t, d); return [p[0], p[1], y(p[0], p[1], up), al]; });
          const [a0, a1] = row(0.012, FOOT.rise, 1), [b0, b1] = row(FOOT.mid, FOOT.midRise, 0.72), [c0, c1] = row(FOOT.out, 0, 0);
          quad(foot, a0, b0, b1, a1, c, lay); quad(foot, b0, c0, c1, b1, c, lay);
          if (!S) continue;
          const p = pt(t0, 0), q = pt(t1, 0);
          treadStep(S, p, q, oe, on, w.y, c, lay);
          laid.push({ p, q, oe, on, c, lay, box: [Math.min(p[0], q[0]) - 0.5, Math.min(p[1], q[1]) - 0.5, Math.max(p[0], q[0]) + 0.5, Math.max(p[1], q[1]) + 0.5] });
        }
      }
    };
    const planks = detail === 'light' ? null : tread;     // a phone keeps its planks' plain edge
    for (const { w, L } of near) if (w.kind === 'walk' && Number.isFinite(w.y) && L >= 0.5) earthAt(w, L, ground, planks);
    if (planks) treadOn = raisedTread(laid, near.find(({ w }) => w.kind === 'walk')?.w.y ?? Infinity, seg);
  }
  return { ground, tread, sand, treadOn };
}
