/**
 * texture_positions.js: a repeating picture's positions kept near nought (T-3910).
 *
 * The web lays many pictures by metres across the whole town, so a plank walk's positions run to 4,374
 * repeats. Unreal stores a position in 16 bits: past 1,024 it holds whole repeats only, and the picture
 * becomes stripes. A picture that repeats looks the same a whole number of repeats away, so each triangle
 * is moved back by one. Plain arrays, no page: test_texture_positions.mjs runs it alone.
 */

/** Repeats from nought within which nothing is moved: 16 bits hold a position there to 1/128 of a repeat. */
export const NEAR = 32;
/** Triangles this many repeats apart, or fewer, are moved together, so they keep their shared corners. */
const TOGETHER = 8;

/**
 * One axis of a mesh's pictures: { step, scale }, the least move that is a whole number of repeats of every
 * picture on it (a picture may be laid `scale` times as close; a mirrored one repeats every second time),
 * and the closest scale. Null: no picture repeats, or no such move exists.
 * `pictures`: [{ scale, wrap }], wrap a glTF code (10497 repeats, 33648 mirrored, 33071 not).
 */
export function stepOf(pictures) {
  if (!pictures.length || pictures.some((p) => p.wrap === 33071 || !p.scale)) return null;
  const every = pictures.map((p) => Math.abs(p.scale) / (p.wrap === 33648 ? 2 : 1));
  for (let m = 1; m <= 64; m++) { const step = m / every[0]; if (every.every((s) => Math.abs(step * s - Math.round(step * s)) < 1e-6)) return { step, scale: Math.max(...pictures.map((p) => Math.abs(p.scale))) }; }
  return null;
}

/** The farthest repeat of the mesh along the axes that are named. */
const farthest = (uv, axes) => { let m = 0; for (let i = 0; i < uv.length; i++) { const a = axes[i % 2]; if (a) m = Math.max(m, Math.abs(uv[i]) * a.scale); } return m; };

/**
 * The same triangles with the first set of positions near nought. `axes`: stepOf for u and for v; null leaves
 * that axis. A corner between two groups is written twice, in the same place.
 */
export function nearNought(d, axes) {
  const uv = d.UV; if (!uv || farthest(uv, axes) <= NEAR) return d;
  const cell = axes.map((a) => (a ? a.step * Math.max(1, Math.round(TOGETHER / (a.step * a.scale))) : 0));
  const size = { P: 3, N: 3, UV: 2, UV1: 2, UV2: 2, UV3: 2, C: 4 }, made = new Map(), from = [], shift = [], I = new Uint32Array(d.I.length);
  for (let t = 0; t < d.I.length; t += 3) {
    const by = [0, 1].map((c) => (cell[c] ? Math.round((uv[d.I[t] * 2 + c] + uv[d.I[t + 1] * 2 + c] + uv[d.I[t + 2] * 2 + c]) / 3 / cell[c]) : 0));
    for (let q = t; q < t + 3; q++) {
      const i = d.I[q], k = `${i},${by[0]},${by[1]}`; let n = made.get(k);
      if (n === undefined) { n = from.length; made.set(k, n); from.push(i); shift.push(by); }
      I[q] = n;
    }
  }
  const out = { ...d, I };
  for (const [k, w] of Object.entries(size)) if (d[k]) { const a = new d[k].constructor(from.length * w); from.forEach((i, n) => { for (let c = 0; c < w; c++) a[n * w + c] = d[k][i * w + c] - (k === 'UV' ? shift[n][c] * cell[c] : 0); }); out[k] = a; }
  return out;
}

/** How many triangles lie farther from nought than NEAR and their own length, in repeats: the picture is stretched on them. */
export function strayed(d, axes) {
  let n = 0; if (!d.UV || farthest(d.UV, axes) <= NEAR) return n;
  for (let t = 0; t < d.I.length; t += 3) if ([0, 1].some((c) => { if (!axes[c]) return false; const v = [0, 1, 2].map((q) => d.UV[d.I[t + q] * 2 + c] * axes[c].scale), lo = Math.min(...v), hi = Math.max(...v); return Math.max(-lo, hi) > NEAR + hi - lo; })) n++;
  return n;
}

/**
 * From the rim of a sheet out to the horizon, in the rim's own colour and height: past the web's own sheets there is
 * only its haze, and from a height Unreal showed bare sky there, below the horizon. 200 km: the horizon seen from
 * 600 m is 87 km off. The rim is stretched away from the sheet's middle, in rings, so that the corners close and no
 * piece is a needle. A level sheet (the lake) needs only its four corners; ground that lies under the water at the
 * rim is left out, or the two shine through each other far off.
 */
export function toHorizon(d, far = 200_000) {
  const sizes = { P: 3, N: 3, UV: 2, UV1: 2, C: 4, UV2: 2, UV3: 2 }, keys = Object.keys(sizes).filter((k) => d[k]), P = d.P, box = [Infinity, -Infinity, Infinity, -Infinity]; let low = Infinity, high = -Infinity;
  for (let i = 0; i < P.length; i += 3) { box[0] = Math.min(box[0], P[i]); box[1] = Math.max(box[1], P[i]); box[2] = Math.min(box[2], P[i + 2]); box[3] = Math.max(box[3], P[i + 2]); low = Math.min(low, P[i + 1]); high = Math.max(high, P[i + 1]); }
  const mx = (box[0] + box[1]) / 2, mz = (box[2] + box[3]) / 2, by = far / Math.min(box[1] - mx, box[3] - mz), level = high - low < 0.01, rings = [1]; while (rings.at(-1) * 2.5 < by) rings.push(rings.at(-1) * 2.5); rings.push(by);
  const side = (v) => [Math.abs(P[v * 3] - box[0]) < 0.5, Math.abs(P[v * 3] - box[1]) < 0.5, Math.abs(P[v * 3 + 2] - box[2]) < 0.5, Math.abs(P[v * 3 + 2] - box[3]) < 0.5];
  const out = Object.fromEntries(keys.map((k) => [k, []])), I = [], met = new Map();
  const point = (v, ring, at = null) => { const id = `${at ?? v} ${ring}`; if (met.has(id)) return met.get(id);
    for (const k of keys) out[k].push(...d[k].subarray(v * sizes[k], (v + 1) * sizes[k])); const n = met.size, x = at ? at[0] : P[v * 3], z = at ? at[1] : P[v * 3 + 2];
    out.P[n * 3] = mx + (x - mx) * rings[ring]; out.P[n * 3 + 2] = mz + (z - mz) * rings[ring];
    if (d.UV) for (const c of [0, 1]) out.UV[n * 2 + c] = 0.5 + (out.UV[n * 2 + c] - 0.5) * 0.99;   // off the picture's very edge
    met.set(id, n); return n; };
  const carry = (a, b, atA, atB) => { for (let r = 0; r + 1 < rings.length; r++) { const a0 = point(a, r, atA), b0 = point(b, r, atB), a1 = point(a, r + 1, atA), b1 = point(b, r + 1, atB); I.push(b0, a0, a1, b0, a1, b1); } };
  if (level) {      // the sheet's corners, the way its own triangles go round it
    const v = d.I[0], c = [[box[0], box[2]], [box[0], box[3]], [box[1], box[3]], [box[1], box[2]]];
    c.forEach((at, i) => carry(v, v, at, c[(i + 1) % 4]));
  } else for (let t = 0; t < d.I.length; t += 3) for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
    const a = d.I[t + i], b = d.I[t + j], A = side(a), B = side(b); if (![0, 1, 2, 3].some((q) => A[q] && B[q])) continue;
    if (Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2]) < 1e-3 || Math.max(P[a * 3 + 1], P[b * 3 + 1]) < -0.5) continue;
    carry(a, b);
  }
  if (!I.length) throw new Error('a sheet without a rim: nothing to carry to the horizon');
  return { UV: null, UV1: null, C: null, ...Object.fromEntries(keys.map((k) => [k, new d[k].constructor(out[k])])), I: Uint32Array.from(I) };
}

/**
 * Whether two corners of a mesh stand in one place and bring a shader the same numbers, so that it has to leave them there: a triangle
 * that has two such corners shows nothing, whatever its shader does (the flat half of a garden's ridge of earth). A colour moves nothing.
 */
export function oneCorner(attributes, i, j) {
  if (i === j) return true;
  for (const [name, a] of Object.entries(attributes)) {
    if (name === 'color') continue;
    for (let k = 0; k < a.itemSize; k++) { const x = a.getComponent(i, k), y = a.getComponent(j, k); if (!(Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x)))) return false; }
  }
  return true;
}

/** A cut-out picture whose maker brought smaller copies of it along, in which a colour does not fade into the black of what is cut away. Unreal makes
 *  its own copies from the whole picture alone, by plain averaging. So each pixel of it that does not show at all (alpha 0) takes the colour of the finest copy
 *  that has something to show at that place. Nothing else changes: no alpha, and no pixel that shows. `mips`: [{ w, h, px }], finest first. */
export function colourUnderCut(px, w, h, mips) {
  let out = px;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (y * w + x) * 4; if (px[at + 3]) continue;
    for (const m of mips) {
      const from = (Math.min(m.h - 1, Math.floor((y + 0.5) / h * m.h)) * m.w + Math.min(m.w - 1, Math.floor((x + 0.5) / w * m.w))) * 4; if (!m.px[from + 3]) continue;
      if (out === px) out = px.slice(); for (let c = 0; c < 3; c++) out[at + c] = m.px[from + c]; break;
    }
  }
  return out;
}
