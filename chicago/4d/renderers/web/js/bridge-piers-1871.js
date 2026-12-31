// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * bridge-piers-1871.js — the swing bridges' round stone pivot piers, drawn round.
 *
 * Kevin, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please improve
 * the fidelity of it". Each of the 22 street bridges turns on "a round stone pivot pier" (the plan's
 * own words for it), which city_1871_emit.py draw_bridge writes into bridges.glb as a sixteen-sided
 * prism ten metres across, one normal a face: sixteen flat bands of light and shade and a corner
 * every two metres of its rim, seen from every boat that passes under a span.
 *
 * The baked file is left as it is (re-running the emitter re-derives the whole 1871 town). When
 * the city's infrastructure is assembled (city-context.js), this takes the drum's faces out of the
 * pier layer's stone part and lays the same drum in their place: the same centre, radius, foot and
 * top, the same stone and the same world UVs, but turned in PIER_SIDES sides with each wall corner's
 * normal straight out from the axis, so it shades as a curve; the top keeps its own flat normal
 * and the hard rim a dressed stone pier has. On the phone tier the sides stay sixteen (its triangle
 * ceiling is nearly spent) and only the shading changes. Nothing else in the part (the rest piers
 * under the span's ends) is touched.
 */
import * as THREE from 'three';

/** The drum's radius (m): city_1871_emit.py draw_bridge, `mesh.cylinder("stone", pivot, 5., …)`. */
export const PIER_R_M = 5;
/** Its sides by detail tier. A ten-metre drum of 16 sides is out of round by 96 mm; of 40, by 15 mm. */
export const PIER_SIDES = { full: 40, balanced: 40, light: 16 };
/** The emitter's own count, which `light` keeps. */
export const PIER_BAKED_SIDES = 16;
const TOL_M = 0.03;

/**
 * `geometry`: the bridge_piers layer's stone, merged, indexed, in world metres (x = east,
 * z = -north), each face on its own vertices as the emitter writes them. `pivots`: the bridges' centres,
 * [[e, n], …]. Returns { geometry, piers, triangles } with every pivot's drum re-turned in `sides`
 * sides, or null when the part holds no drum (it is then left alone).
 */
export function roundPivotPiers(geometry, pivots, sides = PIER_SIDES.full) {
  const position = geometry?.getAttribute?.('position'), index = geometry?.index;
  if (!position || !index || !pivots?.length || !(sides >= 3)) return null;
  const names = Object.keys(geometry.attributes);
  for (const name of names) {
    const a = geometry.attributes[name];
    if (a.isInterleavedBufferAttribute || (name === 'normal' && a.itemSize !== 3) || (name === 'uv' && a.itemSize !== 2)) return null;
  }
  const P = position.array, I = index.array, count = position.count;
  // Which pivot's axis each vertex stands PIER_R_M from, -1 for none (the plan's centres are rounded
  // to the centimetre, hence the tolerance; a rest pier's corner within the circle is not on it).
  const of = new Int16Array(count).fill(-1);
  for (let v = 0; v < count; v++) {
    const x = P[3 * v], z = P[3 * v + 2];
    for (let k = 0; k < pivots.length; k++) {
      if (Math.abs(Math.hypot(x - pivots[k][0], z + pivots[k][1]) - PIER_R_M) <= TOL_M) { of[v] = k; break; }
    }
  }
  // A drum's face has all its corners on one pivot's circle; a rest pier stands a half span away.
  const drums = new Map(), keep = [];
  for (let t = 0; t < I.length; t += 3) {
    const k = of[I[t]];
    if (k < 0 || of[I[t + 1]] !== k || of[I[t + 2]] !== k) { keep.push(I[t], I[t + 1], I[t + 2]); continue; }
    let d = drums.get(k);
    if (!d) drums.set(k, d = { y0: Infinity, y1: -Infinity, first: I[t], triangles: 0, verts: new Set() });
    for (const v of [I[t], I[t + 1], I[t + 2]]) {
      d.y0 = Math.min(d.y0, P[3 * v + 1]); d.y1 = Math.max(d.y1, P[3 * v + 1]);
      d.verts.add(v);
    }
    d.triangles += 1;
  }
  // A drum is re-turned only when all of it is here (the emitter files each face under its own
  // 500 m tile, so a pier on a tile line lies in two meshes until the layer's parts are merged).
  for (const [k, d] of drums) {
    if (d.triangles === 3 * PIER_BAKED_SIDES - 2) continue;
    drums.delete(k);
    for (let t = 0; t < I.length; t += 3) if (of[I[t]] === k && of[I[t + 1]] === k && of[I[t + 2]] === k) keep.push(I[t], I[t + 1], I[t + 2]);
  }
  if (!drums.size) return null;
  // The drum's own axis and radius, from its corners (the plan's centre is rounded to the centimetre;
  // every corner of the prism carries the same count of vertices, so their mean is the axis).
  for (const d of drums.values()) {
    let sx = 0, sz = 0, r = 0;
    for (const v of d.verts) { sx += P[3 * v]; sz += P[3 * v + 2]; }
    d.cx = sx / d.verts.size; d.cz = sz / d.verts.size;
    for (const v of d.verts) r += Math.hypot(P[3 * v] - d.cx, P[3 * v + 2] - d.cz);
    d.r = r / d.verts.size;
  }
  // The kept faces' vertices, renumbered; then each drum's new ones.
  const remap = new Int32Array(count).fill(-1);
  let n = 0;
  for (const v of keep) if (remap[v] < 0) remap[v] = n++;
  const total = n + drums.size * sides * 3;
  const out = {};
  for (const name of names) {
    const a = geometry.attributes[name], arr = new a.array.constructor(total * a.itemSize);
    for (let v = 0; v < count; v++) {
      if (remap[v] < 0) continue;
      for (let c = 0; c < a.itemSize; c++) arr[remap[v] * a.itemSize + c] = a.array[v * a.itemSize + c];
    }
    out[name] = arr;
  }
  const idx = keep.map((v) => remap[v]);
  const uv = geometry.attributes.uv?.array;
  let made = 0;
  for (const d of drums.values()) {
    const cx = d.cx, cz = d.cz, f = d.first;
    // The emitter's UVs are the world's (x / 2, z / 2); a part moved by its node keeps that offset.
    const du = uv ? uv[2 * f] - P[3 * f] / 2 : 0, dv = uv ? uv[2 * f + 1] - P[3 * f + 2] / 2 : 0;
    const put = (v, x, y, z, nx, ny, nz) => {
      for (const name of names) {
        const a = geometry.attributes[name], arr = out[name], s = a.itemSize;
        if (name === 'position') { arr[3 * v] = x; arr[3 * v + 1] = y; arr[3 * v + 2] = z; }
        else if (name === 'normal') { arr[3 * v] = nx; arr[3 * v + 1] = ny; arr[3 * v + 2] = nz; }
        else if (name === 'uv') { arr[2 * v] = x / 2 + du; arr[2 * v + 1] = z / 2 + dv; }
        else for (let c = 0; c < s; c++) arr[v * s + c] = a.array[f * s + c];   // confidence and the like: the drum's own
      }
    };
    const foot = n, head = n + sides, lid = n + 2 * sides;
    for (let j = 0; j < sides; j++) {
      // the emitter's own turn: from east toward north, which is toward -z here
      const a = (2 * Math.PI * j) / sides, c = Math.cos(a), s = -Math.sin(a);
      const x = cx + d.r * c, z = cz + d.r * s;
      put(foot + j, x, d.y0, z, c, 0, s);
      put(head + j, x, d.y1, z, c, 0, s);
      put(lid + j, x, d.y1, z, 0, 1, 0);
    }
    for (let j = 0; j < sides; j++) {
      const i = (j + 1) % sides;
      idx.push(foot + j, foot + i, head + i, foot + j, head + i, head + j);   // the wall, seen from outside
    }
    for (let j = 1; j < sides - 1; j++) idx.push(lid, lid + j, lid + j + 1);   // the top, seen from above
    n += sides * 3;
    made += sides * 3 - 2;
  }
  const round = new THREE.BufferGeometry();
  for (const name of names) {
    const a = geometry.attributes[name];
    round.setAttribute(name, new THREE.BufferAttribute(out[name], a.itemSize, a.normalized));
  }
  round.setIndex(new THREE.BufferAttribute(new index.array.constructor(idx), 1));
  let was = 0;
  for (const d of drums.values()) was += d.triangles;
  return { geometry: round, piers: drums.size, triangles: made - was };
}
