// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-figures-1893.js — T-4414: the people aboard the 1893 trains: riders on the Intramural's
 * cross benches and the Moving Sidewalk's seats, motormen and engine crews at their posts.
 *
 * Kevin, 2026-12-18: the Intramural's "cars are parked and empty". The riders are the fair's
 * own visitors' figures (the same dresses fair-people-1893.js walks the grounds in), never a
 * figure made of boxes (the owner's rule, 2026-12-06). Each dress is posed ONCE when it has
 * loaded (its LOD3 figure from humans.js's asset store): seated with the coachmen's seated clip
 * (`sit_drive_look_v2`, the contract skeleton is shared) bent to a low bench and the hands laid
 * on the thighs exactly as cab-passenger.js seats a carriage's passenger; or standing, in the
 * figure's own idle. The posed skin is written into a plain mesh, so every rider of a dress
 * is one instanced draw per material: a full train of people costs what one figure does.
 *
 * `place(kind, list)` each frame: `list` of { m: Matrix4 (the seat or the stand: its origin
 * where the figure's seat or feet go, +z the way they face), i: a seeded number for the dress }.
 *
 * Reconstructed (liberty L-1893-rail-runs-4414): who rides and where they sit.
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { seatInCab, CAB_SEAT_POSE, reach, layHand } from './cab-passenger.js';

/** The dresses aboard (fair-people-1893.js's own), and the clip that seats them. */
export const RIDER_DRESSES = Object.freeze(['glessner_john_j_1904', 'glessner_frances_m_1904',
  'nelson_christine_1904_errand', 'anonymous_working_driver_1904']);
const CLIP_FROM = 'anonymous_working_driver_1904', SEAT_CLIP = 'sit_drive_look_v2';
/** How many of each kind one dress may draw at once. */
export const CAP = Object.freeze({ seated: 640, standing: 160, walking: 24, rising: 16, footboard: 32, grip: 16 });
/**
 * On a seat with a footboard before it (`footboard`, a rolling chair, T-4415): the knees at 15°,
 * not the bench's 60°, so the shins reach forward to the board, not down through the seat.
 */
export const FOOTBOARD = Object.freeze({ calf: 15 });
/** The walk's frames baked, a step cycle (1.2 s) in eight. */
export const WALK_FRAMES = 8, WALK_CYCLE_S = 1.2;
/** Rising from a seat (or sitting down, the same frames backwards), in four. */
export const RISE_FRAMES = 4;

const V = () => new THREE.Vector3();

/** Pose a loaded figure and write its skin into static geometry, grouped by material. */
/** Where a baked figure's feet are: the lowest point, and the middle (z) of what lies within
 *  4 cm of it. */
export function feetOf(geometry) {
  const P = geometry.attributes.position;
  let low = Infinity;
  for (let i = 0; i < P.count; i++) low = Math.min(low, P.getY(i));
  let z = 0, n = 0;
  for (let i = 0; i < P.count; i++) if (P.getY(i) < low + 0.04) { z += P.getZ(i); n++; }
  return { y: low, z: n ? z / n : 0 };
}

/**
 * Pose a loaded figure and write its skin into static geometry, grouped by material. `rise`
 * (0..1, T-4414): a seated figure part way to standing, every bone turned that share of the way
 * from the seated pose to the idle, its feet kept where the seated figure's are (so a rider rises
 * from the bench over their own feet); the origin stays the seated one.
 */
export function bakeFigure(gltf, clip, seated, opts = {}) {
  // T-4415 (the rolling chairs): `opts.calf` the seated knees' bend; standing, `opts.clip` at
  // `opts.time` s in place of the idle; `opts.dress(root)` dresses the clone before it is posed
  // and `opts.pose(root)` bends it after (both before the skin is written)
  // T-4411: `opts.grip`, seated, both hands closed on something the seat's frame names
  // (gripHands); the origin stays the seated one, read off the figure with its hands in its lap.
  const { walk = null, time = 0, rise = null, grip = null } = opts;
  const gripFit = seated && grip ? bakeFigure(gltf, clip, true, { calf: opts.calf }).fit : null;
  let toFeet = null;
  if (seated && rise != null) toFeet = feetOf(bakeFigure(gltf, clip, true).geometry);
  const root = cloneSkinned(gltf.scene);
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  opts.dress?.(root);
  const mixer = new THREE.AnimationMixer(root);
  const idle = gltf.animations?.find((c) => c.name === 'idle') ?? gltf.animations?.[0];
  const use = seated ? clip : walk ?? opts.clip ?? idle;
  if (use) { const a = mixer.clipAction(use); a.play(); mixer.setTime(seated ? 0 : walk || opts.clip ? time : 0.5); }
  root.updateMatrixWorld(true);
  if (seated) {
    // the cab's pose with the knees bent further (60°, not 30°): a bench's height, feet on the floor;
    // `opts.calf` sets the knees' bend for another seat (a rolling chair's footboard)
    const calf = opts.calf ?? 60;
    const seat = seatInCab(root, { ...CAB_SEAT_POSE, bends: CAB_SEAT_POSE.bends.map(([b, d, a]) => [b, /^calf_/.test(b) ? calf : d, a]), hide: null }, root);
    seat.apply();
    root.updateMatrixWorld(true);
    if (toFeet && rise > 0) {
      // the idle's pose on a second copy, and each bone carried that share of the way to it
      const other = cloneSkinned(gltf.scene);
      other.position.set(0, 0, 0); other.rotation.set(0, 0, 0); other.scale.set(1, 1, 1);
      const m2 = new THREE.AnimationMixer(other);
      if (idle) { m2.clipAction(idle).play(); m2.setTime(0.5); }
      other.updateMatrixWorld(true);
      const to = new Map();
      other.traverse((o) => { if (o.isBone) to.set(o.name, o); });
      root.traverse((o) => {
        const b = o.isBone && to.get(o.name);
        if (!b) return;
        o.quaternion.slerp(b.quaternion, rise);
        o.position.lerp(b.position, rise);
      });
      root.updateMatrixWorld(true);
    }
  }
  if (gripFit) gripHands(root, grip, gripFit);
  if (opts.pose) { opts.pose(root); root.updateMatrixWorld(true); }
  const parts = new Map(); // material -> { pos, nor, uv, idx }
  const v = V(), n = V(), nm = new THREE.Matrix3();
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    if (o.isSkinnedMesh) o.skeleton.update();
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    let part = parts.get(mat);
    if (!part) { part = { pos: [], nor: [], uv: [], idx: [] }; parts.set(mat, part); }
    const base = part.pos.length / 3;
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      part.pos.push(v.x, v.y, v.z);
      if (N) {
        n.fromBufferAttribute(N, i);
        if (o.isSkinnedMesh) {
          // the normal turned with the skin: through the same bone blend as the point
          const p0 = V().fromBufferAttribute(P, i), p1 = p0.clone().add(n.clone().multiplyScalar(0.01));
          o.applyBoneTransform(i, p0); o.applyBoneTransform(i, p1);
          n.copy(p1.sub(p0)).normalize();
        }
        n.applyMatrix3(nm).normalize();
        part.nor.push(n.x, n.y, n.z);
      }
      if (U) part.uv.push(U.getX(i), U.getY(i)); else part.uv.push(0, 0);
    }
    const index = g.index;
    if (index) for (let i = 0; i < index.count; i++) part.idx.push(base + index.getX(i));
    else for (let i = 0; i < P.count; i++) part.idx.push(base + i);
  });
  // One geometry, one group a material.
  const pos = [], nor = [], uv = [], idx = [], groups = [], materials = [];
  for (const [mat, part] of parts) {
    const base = pos.length / 3, start = idx.length;
    pos.push(...part.pos); nor.push(...part.nor); uv.push(...part.uv);
    for (const k of part.idx) idx.push(base + k);
    groups.push([start, part.idx.length, materials.length]);
    const m = mat.clone();
    m.skinning = false;
    materials.push(m);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor.length === pos.length) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  else geometry.computeVertexNormals();
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  for (const [s, c, m] of groups) geometry.addGroup(s, c, m);
  // Where the figure meets its seat or the ground: seated, the underside and the back of the
  // seat (the lowest and the rearmost points within 16 cm of the hips' height and middle);
  // standing, the soles.
  // (read while the clip still holds the pose: stopping the mixer puts every bone back at rest)
  const hips = [];
  root.traverse((o) => { if (o.isBone && /^thigh_[lr]$/.test(o.name)) hips.push(o.getWorldPosition(V())); });
  mixer.stopAllAction();
  let fit = { x: 0, y: 0, z: 0 };
  if (toFeet) {
    // the feet planted where the seated figure's are
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const f = feetOf(g);
    fit = { x: 0, y: f.y - toFeet.y, z: f.z - toFeet.z };
  } else if (seated && hips.length === 2) {
    const hy = (hips[0].y + hips[1].y) / 2, hz = (hips[0].z + hips[1].z) / 2;
    let low = Infinity, back = Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      if (Math.abs(x) > 0.2 || Math.abs(y - hy) > 0.16) continue;
      if (Math.abs(z - hz) < 0.12) low = Math.min(low, y);
      back = Math.min(back, z);
    }
    fit = { x: 0, y: Number.isFinite(low) ? low : hy - 0.1, z: Number.isFinite(back) ? back : hz - 0.15 };
  } else {
    let low = Infinity;
    for (let i = 1; i < pos.length; i += 3) low = Math.min(low, pos[i]);
    fit = { x: 0, y: Number.isFinite(low) ? low : 0, z: 0 };
  }
  // The origin: the seat's back edge on the seat (seated), the soles (standing).
  geometry.translate(-fit.x, -fit.y, -fit.z);
  geometry.computeBoundingSphere();
  return { geometry, materials, fit };
}

/** How a closing finger shares its bend: the knuckle, the middle joint and the last one. */
const FLEX = [['01', .85], ['02', 1.1], ['03', .55]];
/**
 * T-4411 (the owner, 2026-12-18: the driver's hands "rest over the rim"): both hands closed on a
 * grip. For each side (`l`, `r`): `at`, where the grip crosses the palm, `palm`, the way the palm
 * faces onto it, and `knuckles`, little finger toward forefinger along it, all in the seat's frame
 * (the origin the seat's back edge, +z ahead, y up). The wrist goes back from the grip along the
 * hand and off it by the grip's half-thickness, the fingers close round it by `curl` degrees.
 */
export function gripHands(root, grip, fit = { x: 0, y: 0, z: 0 }) {
  const bones = new Map();
  root.traverse((o) => { if (o.isBone) bones.set(o.name, o); });
  root.updateMatrixWorld(true);
  const off = new THREE.Vector3(fit.x, fit.y, fit.z);
  const curl = (grip.curl ?? 55) * Math.PI / 180;
  for (const s of ['l', 'r']) {
    const h = grip[s];
    const need = (n) => bones.get(`${n}_${s}`);
    const [upper, lower, hand, middle, index, pinky] = ['upperarm', 'lowerarm', 'hand', 'middle_01', 'index_01', 'pinky_01'].map(need);
    if (!h || !upper || !lower || !hand || !middle || !index || !pinky) continue;
    const k = new THREE.Vector3(...h.knuckles).normalize();
    const palm = new THREE.Vector3(...h.palm).addScaledVector(k, -new THREE.Vector3(...h.palm).dot(k)).normalize();
    // layHand's frame: a hand on the figure's +x side has its palm on fingers x knuckles.
    const plus = upper.getWorldPosition(V()).x > 0;
    const f = plus ? k.clone().cross(palm) : palm.clone().cross(k);
    const at = new THREE.Vector3(...h.at).add(off);
    const wrist = at.clone().addScaledVector(f, -(h.reach ?? .08)).addScaledVector(palm, -(h.lift ?? .03));
    const pole = new THREE.Vector3(...(h.pole ?? [plus ? 1 : -1, -.7, -.2])).normalize();
    reach(upper, lower, hand, wrist, pole);
    layHand(hand, middle, index, pinky, f, k);
    // Each finger closed toward the palm about the knuckles' line.
    const sign = plus ? -1 : 1;
    for (const g of ['index', 'middle', 'ring', 'pinky']) for (const [seg, share] of FLEX) {
      const b = bones.get(`${g}_${seg}_${s}`);
      if (!b) continue;
      b.updateWorldMatrix(true, false);
      const w = b.getWorldQuaternion(new THREE.Quaternion());
      const r = new THREE.Quaternion().setFromAxisAngle(k, sign * curl * share);
      b.quaternion.multiply(w.clone().invert().multiply(r).multiply(w));
      b.updateWorldMatrix(false, true);
    }
    // The thumb round the grip from the other side: swung across under the palm about the
    // fingers' line, its two outer joints bent about the knuckles' line.
    for (const [seg, axis, amount] of [['01', f, -(h.thumb ?? .7)], ['02', k, .5], ['03', k, .6]]) {
      const b = bones.get(`thumb_${seg}_${s}`);
      if (!b) continue;
      b.updateWorldMatrix(true, false);
      const w = b.getWorldQuaternion(new THREE.Quaternion());
      const r = new THREE.Quaternion().setFromAxisAngle(axis, sign * amount);
      b.quaternion.multiply(w.clone().invert().multiply(r).multiply(w));
      b.updateWorldMatrix(false, true);
    }
  }
  root.updateMatrixWorld(true);
}

/**
 * The layer. `parent` takes its meshes; `attach(store)` (humans.js's asset store) starts the
 * loads; until a dress has loaded nobody of it is drawn (a train runs empty a moment at boot).
 */
export function createFairFigures({ parent, dresses = RIDER_DRESSES, light = false, grips = [], benches = null } = {}) {
  const pool = new Map(); // `${kind}:${dress}` -> InstancedMesh
  const held = [];
  let store = null, disposed = false;
  const lists = { seated: [], standing: [], walking: [], rising: [], footboard: [] };
  // `grips`: [{ name, l, r, curl }] (gripHands, T-4411), each its own kind of seated figure.
  const gripOf = new Map(grips.map((g) => [g.name, g]));
  for (const g of grips) lists[g.name] = [];
  const frames = { walking: ['walk', WALK_FRAMES], rising: ['rise', RISE_FRAMES] };
  const m4 = new THREE.Matrix4();
  async function load() {
    let clip = null, walk = null;
    try {
      const driver = await store.acquire(CLIP_FROM, 3, () => 0);
      held.push(CLIP_FROM);
      clip = driver?.animations?.find((c) => c.name === SEAT_CLIP) ?? null;
      walk = driver?.animations?.find((c) => c.name === 'walk') ?? null;
    } catch { /* no seated clip: the riders stay out */ }
    for (const dress of dresses) {
      if (disposed) return;
      let gltf;
      try { gltf = await store.acquire(dress, 3, () => 0); held.push(dress); } catch { continue; }
      if (disposed) return;
      // seated, standing, and the walk's frames (T-4414: riders stepping on and off)
      const kinds = ['seated', 'standing', 'footboard', ...(walk ? Array.from({ length: WALK_FRAMES }, (_, f) => 'walk' + f) : []),
        ...Array.from({ length: RISE_FRAMES }, (_, f) => 'rise' + f)];
      kinds.push(...gripOf.keys());
      for (const kind of kinds) {
        const grip = gripOf.get(kind) ?? null;
        if ((kind === 'seated' || kind === 'footboard' || kind.startsWith('rise') || grip) && !clip) continue;
        let baked;
        const f = !grip && kind.startsWith('walk') ? Number(kind.slice(4)) : -1;
        const r = !grip && kind.startsWith('rise') ? Number(kind.slice(4)) : -1;
        try {
          baked = f >= 0 ? bakeFigure(gltf, clip, false, { walk, time: walk.duration * f / WALK_FRAMES })
            : r >= 0 ? bakeFigure(gltf, clip, true, { rise: (r + 0.5) / RISE_FRAMES })
              : kind === 'footboard' ? bakeFigure(gltf, clip, true, { calf: FOOTBOARD.calf })
              : grip ? bakeFigure(gltf, clip, true, { grip })
                : bakeFigure(gltf, clip, kind === 'seated', {dress: kind === 'seated' ? benches?.stowBasket : null});
        } catch { continue; }
        if (kind === 'seated') benches?.register(dress,store,clip,baked.fit);
        const cap = Math.round((f >= 0 ? CAP.walking : r >= 0 ? CAP.rising : grip ? CAP.grip : CAP[kind]) / (light ? 2 : 1));
        const mesh = new THREE.InstancedMesh(baked.geometry, baked.materials, cap);
        mesh.name = `fair-figures:${kind}:${dress}`;
        mesh.count = 0; mesh.frustumCulled = false; mesh.visible = false;
        mesh.castShadow = !light; mesh.receiveShadow = false;
        mesh.raycast = () => {};
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        parent.add(mesh);
        pool.set(`${kind}:${dress}`, mesh);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    draw();
  }
  function fill(kind, list) {
    const live = dresses.map((d) => pool.get(`${kind}:${d}`)).filter(Boolean);
    for (const m of live) m.count = 0;
    if (!live.length) return;
    for (const item of list) {
      const mesh = live[Math.abs(item.i | 0) % live.length];
      if (mesh.count >= mesh.instanceMatrix.count) continue;
      mesh.setMatrixAt(mesh.count++, item.m);
    }
    for (const m of live) { m.instanceMatrix.needsUpdate = true; m.visible = m.count > 0; }
  }
  function draw() {
    for (const kind of Object.keys(lists)) put(kind, lists[kind]);
  }
  function put(kind, list) {
    const framed = frames[kind];
    if (!framed) return fill(kind, list);
    const [name, n] = framed;
    for (let f = 0; f < n; f++) fill(name + f, list.filter((w) => (w.f | 0) % n === f));
  }
  return {
    attach(s) {
      if (store || !s?.acquire) return;
      store = s;
      load();
    },
    get ready() { return pool.size > 0; },
    // Only downtown asks, when looking for a chat. Match fill's loaded dresses and
    // per-mesh limits. The boarding layer reuses a seat's matrix each frame. Stop
    // following it when its rider steps off or the pool gives the seat to someone else.
    get passengers() {
      const live = dresses.filter(d => pool.has('seated:' + d));
      if (!live.length) return [];
      const left = live.map(d => pool.get('seated:' + d).count);
      const actors = [];
      for (const [slot, rider] of lists.seated.entries()) {
        const { i, m } = rider, k = Math.abs(i | 0) % live.length;
        if (left[k]-- <= 0) continue;
        const lady = live[k] === RIDER_DRESSES[1] || live[k] === RIDER_DRESSES[2];
        actors.push({
          personId: lady ? 'passenger_f' : 'passenger_m', chatId: 'seat-' + i,
          root: { matrixWorld: m }, seated: true,
          get e() { return m.elements[12]; }, get n() { return -m.elements[14]; },
          get disposed() { return disposed || lists.seated[slot] !== rider || rider.i !== i; },
        });
      }
      return actors;
    },
    /** The kinds `place` takes (the grips' names among them). */
    kinds: Object.keys(lists),
    /** This frame's riders (`seated`; in a rolling chair, `footboard`), crews and those waiting (`standing`), those stepping
     *  on and off (`walking`, each with `f`, its frame of the step) and those rising from a seat
     *  or sitting down (`rising`, `f` its frame, at the seated origin): [{ m, i, f? }]. */
    place(kind, list) { lists[kind] = list; put(kind, list); },
    matrix: () => m4,
    dispose() {
      disposed = true;
      benches?.dispose();
      for (const mesh of pool.values()) {
        mesh.removeFromParent(); mesh.geometry.dispose();
        for (const m of mesh.material) m.dispose();
      }
      pool.clear();
      for (const id of held) store?.release(id, 3);
      held.length = 0;
    },
  };
}
