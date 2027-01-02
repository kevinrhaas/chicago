// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * bridge-curves-1871.js — the swing bridges' bowed chords, round rods and lamp posts, drawn round.
 *
 * Kevin, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please improve
 * the fidelity of it". Each of 21 street bridges carries two bowstring trusses whose arch
 * city_1871_emit.py (bridge_dress) writes into bridges.glb as a straight box a panel, kinked at every
 * panel point, over iron rods and lamp posts that are square boxes too; a visitor walks the
 * footway a metre from them.
 *
 * As bridge-piers-1871.js does, the baked file is left as it is: when the city's infrastructure is
 * assembled, these faces are taken out of its timber and iron and the same members laid in
 * their place: the emitter's own parabola, sections, places and world UVs. Far off they have
 * the emitter's triangle count, lit along the arch and round the rods as the curves they are, and
 * only the bridges in view are sent. On the bridges by the eye (BRIDGE_CURVES) the arch is cut finer, its open
 * ends closed, and the rods and posts turned. A bridge whose faces are not all found keeps them as baked.
 */
import * as THREE from 'three';
import { onesAttribute } from './shared-ones.js';

/** What stands near the eye: how many bridges, within how far of the deck (m), the arch's cuts a panel, a rod's and a lamp post's sides. */
export const BRIDGE_CURVES = {
  full: { near: 2, reach: 45, sub: 4, rod: 10, post: 14 },
  balanced: { near: 1, reach: 30, sub: 4, rod: 8, post: 12 },
  light: { near: 1, reach: 12, sub: 2, rod: 4, post: 4 },
};
const FAR = { sub: 1, rod: 4, post: 4 };
const CHORD = 0.2, ROD = 0.05, FOOT = 1.25, POST_H = 3.1;

/** A bowstring truss's numbers (city_1871_emit.py bridge_dress): its panels, and the arch's height over the deck at `t` from the pivot. */
export function bowstring(span, half = span / 2) {
  const rise = Math.min(7.6, Math.max(5, span * 0.125)), panels = Math.max(12, 2 * Math.round(span / 4.6));
  return { rise, panels, half, at: (t) => FOOT + (rise - FOOT) * Math.max(0, 1 - (t / half) ** 2), slope: (t) => -2 * (rise - FOOT) * t / half ** 2 };
}

// T-4943. The moving deck has 10 cm clearance at its ends. Keep the lamps at
// bridge_dress's full-span positions so they stay over the same posts as it turns.
export function bridgeLampPositions(r) {
  const t = r.span / 2 - 0.6, o = r.W / 2 - 0.35;
  return [[-t, -o], [-t, o], [t, -o], [t, o]];
}

/**
 * The curved members of bridge `r` in its own frame [t along the deck from the pivot, o across, y]:
 * `put(kind, P, N)` is handed each face's corners (3 or 4) and their normals, `kind` 'timber' or 'iron'.
 */
export function bridgeCurves(r, put, { sub, rod, post, caps = false, half = r.span / 2 } = FAR) {
  if (!r.iron) {
    const b = bowstring(r.span, half), n = b.panels * sub;
    const ring = (i) => {
      const t = -half + (2 * half * i) / n, d = b.slope(t), l = Math.hypot(1, d);
      return { t, y: r.y + b.at(t), T: [1 / l, 0, d / l], U: [-d / l, 0, 1 / l] };
    };
    for (const s of [-1, 1]) {
      const o = s * r.road / 2;
      const P = (q, u, v) => [q.t + q.U[0] * CHORD * u, o + CHORD * v, q.y + q.U[2] * CHORD * u];
      for (let i = 0, a = ring(0); i < n; i++) {
        const c = ring(i + 1);
        for (const u of [-1, 1]) {
          const m = (q) => q.U.map((x) => x * u);
          put('timber', [P(a, u, -1), P(c, u, -1), P(c, u, 1), P(a, u, 1)], [m(a), m(c), m(c), m(a)]);
          put('timber', [P(a, -1, u), P(c, -1, u), P(c, 1, u), P(a, 1, u)], Array(4).fill([0, u, 0]));
        }
        a = c;
      }
      if (caps) for (const i of [0, n]) {
        const q = ring(i), m = q.T.map((x) => (i ? x : -x));
        put('timber', [P(q, -1, -1), P(q, 1, -1), P(q, 1, 1), P(q, -1, 1)], Array(4).fill(m));
      }
      for (let k = 1; k < b.panels; k++) { const t = -half + (2 * half * k) / b.panels; turned(put, t, o, r.y + 0.2, r.y + b.at(t), rod); }
    }
  }
  for (const [t, o] of bridgeLampPositions(r)) turned(put, t, o, r.y, r.y + POST_H, post);
}
/** An upright round bar; at four sides it stands on the emitter's own box corners, lit round. */
function turned(put, t, o, y0, y1, sides) {
  const R = sides === 4 ? ROD * Math.SQRT2 : ROD * 1.06;
  for (let i = 0; i < sides; i++) {
    const [n0, n1] = [i, i + 1].map((k) => { const a = ((k + 0.5) / sides) * 2 * Math.PI; return [Math.cos(a), Math.sin(a), 0]; });
    const p = (n, y) => [t + n[0] * R, o + n[1] * R, y];
    put('iron', [p(n0, y0), p(n1, y0), p(n1, y1), p(n0, y1)], [n0, n1, n1, n0]);
  }
}

/** Which baked member a corner [t, o, y] of `kind` belongs to: 'chord', 'rod', 'post' or null. */
function member(r, kind, [t, o, y]) {
  const half = r.span / 2, h = y - r.y, off = Math.abs(o) - r.road / 2;
  if (kind === 'timber') return !r.iron && Math.abs(Math.abs(off) - CHORD) < 0.03 && Math.abs(t) < half + 0.25 && h > 0.8 ? 'chord' : null;
  const on = (dt, d) => Math.abs(Math.hypot(dt, d) - ROD * Math.SQRT2) < 0.03;
  if (h > -0.03 && h < POST_H + 0.03 && on(Math.abs(t) - half + 0.6, Math.abs(o) - r.W / 2 + 0.35)) return 'post';
  if (r.iron || h < 0.17 || h > 7.7) return null;
  const step = r.span / bowstring(r.span).panels, k = Math.round((t + half) / step);
  return on(t + half - k * step, off) ? 'rod' : null;
}

/**
 * Take those members out of `geometry` (the merged infrastructure's `kind`, world metres, x = east, z =
 * -north, a face on its own vertices) for every bridge of `rows` that has them whole.
 * Returns { geometry, taken: Set of rows, triangles } or null when none has.
 */
export function takeBridgeCurves(geometry, rows, kind) {
  const P = geometry?.attributes?.position?.array, I = geometry?.index?.array;
  const names = Object.keys(geometry?.attributes ?? {});
  if (!P || !I || names.some((n) => !['position', 'normal', 'uv', '_confidence'].includes(n) || geometry.attributes[n].isInterleavedBufferAttribute)) return null;
  const found = new Map();
  for (let k = 0; k < I.length; k += 3) {
    const x = P[3 * I[k]], n = -P[3 * I[k] + 2];
    const r = rows.find((q) => Math.hypot(x - q.c[0], n - q.c[1]) < Math.hypot(q.span / 2 + 0.3, q.W / 2));
    if (!r) continue;
    let what = null;
    for (let c = 0; c < 3; c++) {
      const v = 3 * I[k + c], de = P[v] - r.c[0], dn = -P[v + 2] - r.c[1];
      const m = member(r, kind, [de * r.ue + dn * r.un, dn * r.ue - de * r.un, P[v + 1]]);
      if (!m || (what && m !== what)) { what = null; break; }
      what = m;
    }
    if (what) { if (!found.has(r)) found.set(r, []); found.get(r).push(k); }
  }
  const drop = new Set(), taken = new Set();
  for (const [r, list] of found) {
    let want = 0;
    bridgeCurves(r, (k, p) => { if (k === kind) want += p.length - 2; });
    if (list.length === want) { taken.add(r); for (const k of list) drop.add(k); }
  }
  if (!taken.size) return null;
  const remap = new Int32Array(P.length / 3).fill(-1), idx = [];
  let count = 0;
  for (let k = 0; k < I.length; k += 3) if (!drop.has(k)) for (let c = 0; c < 3; c++) { const v = I[k + c]; if (remap[v] < 0) remap[v] = count++; idx.push(remap[v]); }
  const left = new THREE.BufferGeometry();
  for (const name of names) {
    const a = geometry.attributes[name], s = a.itemSize, arr = new a.array.constructor(count * s);
    for (let v = 0; v < remap.length; v++) if (remap[v] >= 0) for (let c = 0; c < s; c++) arr[remap[v] * s + c] = a.array[v * s + c];
    left.setAttribute(name, new THREE.BufferAttribute(arr, s, a.normalized));
  }
  left.setIndex(new THREE.BufferAttribute(new I.constructor(idx), 1));
  return { geometry: left, taken, triangles: drop.size };
}

/** The vertex lanes: name, key in worldFaces, size, array (normals in bytes, as the rest of the infrastructure's). */
const LANES = [['position', 'p', 3, Float32Array], ['normal', 'n', 4, Int8Array], ['uv', 'uv', 2, Float32Array]];

/** One bridge's faces of `kind` in the world, as { p, n, uv, i }; corners that meet and are lit alike are one vertex. */
function worldFaces(r, kind, level) {
  const out = { p: [], n: [], uv: [], i: [] }, seen = new Map();
  bridgeCurves(r, (k, P, N) => {
    if (k !== kind) return;
    const W = (q) => [r.ue * q[0] - r.un * q[1], q[2], -(r.un * q[0] + r.ue * q[1])];
    const p = P.map(W), n = N.map(W);
    const v = p.map((q, j) => {
      const key = [...P[j], ...N[j]].map((x) => Math.round(x * 2000)).join();
      let at = seen.get(key);
      if (at === undefined) {
        seen.set(key, at = out.p.length / 3);
        const x = q[0] + r.c[0], z = q[2] - r.c[1];
        out.p.push(x, q[1], z); out.n.push(...n[j].map((q1) => Math.round(q1 * 127)), 0); out.uv.push(x / 2, z / 2);   // the emitter's world UVs
      }
      return at;
    });
    const [a, b, c] = p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const out0 = (u[1] * w[2] - u[2] * w[1]) * n[0][0] + (u[2] * w[0] - u[0] * w[2]) * n[0][1] + (u[0] * w[1] - u[1] * w[0]) * n[0][2] > 0;
    if (out0) out.i.push(v[0], v[1], v[2], v[0], v[2], v[3]); else out.i.push(v[0], v[2], v[1], v[0], v[3], v[2]);
  }, level);
  return out;
}

/**
 * The mesh that draws `rows`' members of `kind` in `material`. `mesh.selectBridges(frustum, eye)`
 * keeps it to the bridges in view, the nearest of them finer, and rewrites its index only when that
 * changes; it returns the triangles sent.
 */
export function bridgeCurveMesh(rows, kind, material, detail = 'full') {
  rows = [...rows];
  if (!rows.length) return null;
  const level = { ...(BRIDGE_CURVES[detail] ?? BRIDGE_CURVES.full), caps: true };
  const far = rows.map((r) => worldFaces(r, kind, FAR));
  const from = [];
  let count = 0;
  for (const f of far) { from.push(count); count += f.p.length / 3; }
  // The near bridges' faces have a slot each after the far ones', written when a bridge comes near.
  const widest = rows.map((r) => worldFaces(r, kind, level)).reduce((m, f) => [Math.max(m[0], f.p.length / 3), Math.max(m[1], f.i.length)], [0, 0]);
  const slots = Array.from({ length: level.near }, (_, k) => ({ at: count + k * widest[0], k: -1, i: [] }));
  const total = count + slots.length * widest[0];
  const g = new THREE.BufferGeometry();
  for (const [name, key, size, T] of LANES) {
    const arr = new T(total * size);
    far.forEach((f, k) => arr.set(f[key], from[k] * size));
    g.setAttribute(name, new THREE.BufferAttribute(arr, size, T === Int8Array).setUsage(THREE.DynamicDrawUsage));
  }
  g.setAttribute('_confidence', onesAttribute(total));
  const cap = far.reduce((s, f) => s + f.i.length, 0) + slots.length * widest[1];
  const I = new Uint16Array(cap);
  if (total > 65535) return null;
  g.setIndex(new THREE.BufferAttribute(I, 1).setUsage(THREE.DynamicDrawUsage));
  const bounds = rows.map((r) => new THREE.Sphere(new THREE.Vector3(r.c[0], r.y + 3.5, -r.c[1]), Math.hypot(r.span / 2, r.W / 2, 4.5)));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = `context:1871:bridge-curves:${kind}`;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;   // selectBridges has culled it, a bridge at a time
  mesh.userData = { layer: 'infrastructure', layers: ['bridge_trusses', 'bridge_lamps'], confidence: 'reconstructed', sources: [], triangles: 0, bridges: rows.length };
  let key = null;
  mesh.selectBridges = (frustum, eye) => {
    const seen = [];
    for (let k = 0; k < rows.length; k++) {
      if (frustum && !frustum.intersectsSphere(bounds[k])) continue;
      const r = rows[k], de = eye.x - r.c[0], dn = -eye.z - r.c[1];
      const dt = Math.abs(de * r.ue + dn * r.un) - r.span / 2, d_ = Math.abs(dn * r.ue - de * r.un) - r.W / 2;
      seen.push({ k, d: Math.hypot(Math.max(0, dt), Math.max(0, d_), Math.max(0, eye.y - r.y - 8)) });
    }
    const near = new Set(seen.filter((s) => s.d <= level.reach).sort((a, b) => a.d - b.d).slice(0, level.near).map((s) => s.k));
    const now = seen.map((s) => (near.has(s.k) ? `${s.k}n` : s.k)).join();
    if (now === key) return mesh.userData.triangles;
    key = now;
    for (const s of slots) if (!near.has(s.k)) s.want = true; else s.want = false;
    for (const k of near) {
      if (slots.some((s) => s.k === k)) continue;
      const s = slots.find((x) => x.want), f = worldFaces(rows[k], kind, level);
      s.k = k; s.want = false; s.i = f.i;
      for (const [name, part, size] of LANES) {
        const a = g.attributes[name];
        a.array.set(f[part], s.at * size); a.addUpdateRange(s.at * size, f[part].length); a.needsUpdate = true;
      }
    }
    let n = 0;
    for (const { k } of seen) {
      const s = near.has(k) ? slots.find((x) => x.k === k) : null, list = s ? s.i : far[k].i, base = s ? s.at : from[k];
      for (const i of list) I[n++] = base + i;
    }
    g.index.addUpdateRange(0, n); g.index.needsUpdate = n > 0;
    g.setDrawRange(0, n);
    mesh.visible = n > 0;
    mesh.userData.near = near.size;
    return mesh.userData.triangles = n / 3;
  };
  mesh.selectBridges(null, { x: 1e6, y: 0, z: 1e6 });
  return mesh;
}
