// SPDX-License-Identifier: GPL-3.0-or-later
// Shared by the renderer and the cloth worker. Keep this independent of the town and GPU.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createHumanGait } from './human-gait.js';
import { createHumanSkirtSteps } from './human-skirt.js';
import { POSTURES } from './human-life.js';

/**
 * T-3553: a body's cloth slots a person's own colours reach in the middle tier (largest first),
 * and how many of them the card's mask carries (one RGBA mask: four).
 */
export const CROWD_SLOTS = 12;
export const CARD_SLOTS = 4;
/** Frames of the walk clip in the animation texture (the idle is one more). */
export const WALK_FRAMES = 8;
/** The clustering cell a shared body is merged on, metres, by detail. */
// On a full Lake Street, all 160 shared bodies together took ~194k of 5.3M triangles.
// Spend more of that frame on their silhouettes (also the source of the baked cards).
// A 7 cm cell could merge most of a face or a lower arm. Light keeps its original mesh.
export const CLUSTER_M = Object.freeze({ full: 0.045, balanced: 0.065, light: 0.1 });
/** An inner layer's point this near an outer layer's kept point is merged into it (m). */
export const MERGE_M = 0.035;
/** Each layer stands this much further out than the one under it (m, along its normal), so
 *  a body or shirt merged coarsely never shows through the coat over it at a distance. */
export const LAYER_LIFT_M = 0.004;
/** Default walking pace and fallback stride for clips with no contract rig or distance. */
export const PACE_M_S = 1.25;
export const STRIDE_M = 1.45;
/**
 * T-3816: THE RUN. A body made for a running crowd (the fire night's) carries RUN_FRAMES more
 * frames after the idle: its walk clip driven by the gait layer's run (human-gait.js, the
 * measured running of Fukuchi et al. 2017) at RUN_M_S on the spot, one stride. A far person
 * going faster than RUN_FROM_M_S plays those, at the stride the run took; slower, the walk.
 */
export const RUN_FRAMES = 8;
export const RUN_M_S = 3.4;
/**
 * T-4319 (H34): THE SEAT. A body made with `seat` carries one more frame after the run (or the idle):
 * the idle posed as a whole figure sits up on a bench or chair (human-life.js POSTURES `bench`, its
 * legs and lean), its hip joint SEAT_HIP_M over the body's origin, so a far person placed where their
 * whole figure stands (its `standY`, the seat's reference) sits on that seat instead of a standing
 * body sunk into it. Full only (crowd.js): the phones' details keep the bytes they had.
 */
export const SEAT_POSTURE = 'bench';
export const SEAT_HIP_M = 0.12;

/**
 * T-4317 (T-3553 P6, "a set-down basket still shows in the crowd"): a thing carried in the hand,
 * not worn on the body (the 1904 market basket and the cloth over it). A dress may set it down
 * (`hide`); the whole figure then draws none of it (human-looks.js dressCloth) and holds nothing
 * (humans.js), so the shared body must be able to leave it out too. It keeps its own points in the
 * merge (nothing is folded into it, it is folded into nothing), so leaving it out leaves no hole in
 * the skirt beside it or the hand round its handle, and its slot says `carried`.
 */
export const CARRIED_PIECE = /^accessory__\w*basket/;

const DRAW_ORDER = [/garment_outer/, /headwear/, /garment_upper/, /^accessory/, /garment_lower/, /footwear/, /^hair/, /^skin/];
const layerLift = (entry) => (DRAW_ORDER.length - entry.priority) * LAYER_LIFT_M;
const priorityOf = (name) => { const i = DRAW_ORDER.findIndex((re) => re.test(name ?? '')); return i < 0 ? 4 : i; };
const regionOf = (name) => (/^skin/.test(name ?? '') ? 1 : /^hair/.test(name ?? '') ? 2 : 0);

function pieces(root) {
  const meshes = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position || o.visible === false) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.visible === false || /eyes__|_eyes_/.test(`${m.name} ${o.name}`)) return;
    meshes.push({ mesh: o, material: m, priority: priorityOf(m.name), region: regionOf(m.name), carried: CARRIED_PIECE.test(m.name ?? '') });
  });
  meshes.sort((a, b) => a.priority - b.priority);
  return meshes;
}

/**
 * ONE SHARED BODY. `gltf` is an asset's LOD3 figure. Its meshes are posed by its own clips, merged
 * into one, and clustered on a CLUSTER_M grid (outer garment first, so the cloth over a body is
 * what a merged point wears); each kept point's place is then read in WALK_FRAMES frames of the
 * walk and one of the idle, into an animation texture (half floats, RGBA). Colour is each source
 * material's colour times its picture's average (`measured`); region marks skin and hair, which
 * a person's own looks tint.
 * `run` (T-3816) adds RUN_FRAMES frames of a run after the idle (`runFrames`, `runStride` m a
 * cycle), where the body is on the contract skeleton the gait layer drives; else none.
 * walkStride is the distance in metres baked into a cycle at unit scale.
 * Returns { geometry, vat: DataTexture, reps, height, walkSeconds, walkStride, runFrames, runStride } or null.
 */
export function buildCrowdBody(gltf, options) {
  const steps = crowdBodySteps(gltf, options);
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}

// T-4325. Only the private clone is posed. Leave it off the scene until
// every walk, idle and run sample and all garment slots are complete.
export function* crowdBodySteps(gltf, { cell = CLUSTER_M.full, measured = new Map(), run = false, seat = false, capture = null, heads = 0 } = {}) {
  if (!gltf?.scene) return null;
  const root = cloneSkinned(gltf.scene);
  yield;
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1);
  const clips = gltf.animations ?? [];
  const walk = clips.find((c) => c.name === 'walk') ?? null;
  const idle = clips.find((c) => c.name === 'idle') ?? clips.find((c) => /^idle/.test(c.name)) ?? null;
  const mixer = new THREE.AnimationMixer(root);
  const meshes = pieces(root);
  if (!meshes.length) return null;
  const v = new THREE.Vector3();
  const pose = (clip, t) => {
    mixer.stopAllAction();
    if (clip) { const a = mixer.clipAction(clip); a.play(); mixer.setTime(t); }
    root.updateMatrixWorld(true);
    for (const { mesh } of meshes) if (mesh.isSkinnedMesh) mesh.skeleton.update();
  };
  const placeOf = (entry, i, target) => entry.mesh.getVertexPosition(i, target).applyMatrix4(entry.mesh.matrixWorld);
  // Cluster at rest (the idle's first frame).
  pose(idle, 0);
  // T-4319: the rest pose's bones as they are now, for the seat (the walk's and run's gait layers
  // write bones the idle clip may not hold, so the seat starts from this, not from the run).
  const restBones = seat ? [] : null;
  if (restBones) root.traverse((o) => { if (o.isBone) restBones.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
  // T-4319: the hip joint's height standing, for a seated person drawn standing (no seat frame).
  const hipBone = root.getObjectByName('thigh_l');
  const hipY = hipBone?.isBone ? hipBone.getWorldPosition(v).y : null;
  yield;
  // A point of an inner layer (the body under a coat, a shirt under a waistcoat) within a cell
  // of a point an outer layer already keeps is merged INTO that outer point, so the inner
  // layer's triangles fold away under the outer and never show through it at a cell's edge.
  // A coarse cell can weld a nose or chin to hair or a hat. Subdivide just
  // the head, starting at the neck of this particular rig in its idle pose.
  // Keep separate grids so unlike cell coordinates can never collide.
  // T-4607: `heads` gives Light a head grid of its own where a scene asks (1933: hat, face and collar were one hood).
  const headCell = cell === CLUSTER_M.full ? 0.012 : cell === CLUSTER_M.balanced ? 0.022 : heads;
  const head = headCell ? root.getObjectByName('head') : null;
  const neckY = head?.isBone ? head.getWorldPosition(v).y - 0.055 : Infinity;
  const bodyCells = new Map(), headCells = new Map(), carriedCells = new Map(), carriedHead = new Map();
  const reps = [];          // [{ entry, index }]
  const repPos = [];        // x, y, z of each kept point
  const repOf = meshes.map(({ mesh }) => new Int32Array(mesh.geometry.attributes.position.count).fill(-1));
  // Pack ordinary signed cell coordinates into an exact integer. Odd
  // scales and out-of-range coordinates retain their original string keys.
  const cellKey = (x, y, z) => Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 32768
    ? (x * 65536 + y) * 65536 + z : `${x},${y},${z}`;
  // What lies under each outer layer (the material, or skin or hair, folded into it most): a
  // piece a person does not wear today is drawn in what it covers (`dressSlots`).
  const under = new Map();          // material name -> Map(inner key -> points)
  const innerKey = (entry) => (entry.region === 1 ? '#skin' : entry.region === 2 ? '#hair' : entry.material.name ?? '');
  for (const [k, entry] of meshes.entries()) {
    const n = entry.mesh.geometry.attributes.position.count;
    for (let i = 0; i < n; i++) {
      if ((i & 127) === 0) yield;
      placeOf(entry, i, v);
      const fine = v.y >= neckY;
      const cells = fine ? headCells : bodyCells, size = fine ? headCell : cell;
      const cx = Math.floor(v.x / size), cy = Math.floor(v.y / size), cz = Math.floor(v.z / size);
      const merge = fine ? headCell * 0.6 : MERGE_M;
      let best = -1, bestD = merge * merge;
      if (entry.priority > meshes[0].priority && !entry.carried) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const r = cells.get(cellKey(cx + dx, cy + dy, cz + dz));
        if (r === undefined || reps[r].entry.priority >= entry.priority || reps[r].entry.carried) continue;
        const ex = repPos[r * 3] - v.x, ey = repPos[r * 3 + 1] - v.y, ez = repPos[r * 3 + 2] - v.z;
        const dd = ex * ex + ey * ey + ez * ez;
        if (dd < bestD) { bestD = dd; best = r; }
      }
      if (best < 0) {
        // A carried piece clusters on a grid of its own (and the rest on theirs): a cell shared
        // with the skirt or the hand would weld the two.
        const own = entry.carried ? (fine ? carriedHead : carriedCells) : cells;
        const key = cellKey(cx, cy, cz);
        best = own.get(key) ?? -1;
        if (best < 0) { best = reps.length; reps.push({ entry, index: i }); repPos.push(v.x, v.y, v.z); own.set(key, best); }
      }
      const outer = reps[best].entry;
      if (outer.material !== entry.material && outer.region === 0) {
        const name = outer.material.name ?? '';
        let m = under.get(name);
        if (!m) under.set(name, m = new Map());
        const ik = innerKey(entry);
        m.set(ik, (m.get(ik) ?? 0) + 1);
      }
      repOf[k][i] = best;
    }
  }
  const tris = [], seen = new Set();
  for (const [k, { mesh }] of meshes.entries()) {
    const idx = mesh.geometry.index;
    const n = idx ? idx.count : mesh.geometry.attributes.position.count;
    for (let t = 0; t + 2 < n; t += 3) {
      if (t % 1152 === 0) yield;
      const a = repOf[k][idx ? idx.getX(t) : t], b = repOf[k][idx ? idx.getX(t + 1) : t + 1], c = repOf[k][idx ? idx.getX(t + 2) : t + 2];
      if (a === b || b === c || a === c) continue;
      // Unordered triangle, exactly representable with three 17-bit indices.
      const lo = Math.min(a, b, c), hi = Math.max(a, b, c), mid = a + b + c - lo - hi;
      const key = hi < 131072 ? (lo * 131072 + mid) * 131072 + hi : [lo, mid, hi].join(',');
      if (seen.has(key)) continue;
      seen.add(key); tris.push(a, b, c);
    }
  }
  yield;
  const count = reps.length;
  const skirt = meshes.some(({ mesh, material }) => /skirt|dress|gown/i.test(`${material.name} ${mesh.name}`));
  const makeGait = (id, age) => {
    if (!walk) return null;
    try {
      // T-4316: one walk baked for every body of this kind, so the population's step, not a person's.
      const gait = createHumanGait({ id, scene: root, profile: { sex: skirt ? 'female' : 'male', age, skirt }, ownStep: false });
      return gait?.bound ? gait : null;
    } catch { return null; } // A non-contract skeleton still draws its own clip.
  };
  // The rig ages follow test_human_gait.mjs so a toddler gets child proportions.
  const asset = root.userData.chicago4d_human?.asset_id ?? '';
  const age = /toddler/.test(asset) ? 3 : /^(child_|potawatomi_(boy|girl)_)/.test(asset) ? 8 : 32;
  // T-3816: preserve the independent run bake, including its initial gait state.
  const gait = run && makeGait('crowd-run', age);
  const runFrames = gait ? RUN_FRAMES : 0;
  // T-4319: the seat, one frame after the run (or the idle), where the rig has legs to fold.
  const seatFrame = seat && seatable(root) ? WALK_FRAMES + 1 + runFrames : -1;
  const frames = WALK_FRAMES + 1 + runFrames + (seatFrame >= 0 ? 1 : 0);
  const vatW = Math.min(count * frames, 2048);
  const vatH = Math.ceil((count * frames) / vatW);
  const data = new Uint16Array(vatW * vatH * 4);
  const rest = new Float32Array(count * 3);
  // T-4361. The close bundle rests on upperarm_r. Record that joint alongside the
  // poses already baked for the shared body, before the private clone goes away.
  const shoulder = root.getObjectByName('upperarm_r');
  const shoulderFrames = shoulder?.isBone ? new Float32Array(frames * 3) : null;
  // T-4367. Remember the back of each shoe in the same samples as the
  // walk. A middle body shares its gait, but not the step it is standing on.
  const heels = new Float32Array(WALK_FRAMES * 2).fill(Infinity);
  // T-4393. The shader's outward layer offset points down at the sole.
  // Raise every layer together in the animation texture so skin stays
  // covered. Taper up the shin and leave the rest normals unchanged.
  const footwear = meshes.find(({ material }) => material.name?.startsWith('footwear'));
  const stand = new Float32Array(count);
  if (footwear) {
    const sole = layerLift(footwear);
    for (let r = 0; r < count; r++) {
      stand[r] = sole * (1 - THREE.MathUtils.smoothstep(repPos[r * 3 + 1], 0.12, 0.35));
    }
  }
  function* writeFrame(f) {
    if (shoulderFrames) v.setFromMatrixPosition(shoulder.matrixWorld).toArray(shoulderFrames, f * 3);
    for (let r = 0; r < count; r++) {
      if ((r & 255) === 0) yield;
      placeOf(reps[r].entry, reps[r].index, v);
      if (f < WALK_FRAMES && v.y < 0.35 && reps[r].entry.material.name?.startsWith('footwear')) {
        const i = f * 2 + (repPos[r * 3] > 0 ? 1 : 0);
        heels[i] = Math.min(heels[i], v.z);
      }
      const o = (f * count + r) * 4;
      data[o] = THREE.DataUtils.toHalfFloat(v.x); data[o + 1] = THREE.DataUtils.toHalfFloat(v.y + stand[r]);
      data[o + 2] = THREE.DataUtils.toHalfFloat(v.z); data[o + 3] = THREE.DataUtils.toHalfFloat(1);
      if (f === WALK_FRAMES) { rest[r * 3] = v.x; rest[r * 3 + 1] = v.y; rest[r * 3 + 2] = v.z; }
    }
  }
  const walkSeconds = walk?.duration > 0 ? walk.duration : 1;
  const clipSpeed = walk?.userData?.speed_m_s;
  let walkStride = Number.isFinite(clipSpeed) && clipSpeed > 0 ? clipSpeed * walkSeconds : STRIDE_M;
  // T-4289: the raw adult walk covers only 0.72 m per cycle. Bake the same
  // procedural walk and hanging cloth used up close, once on the shared clone.
  yield;
  const walking = makeGait('crowd-walk', age);
  let walkOrigin = 0;
  if (walking) {
    // T-4359. Fitting hanging garments can take longer than a whole frame
    // before the first walk sample. Keep it inside the same shared budget.
    yield;
    const cloth = yield* createHumanSkirtSteps({ scene: root });
    const advance = (dt, frame = null) => {
      if (frame !== null) {
        mixer.stopAllAction();
        mixer.clipAction(walk).play();
        mixer.setTime((frame / WALK_FRAMES) * walkSeconds);
      }
      walking.apply(dt, { state: 'walking', moved: PACE_M_S * dt });
      cloth?.apply(dt, { state: 'walking' });
      if (frame === null) return;
      root.updateMatrixWorld(true);
      for (const { mesh } of meshes) if (mesh.isSkinnedMesh) mesh.skeleton.update();
    };
    // Warm up the speed filter, then align both foot plants with an entire
    // lead-in cycle. Use identical distances between samples including the
    // loop seam. Rounding to 60 Hz would put a sole up to 2 cm out of place.
    for (let i = 0; i < 24; i++) { yield; advance(1 / 15); }
    walkStride = walking.strideNow;
    const cycle = walkStride / PACE_M_S;
    const divisions = 4;
    const lead = (1.01 - walking.phase) % 1; // just past the left heel strike
    const steps = Math.ceil(lead * WALK_FRAMES * divisions);
    for (let i = 0; i < steps; i++) { yield; advance(lead * cycle / steps); }
    const dt = cycle / (divisions * WALK_FRAMES);
    for (let i = 0; i < (WALK_FRAMES - 1) * divisions; i++) { yield; advance(dt); }
    for (let f = 0; f < WALK_FRAMES; f++) {
      for (let i = 1; i < divisions; i++) { yield; advance(dt); }
      yield;
      advance(dt, f);
      yield* writeFrame(f);
      if (f === 0) walkOrigin = walking.phase;
    }
    cloth?.dispose();
  } else {
    for (let f = 0; f < WALK_FRAMES; f++) { pose(walk ?? idle, (walkSeconds * f) / WALK_FRAMES); yield* writeFrame(f); }
  }
  pose(idle, 0); yield* writeFrame(WALK_FRAMES);
  let runStride = 0;
  if (gait) {
    // On the spot: the root stays, and the ground the run would cover is handed to the gait as
    // moved, so its planted feet slide back under the body as a treadmill's do. Warmed up into
    // the run first, then one stride read at RUN_FRAMES even shares of its phase.
    // A step is the clip posed and the run laid over it; the skin is read only for a frame kept.
    const dt = 1 / 60;
    const step = () => {
      mixer.stopAllAction();
      const a = mixer.clipAction(walk); a.play(); mixer.setTime((gait.phase * walkSeconds) % walkSeconds);
      gait.apply(dt, { state: 'walking', moved: RUN_M_S * dt });
      root.updateMatrixWorld(true);
    };
    for (let i = 0; i < 90; i++) { yield; step(); }
    let prev = gait.phase;
    for (let i = 0; i < 120; i++) { yield; step(); if (gait.phase < prev) break; prev = gait.phase; }
    for (let k = 0; k < RUN_FRAMES; k++) {
      const want = k / RUN_FRAMES;
      for (let i = 0; i < 60 && gait.phase < want; i++) { yield; step(); }
      for (const { mesh } of meshes) if (mesh.isSkinnedMesh) mesh.skeleton.update();
      yield* writeFrame(WALK_FRAMES + 1 + k);
    }
    runStride = gait.strideNow > 0.5 ? gait.strideNow : RUN_M_S * 0.72;
  }
  if (seatFrame >= 0) {
    mixer.stopAllAction();
    for (const [o, p, q, sc] of restBones) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(sc); }
    seatPose(root);
    for (const { mesh } of meshes) if (mesh.isSkinnedMesh) mesh.skeleton.update();
    yield* writeFrame(seatFrame);
  }
  mixer.stopAllAction(); mixer.uncacheRoot(root);
  yield;
  let height = 0;
  for (let r = 0; r < count; r++) height = Math.max(height, rest[r * 3 + 1]);
  // aRegion carries the point's region (0 cloth, 1 skin, 2 hair) and its slot, as region + 4 x
  // (slot + 1): a phone has 16 vertex attributes, and gl_InstanceID can take one of them under
  // ANGLE, so the middle body adds none of its own for its slots (T-3553).
  const colour = new Float32Array(count * 3), region = new Float32Array(count), lift = new Float32Array(count);
  const slotOf = new Float32Array(count).fill(-1), mask = new Float32Array(count * 4);
  const c = new THREE.Color();
  // T-3553: THE CLOTH'S SLOTS. Each cloth material the body wears is a slot, largest first (by
  // the points it keeps), so a person's own colour for it (their dress record, by material name,
  // as dressCloth lays it on the whole figure) reaches every point of it here too; the first
  // CARD_SLOTS of them are also the card's (a mask baked beside the atlas).
  const slotIndex = new Map();      // material name -> slot
  const slots = [];
  let skinBase = null;
  if (capture) {
    const index = new Map(meshes.map((m, i) => [m, i]));
    capture.pieces = meshes.map(signature);
    capture.source = Uint32Array.from(reps, ({ entry }) => index.get(entry));
  }
  reps.forEach(({ entry }) => {
    if (entry.region !== 0) return;
    const name = entry.material.name ?? '';
    let k = slotIndex.get(name);
    if (k == null) { slotIndex.set(name, k = slots.length); slots.push({ material: name, points: 0, meshes: new Set(), base: null, carried: entry.carried }); }
    slots[k].points++;
  });
  for (const { mesh, material, region: rg } of meshes) if (rg === 0 && slotIndex.has(material.name ?? '')) slots[slotIndex.get(material.name ?? '')].meshes.add(mesh.name ?? '');
  const ranked = [...slots].sort((a, b) => b.points - a.points).slice(0, CROWD_SLOTS);
  const rank = new Map(ranked.map((sl, i) => [sl.material, i]));
  reps.forEach(({ entry }, r) => {
    const m = entry.material;
    c.copy(m.color ?? c.setRGB(1, 1, 1));
    const avg = m.map ? measured.get(m.map) : null;
    if (avg) c.multiply(new THREE.Color().setRGB(avg[0], avg[1], avg[2], THREE.LinearSRGBColorSpace));
    colour[r * 3] = c.r; colour[r * 3 + 1] = c.g; colour[r * 3 + 2] = c.b;
    region[r] = entry.region;
    lift[r] = layerLift(entry);
    if (entry.region === 1 && !skinBase) skinBase = [c.r, c.g, c.b];
    const k = entry.region === 0 ? rank.get(m.name ?? '') : undefined;
    if (k != null) {
      slotOf[r] = k;
      region[r] = entry.region + 4 * (k + 1);
      ranked[k].base ??= [c.r, c.g, c.b];
      if (k < CARD_SLOTS) mask[r * 4 + k] = 1;
    }
  });
  const slotList = ranked.map((sl) => {
    const counts = under.get(sl.material);
    let best = null, most = 0;
    for (const [key, n] of counts ?? []) if (n > most) { most = n; best = key; }
    return { material: sl.material, meshes: [...sl.meshes], base: sl.base ?? [1, 1, 1], under: best, ...(sl.carried ? { carried: true } : {}) };
  });
  yield;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(rest, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  geometry.setAttribute('aRegion', new THREE.BufferAttribute(region, 1));
  geometry.setAttribute('aLift', new THREE.BufferAttribute(lift, 1));
  geometry.setAttribute('aMask', new THREE.BufferAttribute(mask, 4));
  geometry.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(tris, 1) : new THREE.Uint16BufferAttribute(tris, 1));
  yield;
  geometry.computeVertexNormals();
  yield;
  geometry.computeBoundingSphere();
  const vat = new THREE.DataTexture(data, vatW, vatH, THREE.RGBAFormat, THREE.HalfFloatType);
  vat.minFilter = vat.magFilter = THREE.NearestFilter;
  vat.generateMipmaps = false;
  vat.needsUpdate = true;
  return { geometry, vat, reps: count, triangles: tris.length / 3, height, walkSeconds, walkStride, walkOrigin, vatBytes: data.byteLength, runFrames, runStride, seatFrame, hipY,
    heels, shoulderFrames, slots: slotList, slotOf, skinBase: skinBase ?? [1, 1, 1] };
}

const SEAT_BONES = ['pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
const SEAT_SPINE = ['spine_01', 'spine_02', 'spine_03'];
const seatable = (root) => SEAT_BONES.every((n) => root.getObjectByName(n)?.isBone);

/**
 * T-4319: sit a posed rig up on a seat, as human-life.js's held posture does a whole figure
 * (postureOn, `bench`): each leg pitched at the hip, knee and ankle about the figure's own right
 * (read from its hips, in each bone's frame, as human-life.js binds them), the pelvis brought down
 * so the hip joint is SEAT_HIP_M over the origin, the spine leaned. Exported for the test, which
 * holds it to human-life.js's own figure.
 */
export function seatPose(root, def = POSTURES[SEAT_POSTURE]) {
  if (!seatable(root)) return false;
  root.updateMatrixWorld(true);
  const bone = (n) => root.getObjectByName(n);
  const rootInvM = root.matrixWorld.clone().invert();
  const rootInvQ = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const at = (n) => bone(n).getWorldPosition(new THREE.Vector3()).applyMatrix4(rootInvM);
  const up = new THREE.Vector3(0, 1, 0);
  const right = at('thigh_r').sub(at('thigh_l')).projectOnPlane(up);
  if (!(right.lengthSq() > 1e-6)) right.set(-1, 0, 0);
  right.normalize();
  const forward = up.clone().cross(right).normalize();
  const axes = {};
  for (const n of [...SEAT_BONES, ...SEAT_SPINE]) {
    const b = bone(n);
    if (!b?.isBone) continue;
    const q = rootInvQ.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())).invert();
    axes[n] = { right: right.clone().applyQuaternion(q) };
  }
  const hipY = at('thigh_l').y;
  const pelvis = bone('pelvis');
  const parentQ = rootInvQ.clone().multiply(pelvis.parent.getWorldQuaternion(new THREE.Quaternion())).invert();
  const upLocal = up.clone().applyQuaternion(parentQ);
  const upScale = 1 / pelvis.parent.getWorldScale(new THREE.Vector3()).y * root.getWorldScale(new THREE.Vector3()).y;
  const qa = new THREE.Quaternion(), DEG = Math.PI / 180;
  const pitch = (n, deg) => { const b = bone(n); if (b?.isBone && axes[n] && deg) b.quaternion.multiply(qa.setFromAxisAngle(axes[n].right, deg * DEG)); };
  for (const s of ['l', 'r']) {
    const L = def[s];
    pitch(`thigh_${s}`, L.thigh); pitch(`calf_${s}`, L.calf); pitch(`foot_${s}`, L.foot);
  }
  pelvis.position.addScaledVector(upLocal, -Math.max(0, hipY - SEAT_HIP_M) * upScale);
  if (def.lean) { pitch('spine_01', def.lean * 0.5); pitch('spine_02', def.lean * 0.3); pitch('spine_03', def.lean * 0.2); }
  root.updateMatrixWorld(true);
  return true;
}

// The worker has placeholder pictures. Use the actual page materials for
// every colour, including the unrounded bases used to tint skin and dress.
function signature({ mesh, material }) {
  return JSON.stringify([mesh.name, material.name, mesh.geometry.attributes.position.count, mesh.geometry.index?.count]);
}

/** Carry only arrays owned by this bake. No source, renderer or texture is cloned. */
export function packCrowdBody(gltf, run, seat = false) {
  const capture = {};
  const body = buildCrowdBody(gltf, { run, seat, capture });
  if (!body) return null;
  const { geometry, vat, ...info } = body;
  const { data, width, height } = vat.image;
  const attributes = Object.entries(geometry.attributes).map(([name, a]) => [name, a.array, a.itemSize]);
  const index = geometry.index.array;
  const sphere = geometry.boundingSphere;
  const packet = { info, ...capture, attributes, index, data, width, height, centre: sphere.center.toArray(), radius: sphere.radius };
  const transfer = [index, data, info.slotOf, packet.source, ...attributes.map(([, a]) => a)].map(a => a.buffer);
  transfer.push(info.heels.buffer);
  if (info.shoulderFrames) transfer.push(info.shoulderFrames.buffer);
  geometry.dispose();
  vat.dispose();
  return { packet, transfer };
}

/** Decline a different page parse. The caller retains the sliced build path. */
export function restoreCrowdBody(gltf, measured, packet) {
  const meshes = pieces(gltf.scene);
  if (packet.pieces.length !== meshes.length || meshes.some((m, i) => signature(m) !== packet.pieces[i])) return null;
  const colours = meshes.map(({ material: m }) => {
    const c = m.color?.clone() ?? new THREE.Color(1, 1, 1);
    const avg = m.map && measured.get(m.map);
    if (avg) c.multiply(new THREE.Color().setRGB(avg[0], avg[1], avg[2], THREE.LinearSRGBColorSpace));
    return c.toArray();
  });
  const { info, source, attributes, index, centre, radius, data, width, height } = packet;
  const geometry = new THREE.BufferGeometry();
  for (const [name, array, size] of attributes) geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3().fromArray(centre), radius);
  const colour = geometry.attributes.color.array;
  const assigned = new Set();
  let skinBase = null;
  for (let i = 0; i < source.length; i++) {
    const k = source[i], slot = info.slotOf[i];
    colour.set(colours[k], i * 3);
    if (slot >= 0 && !assigned.has(slot)) {
      info.slots[slot].base = colours[k].slice();
      assigned.add(slot);
    }
    if (!skinBase && meshes[k].region === 1) skinBase = colours[k].slice();
  }
  const vat = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  vat.minFilter = vat.magFilter = THREE.NearestFilter;
  vat.generateMipmaps = false;
  vat.needsUpdate = true;
  return { ...info, geometry, vat, skinBase: skinBase ?? [1, 1, 1] };
}
