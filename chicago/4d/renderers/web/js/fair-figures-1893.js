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
import { seatInCab, CAB_SEAT_POSE } from './cab-passenger.js';

/** The dresses aboard (fair-people-1893.js's own), and the clip that seats them. */
export const RIDER_DRESSES = Object.freeze(['glessner_john_j_1904', 'glessner_frances_m_1904',
  'nelson_christine_1904_errand', 'anonymous_working_driver_1904']);
const CLIP_FROM = 'anonymous_working_driver_1904', SEAT_CLIP = 'sit_drive_look_v2';
/** How many of each kind one dress may draw at once. */
export const CAP = Object.freeze({ seated: 640, standing: 64, footboard: 32 });
/**
 * The kinds baked from each dress: on a bench (`seated`, knees at 60°), on a crew's feet
 * (`standing`), and on a seat with a footboard before it (`footboard`, a rolling chair, T-4415:
 * the knees at 15° so the shins reach forward to the board, not down through the seat).
 */
export const KINDS = Object.freeze({ seated: { seated: true }, standing: { seated: false }, footboard: { seated: true, calf: 15 } });

const V = () => new THREE.Vector3();

/**
 * Pose a loaded figure and write its skin into static geometry, grouped by material.
 * T-4415 (the rolling chairs' attendants): standing, `opts.clip` at `opts.time` s in place of the
 * idle, `opts.dress(root)` dresses the clone before it is posed and `opts.pose(root)` bends it
 * after (both before the skin is written).
 */
export function bakeFigure(gltf, clip, seated, opts = {}) {
  const root = cloneSkinned(gltf.scene);
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  opts.dress?.(root);
  const mixer = new THREE.AnimationMixer(root);
  const idle = gltf.animations?.find((c) => c.name === 'idle') ?? gltf.animations?.[0];
  const use = seated ? clip : opts.clip ?? idle;
  if (use) { const a = mixer.clipAction(use); a.play(); mixer.setTime(opts.time ?? (seated ? 0 : 0.5)); }
  root.updateMatrixWorld(true);
  if (seated) {
    // the cab's pose with the knees bent further (60°, not 30°): a bench's height, feet on the floor;
    // `opts.calf` sets the knees' bend for another seat (a rolling chair's footboard)
    const calf = opts.calf ?? 60;
    const seat = seatInCab(root, { ...CAB_SEAT_POSE, bends: CAB_SEAT_POSE.bends.map(([b, d, a]) => [b, /^calf_/.test(b) ? calf : d, a]), hide: null }, root);
    seat.apply();
    root.updateMatrixWorld(true);
  }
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
  if (seated && hips.length === 2) {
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
  return { geometry, materials };
}

/**
 * The layer. `parent` takes its meshes; `attach(store)` (humans.js's asset store) starts the
 * loads; until a dress has loaded nobody of it is drawn (a train runs empty a moment at boot).
 */
export function createFairFigures({ parent, dresses = RIDER_DRESSES, light = false } = {}) {
  const pool = new Map(); // `${kind}:${dress}` -> InstancedMesh
  const held = [];
  let store = null, disposed = false;
  const lists = { seated: [], standing: [], footboard: [] };
  const m4 = new THREE.Matrix4();
  async function load() {
    let clip = null;
    try {
      const driver = await store.acquire(CLIP_FROM, 3, () => 0);
      held.push(CLIP_FROM);
      clip = driver?.animations?.find((c) => c.name === SEAT_CLIP) ?? null;
    } catch { /* no seated clip: the riders stay out */ }
    for (const dress of dresses) {
      if (disposed) return;
      let gltf;
      try { gltf = await store.acquire(dress, 3, () => 0); held.push(dress); } catch { continue; }
      if (disposed) return;
      for (const [kind, k] of Object.entries(KINDS)) {
        if (k.seated && !clip) continue;
        let baked;
        try { baked = bakeFigure(gltf, clip, k.seated, { calf: k.calf }); } catch { continue; }
        const cap = Math.round(CAP[kind] / (light ? 2 : 1));
        const mesh = new THREE.InstancedMesh(baked.geometry, baked.materials, cap);
        mesh.name = `fair-figures:${kind}:${dress}`;
        mesh.count = 0; mesh.frustumCulled = false;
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
  function draw() {
    for (const kind of Object.keys(KINDS)) {
      const meshes = dresses.map((d) => pool.get(`${kind}:${d}`));
      const live = meshes.filter(Boolean);
      for (const m of live) m.count = 0;
      if (!live.length) continue;
      for (const item of lists[kind]) {
        const mesh = live[Math.abs(item.i | 0) % live.length];
        if (mesh.count >= mesh.instanceMatrix.count) continue;
        mesh.setMatrixAt(mesh.count++, item.m);
      }
      for (const m of live) m.instanceMatrix.needsUpdate = true;
    }
  }
  return {
    attach(s) {
      if (store || !s?.acquire) return;
      store = s;
      load();
    },
    get ready() { return pool.size > 0; },
    /** This frame's riders (`seated`, `footboard`) or crews (`standing`): [{ m, i }]. */
    place(kind, list) { lists[kind] = list; draw(); },
    matrix: () => m4,
    dispose() {
      disposed = true;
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
