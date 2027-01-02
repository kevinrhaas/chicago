// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * stock-yards-herds-1893.js — cattle and hogs standing in the pens of the Union Stock Yards (T-4935).
 *
 * The pens, and how many head each holds, come from the place record (`pens` in
 * data/city_places_1893/union_stock_yards_1893.json). The bodies are the 1871 town's own short-horn
 * cow and pig (town-animals-1871.js), moved by the same rig, with a lighter lofted steer for the
 * distance. The nearest animals wear the best body; the farthest past a count are left out, so a
 * phone draws about a hundred. Where each one stands and its coat are reconstructions. There is no
 * sheep's body to borrow, so the sheep pens stand empty (L-1893-districts-fabric-4935).
 */
import * as THREE from 'three';
import { MODE, SHAPES, shapeGeometry, shapeMaterial, shapeRig, KINDS } from './town-animals-1871.js';
import { placed } from './city-places-1893.js';

const HOOF = [.11, .09, .08, 1], HORN = [.8, .74, .6, 1];
const leg = (x, z, top) => [[x, top, z, .12, 0], [x, .42, z, .055, .5], [x, 0, z, .05, 1, HOOF]];
/** A steer for the distance: the cow's own measures on few rings. */
export const STEER_FAR = Object.freeze({
  kind: 'steer', exp: 2.3,
  body: [[-1, 1.1, .1, .1, .12], [-.9, 1.02, .24, .24, .28], [-.2, .96, .31, .31, .36], [.42, .98, .25, .33, .36], [.62, 1.04, .16, .24, .24]],
  head: [[.55, 1.04, .15, .22, .22, 0], [.95, 1.2, .1, .13, .15, .7], [1.12, 1.13, .11, .11, .14, 1], [1.42, .92, .06, .06, .07, 1]],
  legs: [leg(.17, .42, .8), leg(-.17, .42, .8), leg(.18, -.82, .85), leg(-.18, -.82, .85)],
  knees: [.34, .34, .42, .42],
  tail: [[0, 1.2, -.97, .03, 0], [0, .55, -1.04, .03, 1]],
  extras: [[1], [-1]].map(([k]) => ({ part: 1, pts: [[k * .08, 1.29, .99, .024, 1, HORN], [k * .25, 1.33, 1.04, .012, 1, HORN]] })),
  neck: [0, .95, .5], tailRoot: [0, 1.2, -.97],
  gait: { cycle_m: 1.55, swing: .32, flex: .55 }, graze: { depth: .5, rate: .09 }, lieDrop: .47, sit: null, length: 2.45,
});
const lin = (c) => c.map((v) => v ** 2.2);
const COATS = {
  cattle: [[[.5, .23, .11], [.88, .85, .78], 1.6], [[.46, .21, .1], [.46, .21, .1], 0], [[.58, .45, .38], [.78, .72, .66], 1.5], [[.84, .8, .72], [.5, .24, .12], 1.4],
    [[.14, .11, .09], [.14, .11, .09], 0], [[.6, .42, .24], [.6, .42, .24], 0], [[.36, .2, .12], [.8, .76, .7], 1.35]],
  hogs: [[[.84, .7, .63], [.84, .7, .63], 0], [[.1, .09, .09], [.8, .74, .7], 3.5], [[.8, .68, .6], [.14, .12, .11], 1.6], [[.55, .36, .24], [.55, .36, .24], 0]],
};
for (const list of Object.values(COATS)) for (const c of list) { c[0] = lin(c[0]); c[1] = lin(c[1]); }
/** Most animals drawn at each body, nearest first. */
export const HERD_CAPS = Object.freeze({
  full: { cattle: [4, 26, 1000], hogs: [10, 340] },
  light: { cattle: [0, 7, 110], hogs: [0, 36] },
});

const noise = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/** Every animal of a place's pens: metres east and north, compass yaw, size, coat. */
export function standing(place) {
  const out = { cattle: [], hogs: [] }, turn = (place.deg ?? 0) * Math.PI / 180;
  for (const [i, pen] of (place.pens ?? []).entries()) {
    if (!out[pen.kind] || !pen.count) continue;
    const u = pen.ring.map((p) => p[0]), v = pen.ring.map((p) => p[1]), edge = pen.kind === 'hogs' ? 0.8 : 1.5;
    const u0 = Math.min(...u) + edge, v0 = Math.min(...v) + edge, w = Math.max(...u) - edge - u0, d = Math.max(...v) - edge - v0;
    if (w <= 0 || d <= 0) continue;
    // an uneven grid keeps bodies apart; spare cells leave gaps in the herd
    const cell = Math.sqrt(w * d / (pen.count * 1.25)), cols = Math.max(1, Math.round(w / cell)), rows = Math.max(1, Math.ceil(pen.count * 1.15 / cols));
    const face = noise(i, 3) * 6.28;
    for (let k = 0, left = pen.count; k < cols * rows && left > 0; k++) {
      if (cols * rows - k > left && noise(i + k, 7) < 0.13) continue;
      left--;
      const [e, n] = placed(place, [u0 + (k % cols + 0.3 + 0.4 * noise(i, k)) * w / cols, v0 + (Math.floor(k / cols) + 0.3 + 0.4 * noise(k, i)) * d / rows]);
      const s = noise(i * 7 + k, 11), list = COATS[pen.kind];
      out[pen.kind].push({ e, n, yaw: -turn + face + (noise(k, i * 3) - 0.5) * 1.6 + (noise(k * 5, i) > 0.7 ? Math.PI : 0), size: pen.kind === 'hogs' ? 0.72 + s * 0.24 : 0.92 + s * 0.18,
        seed: s, coat: list[Math.floor(noise(k * 3, i * 5) * list.length)], lie: noise(k * 11, i) < (pen.kind === 'hogs' ? 0.3 : 0.1) });
    }
  }
  return out;
}

export function createStockYardHerds(place, ground, confidence, detail) {
  const caps = HERD_CAPS[detail === 'light' ? 'light' : 'full'], all = standing(place), shared = { time: { value: 0 } }, pieces = [], flocks = [];
  const bodies = {
    cattle: [[SHAPES.cow, 'near', 'cow'], [SHAPES.cow, 'far', 'cow'], [STEER_FAR, 'far', 'steer']],
    hogs: [[SHAPES.pig, 'near', 'pig'], [SHAPES.pig, 'far', 'pig']],
  };
  const base = (e, n) => place.grade_m ?? ground(e, n);
  for (const kind of ['cattle', 'hogs']) {
    const rows = all[kind], tiers = [];
    for (const [j, [S, level, name]] of bodies[kind].entries()) {
      const count = Math.min(rows.length, caps[kind][j]);
      if (!count) { tiers.push(null); continue; }
      const geometry = shapeGeometry(S, level, name), add = (key, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(key, a); return a; };
      const material = shapeMaterial({ S, R: shapeRig(S, Math.max(0, KINDS.indexOf(name))), kind: name, pattern: kind === 'hogs' ? [0, .13, .86, 4] : [0, -1, 99, 3.2] }, level, shared);
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      Object.assign(mesh, { name: `context:fair:stock-yards:${kind}-figures-${j}`, frustumCulled: false, receiveShadow: true, castShadow: j === 0 || (j === 1 && detail !== 'light') });
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      tiers.push({ mesh, count, anim: add('aAnim', 4), coat: add('aCoat', 4), tint: add('aBase', 3) });
      pieces.push({ piece: mesh, pick: place, triangles: (geometry.index ?? geometry.attributes.position).count / 3 * count });
    }
    if (rows.length) flocks.push({ rows, tiers });
  }
  const one = new THREE.Object3D();
  let at = null;
  function deal(e, n) {
    at = [e, n];
    for (const { rows, tiers } of flocks) {
      for (const r of rows) r.d = (r.e - e) ** 2 + (r.n - n) ** 2;
      rows.sort((a, b) => a.d - b.d);
      let k = 0;
      for (const t of tiers) {
        if (!t) continue;
        let i = 0;
        for (; i < t.count && k < rows.length; i++, k++) {
          const r = rows[k];
          one.position.set(r.e, r.y ??= base(r.e, r.n), -r.n); one.rotation.set(0, Math.PI - r.yaw, 0); one.scale.setScalar(r.size); one.updateMatrix();
          t.mesh.setMatrixAt(i, one.matrix);
          t.anim.setXYZW(i, r.seed, r.lie ? MODE.lie : MODE.stand, 0, 1);
          t.coat.setXYZW(i, ...r.coat[1], r.coat[2]); t.tint.setXYZ(i, ...r.coat[0]);
        }
        t.mesh.count = i;
        for (const a of [t.mesh.instanceMatrix, t.anim, t.coat, t.tint]) a.needsUpdate = true;
      }
    }
  }
  deal(...placed(place, [-150, 30]));
  for (const { piece } of pieces) piece.onBeforeRender = (renderer, scene, camera) => {
    if (!camera.isPerspectiveCamera || renderer.getRenderTarget?.()?.isWebGLCubeRenderTarget) return;
    shared.time.value = performance.now() / 1000;
    const e = camera.position.x, n = -camera.position.z;
    if (Math.hypot(e - at[0], n - at[1]) > 5) deal(e, n);
  };
  return { pieces };
}
