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
