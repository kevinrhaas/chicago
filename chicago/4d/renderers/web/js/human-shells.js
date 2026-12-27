// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4309 round 10 (People H24; an independent reviewer, 2026-12-27, on build-server pictures of
 * dev: "the felt top hat has horizontal banding and its crown shows visible flat faces; the
 * leather boot toes are visibly flat-faceted"). Two things about a modelled hat's and a shoe's
 * shell, done once on each parse (humans.js tailorMenswear), before its streams are shared:
 *
 *  - Turned out. The modelled felt and silk hats (a derby, a top hat, a round hat, a lady's) come
 *    as closed shells wound and lit INSIDE out: their signed volume is negative and their normals
 *    point in. The material is two-sided, so the colour pass flips them to the eye and they shade
 *    right; but a shadow's normal bias moves along the vertex normal unflipped, so on these hats
 *    it pushed every lookup INTO the crown and the sun's shadow map striped it at its own texel
 *    (round 9 measured those texels at about 8 pixels on the sheet's hat view: the bands). Its
 *    triangles' order and its normals are reversed together, so what is drawn is the same.
 *  - Smoothed, on the nearest level only (lod0, which no phone or shared-memory tier loads:
 *    humans.js HUMAN_TIERS). A derby's crown is six rings from band to top and a shoe's toe a
 *    handful of quads, so their outlines and the shadows across them broke into flat faces.
 *    Each triangle is cut in four and each new point lifted onto the curved surface its two ends'
 *    normals describe (Phong tessellation, Boubekeur and Alexa 2008, with ALPHA). The lift is
 *    taken from the normals averaged over every copy of a point (WELD), so a seam's two sides
 *    meet; along a crease (copies a CREASE apart, as a sole's edge) the new point stays on the
 *    straight edge. A shoe's new points never drop below the lower end (a sole stays flat).
 *
 * Plain geometry: no texture, no material, no program change.
 */
import { BufferAttribute } from 'three';

export const SHELLS = Object.freeze({
  // a modelled hat (not a plume, a ribbon or a feather)
  hat: /^headwear__(?!.*(?:plume|ribbon|feather))/,
  shoe: /^footwear__/,
  ALPHA: 0.75, WELD: 1e-5, CREASE: 30, LIFT_MAX: 0.25,
  lod: 0,
});
const turned = new WeakSet(), smoothed = new WeakSet();

const read = (a, i) => [a.getX(i), a.getY(i), a.getZ(i)];
/** a shell's signed volume about its own centroid (negative: wound inside out) */
export function signedVolume(geometry) {
  const p = geometry.attributes.position, idx = geometry.index?.array;
  if (!p || !idx) return 0;
  const c = [0, 0, 0];
  for (let i = 0; i < p.count; i++) { c[0] += p.getX(i); c[1] += p.getY(i); c[2] += p.getZ(i); }
  c.forEach((v, k) => { c[k] = v / p.count; });
  let v = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, d] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => read(p, i).map((x, k) => x - c[k]));
    v += a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0]);
  }
  return v / 6;
}
/** the share of vertex normals that point away from the centroid */
export function outwardShare(geometry) {
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  if (!p || !n) return 1;
  const c = [0, 0, 0];
  for (let i = 0; i < p.count; i++) { c[0] += p.getX(i); c[1] += p.getY(i); c[2] += p.getZ(i); }
  c.forEach((v, k) => { c[k] = v / p.count; });
  let out = 0;
  for (let i = 0; i < p.count; i++) if ((p.getX(i) - c[0]) * n.getX(i) + (p.getY(i) - c[1]) * n.getY(i) + (p.getZ(i) - c[2]) * n.getZ(i) > 0) out++;
  return out / p.count;
}
/** a plain copy of an attribute in its own type where every value fits, else in floats */
function plainCopy(src, values, itemSize) {
  const Arr = src.array.constructor, normalized = !!src.normalized;
  if (Arr === Float32Array || !normalized) {
    if (Arr !== Float32Array && values.some((v) => !Number.isInteger(v) || v < 0)) return new BufferAttribute(Float32Array.from(values), itemSize);
    return new BufferAttribute(Arr === Float32Array ? Float32Array.from(values) : Arr.from(values), itemSize);
  }
  const signed = Arr === Int8Array || Arr === Int16Array, max = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }[Arr.name];
  if (!max || values.some((v) => v > 1 || v < (signed ? -1 : 0))) return new BufferAttribute(Float32Array.from(values), itemSize);
  return new BufferAttribute(Arr.from(values, (v) => Math.round(v * max)), itemSize, true);
}
/** turns a shell wound and lit inside out the right way round: its order and normals reversed together */
export function turnOut(geometry) {
  if (turned.has(geometry) || !geometry.index || !geometry.attributes.normal) return false;
  turned.add(geometry);
  if (!(signedVolume(geometry) < 0) || outwardShare(geometry) > 0.5) return false;
  const idx = geometry.index.array, out = new idx.constructor(idx.length);
  for (let t = 0; t < idx.length; t += 3) { out[t] = idx[t]; out[t + 1] = idx[t + 2]; out[t + 2] = idx[t + 1]; }
  geometry.setIndex(new BufferAttribute(out, 1));
  const n = geometry.attributes.normal, vals = [];
  for (let i = 0; i < n.count; i++) vals.push(-n.getX(i), -n.getY(i), -n.getZ(i));
  geometry.setAttribute('normal', plainCopy(n, vals, 3));
  return true;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/**
 * One level of Phong tessellation: each triangle in four. `floor`: no new point below its edge's
 * lower end (a sole). Returns the counts, or null where the geometry is not one it can cut.
 */
export function smoothShell(geometry, { floor = false } = {}) {
  if (smoothed.has(geometry)) return null;
  smoothed.add(geometry);
  const A = geometry.attributes, names = Object.keys(A);
  if (!geometry.index || !A.position || !A.normal || Object.keys(geometry.morphAttributes ?? {}).length || (geometry.groups?.length ?? 0) > 1) return null;
  if (names.some((k) => !['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k))) return null;
  const P = A.position, N = A.normal, n0 = P.count, idx = geometry.index.array;
  const pos = [], nor = [];
  for (let i = 0; i < n0; i++) { pos.push(read(P, i)); nor.push(unit(read(N, i))); }
  // the copies of a point (WELD): their normals averaged, and how far apart they are
  const key = (p) => p.map((v) => Math.round(v / SHELLS.WELD)).join(',');
  const groupOf = new Int32Array(n0), groups = new Map(), gN = [], gSpread = [];
  for (let i = 0; i < n0; i++) {
    const k = key(pos[i]);
    if (!groups.has(k)) { groups.set(k, gN.length); gN.push([0, 0, 0]); gSpread.push(1); }
    const g = groups.get(k); groupOf[i] = g; gN[g] = gN[g].map((v, c) => v + nor[i][c]);
  }
  const wN = gN.map(unit);
  for (let i = 0; i < n0; i++) { const g = groupOf[i]; gSpread[g] = Math.min(gSpread[g], dot(nor[i], wN[g])); }
  const creaseCos = Math.cos(SHELLS.CREASE / 2 * Math.PI / 180);
  const out = { position: pos.map((p) => p.slice()), normal: nor.map((n) => n.slice()) };
  const extra = {};
  if (A.uv) extra.uv = Array.from({ length: n0 }, (_, i) => [A.uv.getX(i), A.uv.getY(i)]);
  if (A.skinIndex && A.skinWeight) {
    extra.skin = Array.from({ length: n0 }, (_, i) => [0, 1, 2, 3].map((c) => [A.skinIndex.getComponent(i, c), A.skinWeight.getComponent(i, c)]));
  }
  const mid = new Map();
  const midpoint = (i, j) => {
    const k = i < j ? `${i}_${j}` : `${j}_${i}`;
    if (mid.has(k)) return mid.get(k);
    const gi = groupOf[i], gj = groupOf[j], p0 = pos[i], p1 = pos[j], e = sub(p1, p0), len = Math.hypot(...e);
    let m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
    // a crease: both ends' copies part by more than CREASE; the edge stays straight there
    if (!(gSpread[gi] < creaseCos && gSpread[gj] < creaseCos)) {
      const a = wN[gi], b = wN[gj], ea = dot(e, a), eb = dot(e, b);
      let d = [0, 1, 2].map((c) => -SHELLS.ALPHA / 4 * (ea * a[c] - eb * b[c]));
      const dl = Math.hypot(...d);
      if (dl > SHELLS.LIFT_MAX * len) d = d.map((v) => v * SHELLS.LIFT_MAX * len / dl);
      m = m.map((v, c) => v + d[c]);
      if (floor) m[1] = Math.max(m[1], Math.min(p0[1], p1[1]));
    }
    const v = out.position.length;
    out.position.push(m);
    out.normal.push(unit(nor[i].map((x, c) => x + nor[j][c])));
    if (extra.uv) extra.uv.push(extra.uv[i].map((x, c) => (x + extra.uv[j][c]) / 2));
    if (extra.skin) {
      const w = new Map();
      for (const [b, x] of [...extra.skin[i], ...extra.skin[j]]) if (x > 0) w.set(b, (w.get(b) ?? 0) + x / 2);
      const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, [, x]) => s + x, 0) || 1;
      while (top.length < 4) top.push([0, 0]);
      extra.skin.push(top.map(([b, x]) => [b, x / sum]));
    }
    mid.set(k, v);
    return v;
  };
  const tri = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    tri.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const n1 = out.position.length;
  geometry.setAttribute('position', plainCopy(P, out.position.flat(), 3));
  geometry.setAttribute('normal', plainCopy(N, out.normal.flat(), 3));
  if (extra.uv) geometry.setAttribute('uv', plainCopy(A.uv, extra.uv.flat(), 2));
  if (extra.skin) {
    geometry.setAttribute('skinIndex', plainCopy(A.skinIndex, extra.skin.flatMap((s) => s.map(([b]) => b)), 4));
    geometry.setAttribute('skinWeight', plainCopy(A.skinWeight, extra.skin.flatMap((s) => s.map(([, x]) => x)), 4));
  }
  geometry.setIndex(new BufferAttribute(n1 > 65535 ? Uint32Array.from(tri) : Uint16Array.from(tri), 1));
  if (geometry.groups?.length === 1) geometry.groups[0].count = tri.length;
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return { vertices: [n0, n1], triangles: [idx.length / 3, tri.length / 3] };
}
/** every hat and shoe in a parse: hats turned out (every level), both smoothed on `SHELLS.lod` */
export function shapeShells(root, lod) {
  const done = { turned: 0, smoothed: 0 };
  root?.traverse?.((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !o.geometry) return;
    const name = o.material?.name ?? '', hat = SHELLS.hat.test(name), shoe = SHELLS.shoe.test(name);
    if (!hat && !shoe) return;
    if (hat && turnOut(o.geometry)) done.turned++;
    if (lod === SHELLS.lod && smoothShell(o.geometry, { floor: shoe })) done.smoothed++;
  });
  return done;
}
