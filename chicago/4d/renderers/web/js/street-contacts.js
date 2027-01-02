// SPDX-License-Identifier: GPL-3.0-or-later
// Where hooves come down and wheels roll, for the dust (street-dust.js) and the
// puddle spray (wet-carriage-1904.js). One reading of the bones and hubs the
// town has already posed, so neither effect keeps a gait or a clock of its own.
//
// A hoof on the ground stands still while the horse goes on over it. So a hoof
// that was overtaking the horse and now is not has just come down. That holds
// at every gait, for every horse, on the delivered clips and the slowed ones.

const WHEELS = ['rear_left', 'rear_right', 'front_left', 'front_right'].map(k => 'vehicle_wheel_' + k);
/** Above this share of the horse's own pace a hoof is in the air, below the other it is down. */
export const SWING = .9, STANCE = .35;
/** A longer frame or a longer step than these is a jump, not a movement. */
export const GAP_S = .125, JUMP_M = 1.6;

const NONE = [];
const parts = new WeakMap();
/** The hoof bones, wheel hubs and travelling body under one mover's root, found once. A town
 *  team's root stays at the origin and its wagon goes about inside it (teamster-assembly). */
export function contactParts(root) {
  let found = parts.get(root);
  if (found) return found;
  found = { hooves: [], hubs: [], body: root.getObjectByName('vehicle_root') ?? root };
  root.traverse(node => { if (node.isBone && /_hoof$/.test(node.name)) found.hooves.push(node); });
  const hubs = WHEELS.map(name => root.getObjectByName(name));
  if (hubs.every(Boolean)) found.hubs = hubs;
  if (found.hooves.length) parts.set(root, found); // a team still loading is asked again
  return found;
}

/**
 * @param {object} o
 * @param {(m:object, x:number, z:number, yaw:number, speed:number, y:number) => void} o.hoof
 * @param {(m:object, x:number, z:number, yaw:number, speed:number, side:number, step:number, y:number) => void} o.wheel
 *   every `wheelStep_m` of road a wheel has rolled
 *
 * A mover is { id, root, hubs?, horses? } (three objects, posed this frame; `horses` where
 * they stand beside the root, each { root }) or { id, at:[[x, z, side], ...], x, z, yaw } for
 * a vehicle with no nodes of its own.
 */
export function createStreetContacts({ hoof, wheel, wheelStep_m = .085, cap = 4 }) {
  const tracks = new Map();
  let frame = 0;
  const near = []; // { m, d }, reused
  for (let i = 0; i < cap; i++) near.push({ m:null, d:0 });
  const reset = () => tracks.clear();
  const place = m => m.root ? (m.horses ? m.root : contactParts(m.root).body).matrixWorld.elements : null;

  /** After this frame's poses. `movers` in any order; the nearest `cap` within `reach_m` are read. */
  function sync(dt, eye, movers, reach_m) {
    frame++;
    if (!(dt > 0) || dt > GAP_S) { reset(); return 0; }
    let n = 0;
    for (const m of movers) {
      if (!m || (m.root && !m.root.visible)) continue;
      const e = place(m), x = e ? e[12] : m.x, z = e ? e[14] : m.z;
      const d = Math.hypot(x - eye.x, z - eye.z);
      if (!(d < reach_m)) continue;
      let i = n < cap ? n++ : cap;
      while (i > 0 && near[i-1].d > d) { if (i < cap) { near[i].m = near[i-1].m; near[i].d = near[i-1].d; } i--; }
      if (i < cap) { near[i].m = m; near[i].d = d; }
    }
    for (let k = 0; k < n; k++) read(near[k].m, dt);
    for (let k = 0; k < cap; k++) near[k].m = null;
    for (const [id, t] of tracks) if (t.frame !== frame) tracks.delete(id);
    return n;
  }

  function read(m, dt) {
    const e = place(m), x = e ? e[12] : m.x, z = e ? e[14] : m.z;
    const found = m.root && !m.horses ? contactParts(m.root) : null;
    if (m.horses && m.counted !== m.horses.length) { // its team is led in after it
      m.counted = m.horses.length; m.hooves = m.horses.flatMap(h => contactParts(h.root).hooves);
    }
    const hooves = m.hooves ?? found?.hooves ?? NONE, hubs = m.at ?? m.hubs ?? found?.hubs ?? NONE;
    let t = tracks.get(m.id);
    if (!t || t.root !== m.root || t.feet.length !== hooves.length || t.wheels.length !== hubs.length) {
      t = { root:m.root, x, z, feet:hooves.map(() => ({ x:NaN, z:NaN, up:false })), wheels:hubs.map(() => ({ x:NaN, z:NaN })) };
      tracks.set(m.id, t);
    }
    t.frame = frame;
    const gone = Math.hypot(x - t.x, z - t.z), jump = gone > JUMP_M;
    const yaw = e ? Math.atan2(e[8], e[10]) : m.yaw, back = (x - t.x)*Math.sin(yaw) + (z - t.z)*Math.cos(yaw) < 0;
    t.x = x; t.z = z;
    const speed = jump ? 0 : gone / dt;
    for (let i = 0; i < hooves.length; i++) {
      const f = t.feet[i], h = hooves[i].matrixWorld.elements, step = Math.hypot(h[12] - f.x, h[14] - f.z);
      f.x = h[12]; f.z = h[14];
      if (jump || !(speed > .2) || !(step < JUMP_M)) { f.up = false; continue; }
      if (step > SWING*gone) f.up = true;
      else if (f.up && step < STANCE*gone) { f.up = false; hoof(m, f.x, f.z, yaw, speed, h[13]); }
    }
    for (let i = 0; i < hubs.length; i++) {
      const w = t.wheels[i], h = hubs[i], node = h.matrixWorld?.elements;
      const wx = node ? node[12] : h[0], wz = node ? node[14] : h[1];
      const d = Math.hypot(wx - w.x, wz - w.z);
      if (d < wheelStep_m) continue;
      w.x = wx; w.z = wz;
      const side = node ? (i % 2 ? -1 : 1) : h[2];
      if (!jump && d < JUMP_M && speed > .2) wheel(m, wx, wz, back ? yaw + Math.PI : yaw, speed, back ? -side : side, d, node ? node[13] : m.y);
    }
  }
  return { sync, reset, get tracked() { return tracks.size; } };
}
