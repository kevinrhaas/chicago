// SPDX-License-Identifier: GPL-3.0-or-later
// T-4315 (People H30). Trace a real figure's heel and toe over the scenes' real ground in Node:
// the 1904 Prairie Avenue stoops (doors_1904.json treads and their ways), the 1812 river bank
// (the e1830_natural heightfield), the 1871 raised plank walks (data/context/1871.json walk
// ribbons) and the Pullman groom's staged walk. Every ground query is the renderer's own
// (deck-surface.js, house-floors.js, city-context.js, terrain.js Heightfield); only the drawn
// building's base height is read at its placement rather than off its model's feet.
//
// The CPU skin is the same Three skinning the strip and T-4290 contact sweep use. No cloth
// fitting, no textures and no GPU: a deterministic probe, not a visual or device review.
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const vendor = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), vendor).href, shortCircuit: true };
  return next(spec, ctx);
} });
export const THREE = await import(new URL('three.module.js', vendor));
const { HumanActor } = await import(new URL('js/humans.js', web));
const { GAIT } = await import(new URL('js/human-gait.js', web));
const { Heightfield } = await import(new URL('js/terrain.js', web));
const { figureGroundHeight } = await import(new URL('js/deck-surface.js', web));
const { floorDecks, stairSurface } = await import(new URL('js/house-floors.js', web));
const { createContextFloorIndex } = await import(new URL('js/city-context.js', web));
const { bearingToYaw } = await import(new URL('js/angles.js', web));
hooks.deregister();

const readJSON = rel => JSON.parse(fs.readFileSync(new URL(rel, root), 'utf8'));

/** A scene's terrain as terrain.js answers it: the epoch's heightfield, sampled. */
export function loadTerrain(epoch) {
  const meta = readJSON(`data/terrain/epochs/${epoch}/heightfield.json`);
  const bytes = fs.readFileSync(new URL(`data/terrain/epochs/${epoch}/${meta.bin}`, root));
  const field = new Heightfield().adopt(meta, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  return { epoch, field, surfaceHeight: (e, n) => field.sample(e, n), isWater: () => false };
}

/** The 1904 houses' stoop and porch decks (house-floors.js), each house stood on the terrain at
 *  its placement, filed as the walker's merged decks (stairSurface) as main.js does. */
export function prairieGround(terrain) {
  const doors = readJSON('data/humans/doors_1904.json');
  const rows = [...doors.structures, ...doors.barriers];
  const byId = new Map(rows.map(r => [r.structure, r]));
  const baseOf = id => { const p = byId.get(id)?.placement; return p ? terrain.surfaceHeight(p.local_e, p.local_n) : 0; };
  const matrixOf = id => {
    const p = byId.get(id)?.placement;
    if (!p) return null;
    return new THREE.Matrix4().compose(new THREE.Vector3(p.local_e, baseOf(id), -p.local_n),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, bearingToYaw(p.rotation_deg ?? 0), 0)), new THREE.Vector3(1, 1, 1)).elements;
  };
  const decks = stairSurface(floorDecks(rows, matrixOf));
  return { rows, byId, baseOf, heightAt: (e, n) => figureGroundHeight(terrain, decks, e, n, 0, null) };
}

/** A door's way (derive_doors_scene.py stoop_way) in local E/N, its heights over the house's base. */
export function doorWay(prairie, structure, doorId) {
  const row = prairie.byId.get(structure);
  const door = row.doors.find(d => d.id === doorId);
  const pl = row.placement, th = (pl.rotation_deg ?? 0) * Math.PI / 180, base = prairie.baseOf(structure);
  return door.plan.way.map(([u, v, y]) => ({ e: pl.local_e + u * Math.cos(th) + v * Math.sin(th),
    n: pl.local_n - u * Math.sin(th) + v * Math.cos(th), y: y === null ? null : base + y }));
}

/** 1871: the generator's walk and road ribbons over the prefire terrain (main.js figureGround). */
export function city1871Ground(terrain) {
  const doc = readJSON('data/context/1871.json');
  const floors = createContextFloorIndex(doc.walk_surfaces ?? []);
  return { surfaces: doc.walk_surfaces, heightAt: (e, n) => figureGroundHeight(terrain, [], e, n, 0, floors.heightAt(e, n)) };
}

const SIDES = ['l', 'r'];

/** The shoe's sole points per side: footwear vertices bound to foot/ball within `band` of its lowest at rest. */
function soleVertices(meshes, band = 0.02) {
  const v = new THREE.Vector3(), sides = { l: [], r: [] };
  for (const mesh of meshes) {
    if (!/^footwear(?:__|$)/.test(mesh.material?.name) || !mesh.visible) continue;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    if (!skinIndex || !skinWeight) continue;
    for (let i = 0; i < skinIndex.count; i++) {
      let best = 0, bone;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        if (w > best) { best = w; bone = mesh.skeleton.bones[skinIndex.getComponent(i, k)]?.name; }
      }
      const side = /^(?:foot|ball)_([lr])$/.exec(bone)?.[1];
      if (!side) continue;
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      sides[side].push({ mesh, i, y: v.y });
    }
  }
  for (const s of SIDES) {
    const lo = Math.min(...sides[s].map(p => p.y));
    let list = sides[s].filter(p => p.y <= lo + band);
    if (list.length > 400) { const k = list.length / 400; list = Array.from({ length: 400 }, (_, j) => list[Math.floor(j * k)]); }
    if (list.length < 8) throw Error('too few sole points on ' + s);
    sides[s] = list;
  }
  return sides;
}

/** One frame's support for one foot: the least clearance of its sole over the ground under each point. */
function clearance(points, heightAt, v) {
  let min = Infinity, at = null;
  for (const p of points) {
    p.mesh.getVertexPosition(p.i, v).applyMatrix4(p.mesh.matrixWorld);
    const g = heightAt(v.x, -v.z);
    if (!Number.isFinite(g)) continue;
    const c = v.y - g;
    if (c < min) { min = c; at = [v.x, v.y, v.z]; }
  }
  return { min, at };
}

const phaseOf = (gait, side) => {
  if (!gait || gait.mode !== 'walk' || gait.weight < 0.999) return 'other';
  const c = (gait.phase + (side === 'r' ? 0.5 : 0)) % 1;
  if (gait.run > 0) return c < 0.3 ? 'run_stance' : 'run_swing';
  return c < GAIT.footFlat ? 'impact' : c < GAIT.heelOff ? 'loaded' : c < GAIT.stance ? 'push_off' : 'swing';
};

/**
 * Walk `instance`'s body along `points` ([{ e, n, y|null }]) at `speed` (m/s or null for its
 * own), sampled at `hz`, then stand `standS` seconds. Returns the per-frame trace.
 */
export function traceWalk(gltf, variation, instance, { heightAt, points, speed = null, hz = 60, standS = 1.5, maxS = 60 } = {}) {
  const actor = new HumanActor({ instance: { ...instance, placement: { ...instance.placement, local_e: points[0].e, local_n: points[0].n } }, assets: { release() {} }, heightAt });
  actor.show(actor.build(gltf, 0, variation));
  const camera = new THREE.Vector3();
  const look = () => camera.copy(actor.root.position).add({ x: 3, y: 1.6, z: 3 });
  actor.root.visible = true; actor.inRange = true;
  actor.place();
  look(); actor.update(0, camera);
  actor.root.updateMatrixWorld(true);
  const soles = soleVertices(actor.body.meshes);
  actor.walkPath(points, { speed });
  const v = new THREE.Vector3(), frames = [];
  let standing = 0, t = 0;
  for (let i = 1; i <= maxS * hz; i++) {
    look(); actor.update(1 / hz, camera); t += 1 / hz;
    actor.root.updateMatrixWorld(true);
    const row = { t, e: actor.e, n: actor.n, y: actor.root.position.y, standY: actor.standY ?? null, ground: heightAt(actor.e, actor.n), state: actor.state,
      mode: actor.gait?.snapshot?.().mode ?? null };
    for (const s of SIDES) {
      const c = clearance(soles[s], heightAt, v);
      // Where the least clearance is, from the ankle (m, world): which part of the shoe it is.
      const ankle = actor.body?.scene?.getObjectByName(`foot_${s}`)?.getWorldPosition(new THREE.Vector3());
      row[s] = { phase: phaseOf(actor.gait, s), c: c.min, at: ankle && c.at ? c.at.map((x, k) => +(x - ankle.getComponent(k)).toFixed(3)) : null };
    }
    frames.push(row);
    if (actor.path?.arrived || actor.state !== 'walking') standing += 1 / hz;
    if (standing >= standS) break;
  }
  actor.dispose();
  return { soles: { l: soles.l.length, r: soles.r.length }, frames };
}

const pct = (values, q) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(s.length * q) - 1)];
};

/**
 * Loaded-shoe gaps and penetration (p95 nearest rank, max), stance (impact to toe-off) and swing
 * penetration, the root's largest one-frame move, and (T-4315 round 2) a stander's: the gap and
 * penetration of both shoes once the walk has come to rest (the gait idle) and settled `settleS`.
 */
export function summarize(frames, { settleS = 0.5 } = {}) {
  const loaded = [], stance = [], swing = [], stood = [];
  let idleFrom = null;
  for (const f of frames) {
    if (f.mode === 'idle' && f.state !== 'walking') idleFrom ??= f.t; else idleFrom = null;
    for (const s of SIDES) {
      const { phase, c } = f[s];
      if (!Number.isFinite(c)) continue;
      if (phase === 'loaded') loaded.push(c);
      if (phase === 'loaded' || phase === 'impact' || phase === 'push_off' || phase === 'run_stance') stance.push(c);
      if (phase === 'swing' || phase === 'run_swing') swing.push(c);
      if (idleFrom !== null && f.t - idleFrom >= settleS) stood.push(c);
    }
  }
  let rootStep = 0, rootDrop = 0, at = null;
  for (let i = 1; i < frames.length; i++) {
    const d = frames[i].y - frames[i - 1].y;
    if (Math.abs(d) > rootStep) { rootStep = Math.abs(d); at = frames[i].t; }
    rootDrop = Math.max(rootDrop, -d);
  }
  const gap = loaded.map(c => Math.max(0, c)), pen = loaded.map(c => Math.max(0, -c));
  const mm = x => x === null ? null : Math.round(x * 10000) / 10;
  return {
    loaded_samples: loaded.length,
    loaded_gap_p95_mm: mm(pct(gap, 0.95)), loaded_gap_max_mm: mm(gap.length ? Math.max(...gap) : null),
    loaded_penetration_p95_mm: mm(pct(pen, 0.95)), loaded_penetration_max_mm: mm(pen.length ? Math.max(...pen) : null),
    stance_penetration_max_mm: mm(stance.length ? Math.max(0, ...stance.map(c => -c)) : null),
    swing_penetration_max_mm: mm(swing.length ? Math.max(0, ...swing.map(c => -c)) : null),
    root_frame_step_max_mm: mm(rootStep), root_frame_drop_max_mm: mm(rootDrop), root_frame_step_at_s: at === null ? null : Math.round(at * 1000) / 1000,
    stand_samples: stood.length,
    stand_gap_max_mm: mm(stood.length ? Math.max(0, ...stood) : null), stand_penetration_max_mm: mm(stood.length ? Math.max(0, ...stood.map(c => -c)) : null),
  };
}

/**
 * T-4315 (round 2): a hand standing on a deck under way, as fleet-helm.js stands him: each frame
 * his spot on the deck (`deckAt(t)`: the deck's world matrix, heaving and heeled) gives his e, n,
 * standY and heading, the deck's move since the last frame is handed to him (humans.js carry),
 * and his ground query (`heightAt`) is the river bed under the hull, not the deck (his deck's
 * plane is handed on as fleet-helm.js hands it: actor.deck, the hull's matrix). Returns each
 * frame's least clearance of each shoe over the deck itself, whether the gait stepped, and how
 * far a foot drifted over the deck.
 */
export function traceDeck(gltf, variation, instance, { heightAt, deckAt, spot, hz = 60, seconds = 8, from = 1.2 } = {}) {
  const deck = new THREE.Matrix4(), was = new THREE.Matrix4(), inv = new THREE.Matrix4(), moved = new THREE.Matrix4();
  const at = new THREE.Vector3(), camera = new THREE.Vector3();
  const pose = (t) => {
    deckAt(t, deck);
    at.copy(spot).applyMatrix4(deck);
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(deck);
    return { e: at.x, n: -at.z, y: at.y, heading: (Math.atan2(fwd.x, -fwd.z) * 180 / Math.PI + 360) % 360 };
  };
  const p0 = pose(0);
  const actor = new HumanActor({ instance: { ...instance, placement: { ...instance.placement, local_e: p0.e, local_n: p0.n, heading_deg: p0.heading } }, assets: { release() {} }, heightAt });
  actor.show(actor.build(gltf, 0, variation));
  actor.root.visible = true; actor.inRange = true;
  const put = (p) => { actor.e = p.e; actor.n = p.n; actor.standY = p.y; actor.heading = p.heading; actor.deck = deck; actor.place(); };
  actor.stepped = null;   // stood on her deck from the first frame, not eased up to it from the bed
  put(p0); camera.copy(actor.root.position).add({ x: 3, y: 1.6, z: 3 }); actor.update(0, camera);
  actor.root.updateMatrixWorld(true);
  const soles = soleVertices(actor.body.meshes);
  const v = new THREE.Vector3(), frames = [];
  let steps = 0, drift = 0, foot0 = null;
  for (let i = 1; i <= seconds * hz; i++) {
    const t = i / hz;
    was.copy(deck);
    const p = pose(t);
    put(p);
    actor.carry(moved.copy(deck).multiply(inv.copy(was).invert()));
    camera.copy(actor.root.position).add({ x: 3, y: 1.6, z: 3 });
    actor.update(1 / hz, camera); actor.place();
    actor.root.updateMatrixWorld(true);
    if (t < from) continue;
    inv.copy(deck).invert();
    const row = { t, mode: actor.gait?.snapshot?.().mode ?? null };
    for (const s of SIDES) {
      let min = Infinity;
      for (const q of soles[s]) {
        q.mesh.getVertexPosition(q.i, v).applyMatrix4(q.mesh.matrixWorld).applyMatrix4(inv);
        min = Math.min(min, v.y - spot.y);   // over the deck's own floor (level in her frame)
      }
      row[s] = min;
    }
    if (row.mode && row.mode !== 'idle') steps++;
    const fl = actor.body.scene.getObjectByName('foot_l').getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    foot0 ??= fl.clone(); drift = Math.max(drift, fl.distanceTo(foot0));
    frames.push(row);
  }
  actor.dispose();
  const c = frames.flatMap(f => [f.l, f.r]);
  const mm = x => Math.round(x * 10000) / 10;
  return { frames, steps, drift_mm: mm(drift), gap_max_mm: mm(Math.max(0, ...c)), penetration_max_mm: mm(Math.max(0, ...c.map(x => -x))) };
}

/** Lines across a heightfield's steepest ground near (e, n), within `radius`, no steeper than `maxGrade`. */
export function steepestLine(terrain, e0, n0, { radius = 60, length = 12, maxGrade = 0.2, step = 2 } = {}) {
  let best = null;
  for (let e = e0 - radius; e <= e0 + radius; e += step) for (let n = n0 - radius; n <= n0 + radius; n += step) {
    for (let k = 0; k < 8; k++) {
      const th = k * Math.PI / 8, de = Math.cos(th) * length / 2, dn = Math.sin(th) * length / 2;
      const a = terrain.surfaceHeight(e - de, n - dn), b = terrain.surfaceHeight(e + de, n + dn);
      // even along its length: no hidden step in the middle
      const m = terrain.surfaceHeight(e, n), grade = Math.abs(b - a) / length;
      if (grade > maxGrade || Math.abs(m - (a + b) / 2) > 0.05 * length * grade + 0.02) continue;
      if (!best || grade > best.grade) best = { grade, a: { e: e - de, n: n - dn }, b: { e: e + de, n: n + dn } };
    }
  }
  return best;
}

/** The highest walk edge (walk ribbon top over the ground beside it) within `radius` of (e, n), and a line across it. */
export function plankEdge(city, e0, n0, { radius = 150, maxRise = 0.6 } = {}) {
  let best = null;
  for (const s of city.surfaces) {
    if (s.kind !== 'walk' || s.y1 != null) continue;
    const de = s.b[0] - s.a[0], dn = s.b[1] - s.a[1], L = Math.hypot(de, dn);
    if (L < 4) continue;
    const ue = de / L, un = dn / L, me = (s.a[0] + s.b[0]) / 2, mn = (s.a[1] + s.b[1]) / 2;
    if (Math.hypot(me - e0, mn - n0) > radius) continue;
    for (const side of [-1, 1]) {
      const off = side * (s.width_m / 2 + 0.3);
      const out = city.heightAt(me - un * off, mn + ue * off), on = city.heightAt(me, mn);
      const rise = on - out;
      if (!(rise > 0) || rise > maxRise) continue;
      if (!best || rise > best.rise) {
        const far = side * (s.width_m / 2 + 3);
        best = { id: s.id, rise, width: s.width_m, points: [{ e: me - un * far, n: mn + ue * far, y: null }, { e: me, n: mn, y: null },
          { e: me + ue * Math.min(4, L / 2 - 0.5), n: mn + un * Math.min(4, L / 2 - 0.5), y: null }] };
      }
    }
  }
  return best;
}
