// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4303 (People H17): room for near hair to sway by the ears, collar and a worn hat.
 *
 * The strand shader (human-hair.js strandMaterial) moves a card vertex by the layer's motion
 * offset times the square of the way along its strand times its `chiHairFree`. The offset is
 * bounded by the spring's limit (human-hair-dynamics.js), so a vertex can move at most
 * `reach × along²`. Here each vertex's `chiHairFree` is scaled so that this most it can move is
 * no more than its room: its distance, at rest, to the nearest triangle of the body's skin,
 * garments and worn headwear that lies on its open side, less a margin. The shader never moves a
 * card into its own outward normal, so a card moves only within the half-space before it: the
 * scalp under it is not in its way, a collar or ear beside or before it is. A tip lying by the
 * ear or on the collar is held where it lies; one hanging clear keeps its full sway. No new
 * attribute, draw or texture: the existing per-vertex freedom is lowered, once, where the cards
 * are built.
 *
 * Rest pose only: the body's own animation (a turned neck against its collar) is not modelled.
 */
import * as THREE from 'three';
import { restMatrix } from './human-skin.js';
import { SLICE } from './human-build-steps.js';

export const HAIR_ROOM = Object.freeze({ margin_m: .001, cell_m: .02 });
// T-4325 (H40): hairRoomSteps yields after about this many body triangles read, and after this
// many card vertices placed, so a near head's room (up to 80 ms on a cloud machine) is found over
// a few build steps. Where a step ends changes nothing that is found.
export const HAIR_ROOM_SLICE = Object.freeze({ triangles: 16384, vertices: 768 });
const BODY = /^(skin|garment|accessory|headwear)(_|$)/;

/**
 * Lower `free` (Float32Array over vertices [from, to) of `position`/`card`, the cards' metres
 * from `root`) to the room each vertex has. `reach` is the largest offset the spring allows (m).
 * Returns the count of vertices held below full freedom.
 */
export function hairRoom(root, options) {
  const steps = hairRoomSteps(root, options);
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/** T-4325: hairRoom in steps (HAIR_ROOM_SLICE), for a build taken a step at a time (human-hair.js). */
export function* hairRoomSteps(root, { position, normal, card, free, from = 0, to = free.length + from, reach, margin = HAIR_ROOM.margin_m, exclude = null, slice = HAIR_ROOM_SLICE }) {
  if (!(reach > 0) || !root) return 0;
  // The cards' own box, grown by the farthest they can move, bounds the body worth reading.
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = from; i < to; i++) {
    if (!(free[i - from] > 0)) continue;
    for (let k = 0; k < 3; k++) { const x = position[3 * i + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  }
  if (!(lo[0] <= hi[0])) return 0;
  const pad = reach + margin;
  for (let k = 0; k < 3; k++) { lo[k] -= pad; hi[k] += pad; }
  // Body triangles near the cards, in the same metres, bucketed by every cell their box meets.
  const tris = [], boxes = [], cells = new Map(), cell = HAIR_ROOM.cell_m;
  // A small integer per cell (within 10 m of the root, as every figure is) keeps the map's keys fast.
  const key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  const v = new THREE.Vector3(), box = new Float64Array(6), bounds = new THREE.Box3();
  const bodies = [];
  root.traverse(o => { if (o.isSkinnedMesh && o.visible && o !== exclude && BODY.test(o.material?.name ?? '')) bodies.push(o); });
  let read = 0;
  for (const o of bodies) {
    const p = o.geometry?.attributes?.position;
    if (!p) continue;
    const R = restMatrix(o, root), index = o.geometry.index, n = index ? index.count : p.count;
    // A mesh whose whole box misses the cards' (shoes, a skirt) is not read at all.
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const whole = bounds.copy(o.geometry.boundingBox).applyMatrix4(R);
    if (whole.min.x > hi[0] || whole.max.x < lo[0] || whole.min.y > hi[1] || whole.max.y < lo[1] || whole.min.z > hi[2] || whole.max.z < lo[2]) continue;
    // Each vertex once; a triangle is kept where its own box meets the cards'.
    const at = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(R); v.toArray(at, 3 * i); }
    for (let t = 0; t + 2 < n; t += 3) {
      if (++read >= slice.triangles) { read = 0; yield SLICE; }
      const ia = 3 * (index ? index.getX(t) : t), ib = 3 * (index ? index.getX(t + 1) : t + 1), ic = 3 * (index ? index.getX(t + 2) : t + 2);
      let out = false;
      for (let k = 0; k < 3 && !out; k++) {
        box[k] = Math.min(at[ia + k], at[ib + k], at[ic + k]); box[k + 3] = Math.max(at[ia + k], at[ib + k], at[ic + k]);
        out = box[k] > hi[k] || box[k + 3] < lo[k];
      }
      if (out) continue;
      const id = tris.push(new THREE.Triangle(new THREE.Vector3().fromArray(at, ia), new THREE.Vector3().fromArray(at, ib), new THREE.Vector3().fromArray(at, ic))) - 1;
      for (let k = 0; k < 6; k++) boxes.push(box[k]);
      for (let x = Math.floor(box[0] / cell); x <= Math.floor(box[3] / cell); x++)
        for (let y = Math.floor(box[1] / cell); y <= Math.floor(box[4] / cell); y++)
          for (let z = Math.floor(box[2] / cell); z <= Math.floor(box[5] / cell); z++) {
            const k = key(x, y, z); let list = cells.get(k); if (!list) cells.set(k, list = []); list.push(id);
          }
    }
  }
  if (!tris.length) return 0;
  yield SLICE;
  const B = Float64Array.from(boxes);
  const q = new THREE.Vector3(), n = new THREE.Vector3(), stamp = new Int32Array(tris.length).fill(-1);
  let held = 0, placed = 0;
  for (let i = from; i < to; i++) {
    const j = i - from, along = card[4 * i + 1], most = reach * along * along * free[j];
    // A vertex that can move no more than half the margin cannot reach a surface a margin away.
    if (!(most > margin / 2)) continue;
    if (++placed >= slice.vertices) { placed = 0; yield SLICE; }
    q.set(position[3 * i], position[3 * i + 1], position[3 * i + 2]);
    if (normal) n.set(normal[3 * i], normal[3 * i + 1], normal[3 * i + 2]).normalize(); else n.set(0, 0, 0);
    // Only a surface nearer than this vertex can move matters: anything else leaves it free.
    const r = most + margin;
    let room = r;
    for (let x = Math.floor((q.x - r) / cell); x <= Math.floor((q.x + r) / cell); x++)
      for (let y = Math.floor((q.y - r) / cell); y <= Math.floor((q.y + r) / cell); y++)
        for (let z = Math.floor((q.z - r) / cell); z <= Math.floor((q.z + r) / cell); z++) {
          const list = cells.get(key(x, y, z));
          if (!list) continue;
          for (let m = 0; m < list.length; m++) {
            const id = list[m];
            if (stamp[id] === i) continue;
            stamp[id] = i;
            // The triangle's box first: farther than the room found, it cannot be nearer.
            const o = 6 * id;
            const dx = B[o] > q.x ? B[o] - q.x : q.x > B[o + 3] ? q.x - B[o + 3] : 0;
            const dy = B[o + 1] > q.y ? B[o + 1] - q.y : q.y > B[o + 4] ? q.y - B[o + 4] : 0;
            const dz = B[o + 2] > q.z ? B[o + 2] - q.z : q.z > B[o + 5] ? q.z - B[o + 5] : 0;
            if (dx * dx + dy * dy + dz * dz >= room * room) continue;
            room = Math.min(room, openDistance(tris[id], q, n));
          }
        }
    const allowed = Math.max(0, room - margin);
    if (most > allowed) { free[j] *= allowed / most; held++; }
  }
  return held;
}

// The distance from `q` to the part of triangle `t` on the open side of `n` (dot(x - q, n) >= 0):
// the triangle clipped by that plane (a triangle or a quad), then its nearest point. A zero `n`
// keeps the whole triangle.
const clipTri = new THREE.Triangle(), nearest = new THREE.Vector3(), corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const side = (p, q, n) => (p.x - q.x) * n.x + (p.y - q.y) * n.y + (p.z - q.z) * n.z;
function openDistance(t, q, n) {
  const sa = side(t.a, q, n), sb = side(t.b, q, n), sc = side(t.c, q, n);
  if (sa >= 0 && sb >= 0 && sc >= 0) return t.closestPointToPoint(q, nearest).distanceTo(q);
  if (sa < 0 && sb < 0 && sc < 0) return Infinity;
  let k = 0;
  const edge = (p, sp, r, sr) => {
    if (sp >= 0) corners[k++].copy(p);
    if ((sp >= 0) !== (sr >= 0)) corners[k++].copy(p).lerp(r, sp / (sp - sr));
  };
  edge(t.a, sa, t.b, sb); edge(t.b, sb, t.c, sc); edge(t.c, sc, t.a, sa);
  let d = clipTri.set(corners[0], corners[1], corners[2]).closestPointToPoint(q, nearest).distanceTo(q);
  if (k === 4) d = Math.min(d, clipTri.set(corners[0], corners[2], corners[3]).closestPointToPoint(q, nearest).distanceTo(q));
  return d;
}
