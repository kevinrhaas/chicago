// SPDX-License-Identifier: GPL-3.0-or-later
// T-4306 (People H20) — wrists, shoulders and weight-bearing joints, measured on every body.
//
// node tools/test_human_joints.mjs [--json PATH] [--only BODY[,BODY]] [--self-test]
//
// Every person's export (35 bodies, the fixture aside) at all four levels is put, on the CPU from
// its bind pose, through the reference extremes the ticket names: a palm turned down (pronate) and
// up (supinate) 100 degrees on a forearm bent square, a reach overhead to the side and to the
// front, a lift (back and knees bent, forearms forward), a kneel, a sit and a stride. In each, every
// SKIN point blended across a joint (both sides at least BLEND of its weight) is measured from that
// joint's centre against its bind distance (p05 of posed over bind: 1 unchanged, toward 0 the skin
// collapsing into the bone), and every drawn skin edge's length against its bind length (a spike:
// stretched past SPIKE and past OUTLIER times the edges round it). Then human-joints.js runs on the
// same pose (a wrist keeps its share of a turn about the forearm) and it is measured again.
// It requires:
//   1. every skinned mesh keeps the 56-joint contract at every level, every clip of every level binds
//      every track to a bone, and no posed point is not a number;
//   2. the layer keeps both hands where and as they were (1e-5 m, 0.01 degree) in every pose and in
//      every clip's frames, changes nothing in the bind pose (also bound on a posed figure), and
//      unwind() restores exactly what apply() changed;
//   3. a turned palm: the wrist's collapse is lifted on every skin (median at least WRIST_GAIN), the
//      worse of wrist and elbow by at least PAIR_GAIN, the elbow, which takes the forearm's share,
//      loses no more than ELBOW_COST; every other joint in every pose loses no more than KEEP;
//   3b. the same, at the nearest level, over the town's own arm layers (human-life.js and
//      human-actions.js on the idle: a greeting, talking, hands on the hips and behind the back, and
//      every hold the jaunts hand out): hands kept, no wrist worse, and the forearm's worse joint
//      never worse;
//   4. no new spike from smooth skin; an edge a bend already stretched to CREASE (the elbow's crease
//      at a square bend) may be pulled past SPIKE by the forearm's turn, by no more than GROW;
//   5. self-test: a wrist turned on the hand alone reads as collapsing, a skin point weighted to
//      the far foot reads as a spike, and a shoulder wrung by a reach overhead reads as collapsing
//      and is lifted by the layer;
//   6. an arm raised forward overhead (the upper arm turned about itself, human-joints.js ROLL): the
//      arm's worst joint of shoulder, elbow and wrist gains at least ROLL_GAIN, elbow and wrist stay
//      above ROLL_FLOOR, no skin's spikes grow in number; in the town's own layers (3b) no arm's worst
//      joint loses more than ARM_KEEP;
//   7. drawn (human-joint-volume.js): in every pose every knee, hip and elbow keeps VOLUME_FLOOR of its
//      thickness, a bend gives back VOLUME_GAIN of what it took, none keeps less than it did, the bind pose is not moved, and no skin edge is
//      stretched past VOLUME_STRETCH of the longest that pose already stretched one to.
// The table it prints (and --json PATH, every body x level x pose x joint) is the H20 evidence: what
// the layer gains, and the spikes it leaves (the crotch's midline seam) for pose-space
// correctives or weights baked in Blender. Not measured here: the dressed runtime model (garments are rebound to the body at load, human-drape.js
// bindLayers), skin on a GPU in motion, and a person's eye on matched views.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', vendor).href;
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true }
  : specifier.startsWith('three/addons/') ? { url: new URL(specifier.slice('three/addons/'.length), new URL('addons/', vendor)).href, shortCircuit: true }
  : next(specifier, context)) });
const THREE = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const { createHumanJoints, WRIST, BEND, ROLL } = await import(new URL('renderers/web/js/human-joints.js', here));
const { keepPoint, hingeCentres, HINGES } = await import(new URL('renderers/web/js/human-joint-volume.js', here));
const { createHumanActions } = await import(new URL('renderers/web/js/human-actions.js', here));
const { createHumanLife } = await import(new URL('renderers/web/js/human-life.js', here));
const { GOODS } = await import(new URL('renderers/web/js/stage-props.js', here));

const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const selfTestOnly = args.includes('--self-test');
const DEG = Math.PI / 180;
const BLEND = 0.2, SPIKE = 2.5, OUTLIER = 1.75, CREASE = 2.2, GROW = 1.6, KEEP = 0.02, ELBOW_COST = 0.04, PAIR_GAIN = 0.03, WRIST_GAIN = 0.05;
const HAND_M = 1e-5, HAND_DEG = 0.01;
// An arm raised forward overhead (its upper arm turned about its own line, ROLL): the arm's worst
// joint of shoulder, elbow and wrist gains at least ROLL_GAIN, elbow and wrist kept above ROLL_FLOOR;
// in the town's own layers no arm's worst joint loses more than ARM_KEEP.
const ROLL_POSES = new Set(['reach_front']), ROLL_GAIN = 0.3, ROLL_FLOOR = 0.8, ARM_KEEP = 0.005;
// As drawn, a bent knee, hip or elbow keeps at least VOLUME_FLOOR of its thickness (p05), gets back at
// least VOLUME_GAIN of what the bend took over the bodies' median, and the longest skin edge grows by at
// most VOLUME_STRETCH. (All of it given back tore the clothes: human-joint-volume.js GIVE.)
const VOLUME_FLOOR = 0.78, VOLUME_STRETCH = 1.25, VOLUME_GAIN = 0.4;

function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  delete doc.textures; delete doc.images; delete doc.samplers;
  const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

// ---- a rig and its skin ---------------------------------------------------------------------------
async function load(asset, lod) {
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const bones = new Map(), skins = [], meshes = [];
  scene.traverse((o) => {
    if (o.isBone) bones.set(o.name, o);
    if (o.isSkinnedMesh) { meshes.push(o); if (/^skin($|__)/.test(o.material?.name ?? '') && o.userData?.chiTeeth !== true) skins.push(o); }
  });
  const rest = [];
  scene.traverse((o) => { if (o.isBone) rest.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
  return { asset, lod, gltf, scene, bones, skins, meshes, rest, bone: (n) => bones.get(n) };
}
const toRest = (r) => { for (const [o, p, q, s] of r.rest) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); } r.scene.updateMatrixWorld(true); };

/** Bind positions, weights (by bone name) and drawn edges of a skinned mesh, read once. */
function skinData(mesh) {
  const g = mesh.geometry, P = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = P.count;
  // `pre`: each point as stored, in the skin's bind frame (a quantized export keeps its scale and
  // offset in the inverse bind matrices, so a point is only where it is drawn once skinned); `bind`:
  // where it is drawn in the bind pose (the rig is loaded in it: rest is bind).
  const pre = new Float32Array(n * 3), idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
  mesh.updateMatrixWorld(true);
  const post = new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix);
    pre[i * 3] = v.x; pre[i * 3 + 1] = v.y; pre[i * 3 + 2] = v.z;
    for (let k = 0; k < 4; k++) { idx[i * 4 + k] = si.getComponent(i, k); wt[i * 4 + k] = sw.getComponent(i, k); }
  }
  const bind = skin({ mesh, n, pre, post, idx, wt });
  const edges = new Set(), E = [];
  const ix = g.index ? g.index.array : null, tris = ix ? ix.length / 3 : n / 3;
  for (let t = 0; t < tris; t++) {
    const a = ix ? ix[t * 3] : t * 3, b = ix ? ix[t * 3 + 1] : t * 3 + 1, c = ix ? ix[t * 3 + 2] : t * 3 + 2;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? p * n + q : q * n + p; if (!edges.has(k)) { edges.add(k); E.push(Math.min(p, q), Math.max(p, q)); } }
  }
  const edgeIdx = Uint32Array.from(E), rest = new Float32Array(edgeIdx.length / 2);
  // Each point's edges (CSR), to tell a spike (an edge pulled out past its neighbours) from skin
  // stretched evenly over a bent joint.
  const deg = new Uint32Array(n + 1);
  for (let e = 0; e < edgeIdx.length; e++) deg[edgeIdx[e] + 1]++;
  for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
  const fill = deg.slice(0, n), adj = new Uint32Array(edgeIdx.length);
  for (let e = 0; e < edgeIdx.length / 2; e++) { adj[fill[edgeIdx[e * 2]]++] = e; adj[fill[edgeIdx[e * 2 + 1]]++] = e; }
  for (let e = 0; e < rest.length; e++) {
    const p = edgeIdx[e * 2], q = edgeIdx[e * 2 + 1];
    rest[e] = Math.hypot(bind[p * 3] - bind[q * 3], bind[p * 3 + 1] - bind[q * 3 + 1], bind[p * 3 + 2] - bind[q * 3 + 2]);
  }
  return { mesh, n, pre, post, bind, idx, wt, edges: edgeIdx, restLen: rest, deg, adj, names: mesh.skeleton.bones.map((b) => b.name) };
}

/** Posed positions (bind space of the scene) by linear blend skinning; with `keep`, a bent knee, hip
 * and elbow kept to its thickness after it, as the GPU draws them (human-joint-volume.js). */
function skin(d, out = new Float32Array(d.n * 3), keep = false) {
  const sk = d.mesh.skeleton, B = sk.bones.length;
  const M = new Float32Array(B * 16), m = new THREE.Matrix4();
  // The drawn place: the mesh's frame after the bones' (post), folded into each bone's matrix.
  for (let b = 0; b < B; b++) { m.multiplyMatrices(sk.bones[b].matrixWorld, sk.boneInverses[b]).premultiply(d.post); M.set(m.elements, b * 16); }
  for (let i = 0; i < d.n; i++) {
    const x = d.pre[i * 3], y = d.pre[i * 3 + 1], z = d.pre[i * 3 + 2];
    let ox = 0, oy = 0, oz = 0;
    for (let k = 0; k < 4; k++) {
      const w = d.wt[i * 4 + k];
      if (!w) continue;
      const o = d.idx[i * 4 + k] * 16;
      ox += w * (M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12]);
      oy += w * (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13]);
      oz += w * (M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]);
    }
    if (keep && d.wt[i * 4] < 0.999) {
      for (let k = 0; k < 4; k++) { ks.index[k] = d.idx[i * 4 + k]; ks.weight[k] = d.wt[i * 4 + k]; }
      keepPoint(ks.v.set(x, y, z), ks.out.set(ox, oy, oz), ks.index, ks.weight, (b) => M.subarray(b * 16, b * 16 + 16), d.centres ??= hingeCentres(sk));
      ox = ks.out.x; oy = ks.out.y; oz = ks.out.z;
    }
    out[i * 3] = ox; out[i * 3 + 1] = oy; out[i * 3 + 2] = oz;
  }
  return out;
}

const ks = { v: new THREE.Vector3(), out: new THREE.Vector3(), index: [0, 0, 0, 0], weight: [0, 0, 0, 0] };

// ---- the joints measured -------------------------------------------------------------------------
const FINGERS = /^(thumb|index|middle|ring|pinky)_0\d_/;
function jointsOf(side) {
  const s = side;
  return [
    { name: `shoulder_${s}`, parent: [`clavicle_${s}`, 'spine_03', 'neck_01'], child: [`upperarm_${s}`], centre: `upperarm_${s}` },
    { name: `elbow_${s}`, parent: [`upperarm_${s}`], child: [`lowerarm_${s}`], centre: `lowerarm_${s}` },
    { name: `wrist_${s}`, parent: [`lowerarm_${s}`], child: [`hand_${s}`], childRe: new RegExp(`^(${FINGERS.source.slice(1, -1)})${s}$`), centre: `hand_${s}` },
    { name: `hip_${s}`, parent: ['pelvis', 'spine_01'], child: [`thigh_${s}`], centre: `thigh_${s}` },
    { name: `knee_${s}`, parent: [`thigh_${s}`], child: [`calf_${s}`], centre: `calf_${s}` },
  ];
}
const JOINTS = [...jointsOf('l'), ...jointsOf('r')];

/** Per joint: the skin points blended across it (both sides at least BLEND) and their bind distance from its centre. */
function blendSets(r, d) {
  const sets = [];
  for (const J of JOINTS) {
    const isP = d.names.map((n) => J.parent.includes(n)), isC = d.names.map((n) => J.child.includes(n) || !!(J.childRe && J.childRe.test(n)));
    const c = r.bone(J.centre);
    if (!c) continue;
    const c0 = c.getWorldPosition(new THREE.Vector3());
    const ids = [], dist0 = [];
    for (let i = 0; i < d.n; i++) {
      let wp = 0, wc = 0;
      for (let k = 0; k < 4; k++) { const b = d.idx[i * 4 + k], w = d.wt[i * 4 + k]; if (isP[b]) wp += w; else if (isC[b]) wc += w; }
      if (wp >= BLEND && wc >= BLEND) {
        const dd = Math.hypot(d.bind[i * 3] - c0.x, d.bind[i * 3 + 1] - c0.y, d.bind[i * 3 + 2] - c0.z);
        if (dd > 1e-3) { ids.push(i); dist0.push(dd); }
      }
    }
    if (ids.length >= 4) sets.push({ J, ids: Uint32Array.from(ids), dist0: Float32Array.from(dist0), bone: c });
  }
  return sets;
}
const pct = (arr, p) => { const a = Float64Array.from(arr).sort(); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
/** One posed skin: each joint's p05 ratio (posed over bind distance from its centre), its spikes, NaN. */
function measure(r, d, sets, pos) {
  r.scene.updateMatrixWorld(true);
  const out = { joints: {}, nan: 0, stretch: new Float32Array(d.restLen.length) };
  for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) out.nan++;
  const c = new THREE.Vector3();
  for (const S of sets) {
    S.bone.getWorldPosition(c);
    const ratios = new Float32Array(S.ids.length);
    for (let k = 0; k < S.ids.length; k++) {
      const i = S.ids[k];
      ratios[k] = Math.hypot(pos[i * 3] - c.x, pos[i * 3 + 1] - c.y, pos[i * 3 + 2] - c.z) / S.dist0[k];
    }
    out.joints[S.J.name] = { p05: pct(ratios, 0.05), points: S.ids.length };
  }
  for (let e = 0; e < d.restLen.length; e++) {
    const p = d.edges[e * 2], q = d.edges[e * 2 + 1], L = d.restLen[e];
    out.stretch[e] = L > 1e-3 ? Math.hypot(pos[p * 3] - pos[q * 3], pos[p * 3 + 1] - pos[q * 3 + 1], pos[p * 3 + 2] - pos[q * 3 + 2]) / L : 1;
  }
  // A spike: an edge stretched past SPIKE and past OUTLIER times the median of the other edges at its ends.
  out.spikes = new Uint8Array(d.restLen.length);
  out.maxStretch = 0;
  const around = [];
  for (let e = 0; e < d.restLen.length; e++) {
    const st = out.stretch[e];
    if (st > out.maxStretch) out.maxStretch = st;
    if (!(st > SPIKE)) continue;
    around.length = 0;
    for (const v of [d.edges[e * 2], d.edges[e * 2 + 1]]) for (let k = d.deg[v]; k < d.deg[v + 1]; k++) if (d.adj[k] !== e) around.push(out.stretch[d.adj[k]]);
    around.sort((x, y) => x - y);
    if (!around.length || st > OUTLIER * around[around.length >> 1]) out.spikes[e] = 1;
  }
  return out;
}

// ---- the reference poses, from bind (figure frame: +X its left, +Y up, +Z forward) ---------------
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const qW = new THREE.Quaternion(), qP = new THREE.Quaternion(), qR = new THREE.Quaternion();
/** Turn a bone by `deg` about a world axis (its children with it). */
function turn(r, name, axis, deg) {
  const b = r.bone(name);
  if (!b) return;
  b.parent.updateMatrixWorld(true);
  b.parent.getWorldQuaternion(qP);
  qR.setFromAxisAngle(axis, deg * DEG);
  qW.copy(qP).invert().multiply(qR).multiply(qP);
  b.quaternion.premultiply(qW);
  b.updateMatrixWorld(true);
}
/** Turn a bone about its own line (toward `child`), by `deg`. */
function roll(r, name, child, deg) {
  const b = r.bone(name), c = r.bone(child);
  if (!b || !c) return;
  r.scene.updateMatrixWorld(true);
  const a = c.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize();
  turn(r, name, a, deg);
}
const side = (s, deg) => (s === 'l' ? deg : -deg);
const armsDown = (r) => { turn(r, 'upperarm_l', Z, -75); turn(r, 'upperarm_r', Z, 75); };
const POSES = {
  // A palm turned down (pronation) and up (supination) 100 degrees on a forearm held out in front,
  // the turn given to the hand alone, as a clip does.
  pronate(r) { armsDown(r); for (const s of ['l', 'r']) { turn(r, `lowerarm_${s}`, X, -90); roll(r, `hand_${s}`, `middle_01_${s}`, side(s, 100)); } },
  supinate(r) { armsDown(r); for (const s of ['l', 'r']) { turn(r, `lowerarm_${s}`, X, -90); roll(r, `hand_${s}`, `middle_01_${s}`, side(s, -100)); } },
  reach_side(r) { turn(r, 'upperarm_l', Z, 80); turn(r, 'upperarm_r', Z, -80); },
  reach_front(r) { armsDown(r); for (const s of ['l', 'r']) { turn(r, `upperarm_${s}`, X, -155); turn(r, `lowerarm_${s}`, X, -10); } },
  lift(r) {
    for (const n of ['spine_01', 'spine_02', 'spine_03']) turn(r, n, X, 15);
    for (const s of ['l', 'r']) { turn(r, `thigh_${s}`, X, -75); turn(r, `calf_${s}`, X, 95); turn(r, `foot_${s}`, X, -20); }
    armsDown(r);
    for (const s of ['l', 'r']) { turn(r, `upperarm_${s}`, X, -45); turn(r, `lowerarm_${s}`, X, -80); roll(r, `hand_${s}`, `middle_01_${s}`, side(s, 60)); }
  },
  kneel(r) {
    turn(r, 'thigh_l', X, -90); turn(r, 'calf_l', X, 90);
    turn(r, 'thigh_r', X, 5); turn(r, 'calf_r', X, 110); turn(r, 'foot_r', X, 40);
    armsDown(r);
  },
  sit(r) {
    for (const s of ['l', 'r']) { turn(r, `thigh_${s}`, X, -90); turn(r, `calf_${s}`, X, 90); }
    armsDown(r);
    for (const s of ['l', 'r']) turn(r, `lowerarm_${s}`, X, -60);
  },
  stride(r) {
    turn(r, 'pelvis', Y, 6); turn(r, 'spine_03', Y, -8);
    turn(r, 'thigh_l', X, -35); turn(r, 'calf_l', X, 15); turn(r, 'foot_l', X, -10);
    turn(r, 'thigh_r', X, 22); turn(r, 'calf_r', X, 50); turn(r, 'foot_r', X, 25);
    armsDown(r);
    turn(r, 'upperarm_l', X, 20); turn(r, 'upperarm_r', X, -25); turn(r, 'lowerarm_l', X, -15); turn(r, 'lowerarm_r', X, -30);
  },
};

// ---- hands kept --------------------------------------------------------------------------------
const handState = (r) => {
  r.scene.updateMatrixWorld(true);
  return ['l', 'r'].map((s) => { const h = r.bone(`hand_${s}`); return [h.getWorldPosition(new THREE.Vector3()), h.getWorldQuaternion(new THREE.Quaternion())]; });
};
function handDrift(a, b) {
  let m = 0, g = 0;
  for (let i = 0; i < a.length; i++) {
    m = Math.max(m, a[i][0].distanceTo(b[i][0]));
    // The turn between the two frames, read from its sine (acos near 1 reads float noise as degrees).
    const d = b[i][1].clone().multiply(a[i][1].clone().invert());
    g = Math.max(g, 2 * Math.atan2(Math.hypot(d.x, d.y, d.z), Math.abs(d.w)) / DEG);
  }
  return { m, deg: g };
}
const boneQ = (r) => [...r.bones.values()].map((b) => b.quaternion.clone());

// ---- self-test ----------------------------------------------------------------------------------
async function selfTest() {
  const r = await load('bardwell_otis_1835', 0);
  const d = skinData(r.skins[0]), sets = blendSets(r, d);
  toRest(r); POSES.pronate(r); r.scene.updateMatrixWorld(true);
  const raw = measure(r, d, sets, skin(d));
  assert(raw.joints.wrist_l.p05 < 0.75, `self-test: a wrist turned 100 degrees on the hand alone reads as collapsing (p05 ${raw.joints.wrist_l.p05.toFixed(3)})`);
  // A point of the forearm's skin given wholly to the foot is pulled to the floor: a spike.
  const i = sets.find((S) => S.J.name === 'elbow_l').ids[0], foot = d.names.indexOf('foot_r');
  const keep = [d.idx.slice(i * 4, i * 4 + 4), d.wt.slice(i * 4, i * 4 + 4)];
  d.idx.set([foot, 0, 0, 0], i * 4); d.wt.set([1, 0, 0, 0], i * 4);
  const torn = measure(r, d, sets, skin(d));
  assert(torn.spikes.some((x) => x), 'self-test: a skin point weighted to a far bone is caught as a spike');
  d.idx.set(keep[0], i * 4); d.wt.set(keep[1], i * 4);
  // An arm raised forward overhead turns its upper arm some 155 degrees about itself: the shoulder
  // reads as collapsing, and the layer lifts it.
  toRest(r); POSES.reach_front(r); r.scene.updateMatrixWorld(true);
  const up0 = measure(r, d, sets, skin(d)).joints.shoulder_l.p05;
  const jl = createHumanJoints({ scene: r.scene }); toRest(r); POSES.reach_front(r); jl.apply(); r.scene.updateMatrixWorld(true);
  const up1 = measure(r, d, sets, skin(d)).joints.shoulder_l.p05;
  assert(up0 < 0.5 && up1 > up0 + ROLL_GAIN, `self-test: a shoulder wrung by an overhead reach reads as collapsing (p05 ${up0.toFixed(3)}) and the layer lifts it (${up1.toFixed(3)})`);
  console.log('self-test: a wrung wrist, a point pulled to the foot and a shoulder wrung overhead are all caught');
}
await selfTest();
if (selfTestOnly) process.exit(0);

// ---- every body, every level --------------------------------------------------------------------
const ASSETS = (await fs.readdir(new URL('assets/humans/web/', here))).filter((f) => f.endsWith('.lod0.glb')).map((f) => f.slice(0, -9)).filter((a) => a !== 'c4d_fixture').sort();
assert(ASSETS.length >= 35, `bodies: ${ASSETS.length}`);
// --only NAME[,NAME] measures some bodies (a quicker look; the gate runs them all).
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
if (only) ASSETS.splice(0, ASSETS.length, ...ASSETS.filter((a) => only.includes(a)));
const failures = [];
const rows = [];
let failed = 0;
const fail = (m) => { failed++; if (failures.length < 60) failures.push(m); };
let rigs = 0, posed = 0, clipFrames = 0, clipActed = 0, clipTurn = 0, worstHand = { m: 0, deg: 0, at: '' };
const gains = { wrist: [], pair: [], arm: [] }, stretchRows = [], growth = [], rollSpikes = { before: 0, after: 0 };
const volume = { rows: {}, stretch: 0 };
const live = { beats: 0, acted: 0, turn: 0, wrist0: 1, wrist1: 1, arms: 0, armsBetter: 0, armsWorse: 0, armWorst: 0 };
const HOLDS = [...new Map(Object.entries(GOODS).filter(([, g]) => g.hold).map(([k, g]) => [JSON.stringify(g.hold), [k, g.hold]])).values()];
const BEATS = [
  { name: 'greeting', frames: 40, start: (a) => a?.greet() },
  { name: 'talking', frames: 40, start: (a) => a?.setTalk(true), end: (a) => a?.setTalk(false) },
  { name: 'hands on the hips', frames: 40, start: (a) => a?.setPose('hips') },
  { name: 'hands behind the back', frames: 40, start: (a) => a?.setPose('behind') },
  ...HOLDS.map(([k, hold]) => ({ name: `carrying a ${k}`, frames: 30, start: (a) => { a?.setPose('rest'); a?.setCarry(hold); }, end: (a) => a?.setCarry(null) })),
];
const t0 = Date.now();
for (const asset of ASSETS) {
  for (let lod = 0; lod < 4; lod++) {
    const r = await load(asset, lod);
    const at = `${asset} lod${lod}`;
    rigs++;
    // 1. the 56-joint contract, and every clip binds.
    for (const m of r.meshes) if (m.skeleton.bones.length !== 56) fail(`${at}: ${m.name} is skinned to ${m.skeleton.bones.length} joints, not 56`);
    if (!r.skins.length) { fail(`${at}: no skin mesh`); continue; }
    for (const clip of r.gltf.animations) {
      for (const t of clip.tracks) { const n = t.name.slice(0, t.name.lastIndexOf('.')); if (!r.bones.has(n)) fail(`${at}: clip ${clip.name} track ${t.name} binds to no bone`); }
    }
    const joints = createHumanJoints({ scene: r.scene });
    if (!joints.bound) { fail(`${at}: the joint layer does not bind`); continue; }
    // In the bind pose there is nothing to share: the layer reads the bind from the skin, not the pose.
    toRest(r);
    if (joints.apply()) fail(`${at}: the joint layer changes the bind pose`);
    joints.unwind();
    // Bound on a posed figure it reads the same bind.
    toRest(r); POSES.stride(r); joints.bind(r.scene); toRest(r);
    if (joints.apply()) fail(`${at}: the joint layer, bound on a posed figure, changes the bind pose`);
    joints.unwind();
    toRest(r);
    const datas = r.skins.map((m) => skinData(m));
    const setsOf = datas.map((d) => { toRest(r); return blendSets(r, d); });
    // 7. the bind pose is drawn as it is.
    for (const d of datas) { const a = skin(d, undefined, true); let far = 0; for (let i = 0; i < a.length; i++) far = Math.max(far, Math.abs(a[i] - d.bind[i])); if (far > 2e-5) fail(`${at}: keeping the joints' thickness moves the bind pose ${(far * 1000).toFixed(3)} mm`); }
    for (const [pose, fn] of Object.entries(POSES)) {
      toRest(r); fn(r); r.scene.updateMatrixWorld(true);
      const before = datas.map((d, k) => measure(r, d, setsOf[k], skin(d)));
      const hands0 = handState(r), q0 = boneQ(r);
      joints.apply();
      r.scene.updateMatrixWorld(true);
      const hands1 = handState(r);
      const after = datas.map((d, k) => measure(r, d, setsOf[k], skin(d)));
      posed++;
      // 2. hands kept, and unwind takes back exactly.
      const drift = handDrift(hands0, hands1);
      if (drift.m > worstHand.m || drift.deg > worstHand.deg) worstHand = { ...drift, at: `${at} ${pose}` };
      if (drift.m > HAND_M || drift.deg > HAND_DEG) fail(`${at} ${pose}: a hand moved ${(drift.m * 1000).toFixed(4)} mm / ${drift.deg.toFixed(4)} deg`);
      // 7. as drawn: the bent joints kept to their thickness.
      datas.forEach((d, k) => {
        const D = measure(r, d, setsOf[k], skin(d, undefined, true)), A = after[k];
        if (D.nan) fail(`${at} ${pose}: ${D.nan} drawn skin coordinates are not numbers`);
        if (D.maxStretch > VOLUME_STRETCH * Math.max(A.maxStretch, SPIKE)) fail(`${at} ${pose}: keeping the joints' thickness stretches a skin edge ${D.maxStretch.toFixed(2)} times (${A.maxStretch.toFixed(2)} without)`);
        volume.stretch = Math.max(volume.stretch, D.maxStretch / Math.max(A.maxStretch, SPIKE));
        for (const [name, x] of Object.entries(D.joints)) {
          if (!/^(knee|hip|elbow)/.test(name)) continue;
          const key = `${pose} ${name.split('_')[0]}`, was = A.joints[name].p05;
          (volume.rows[key] ??= []).push([was, x.p05]);
          if (x.p05 < VOLUME_FLOOR) fail(`${at} ${pose} ${name}: drawn at ${x.p05.toFixed(3)} of its thickness, under ${VOLUME_FLOOR}`);
          if (x.p05 < was - 1e-3) fail(`${at} ${pose} ${name}: keeping its thickness thins it, ${was.toFixed(3)} to ${x.p05.toFixed(3)}`);
        }
      });
      joints.unwind();
      const q1 = boneQ(r);
      if (q0.some((q, i) => q.x !== q1[i].x || q.y !== q1[i].y || q.z !== q1[i].z || q.w !== q1[i].w)) fail(`${at} ${pose}: unwind does not restore the pose exactly`);
      for (let k = 0; k < datas.length; k++) {
        const B = before[k], A = after[k];
        if (B.nan || A.nan) fail(`${at} ${pose}: ${A.nan || B.nan} skin coordinates are not numbers`);
        // 4. no new spike.
        let newSpikes = 0;
        for (let e = 0; e < A.spikes.length; e++) {
          if (!A.spikes[e] || B.spikes[e]) continue;
          // Smooth skin pulled out into a spike; or an edge a bend already stretched near one (a
          // crease) pulled past it by more than GROW of its length.
          if (B.stretch[e] < CREASE || A.stretch[e] > GROW * B.stretch[e]) newSpikes++;
          else growth.push(A.stretch[e] / B.stretch[e]);
        }
        // An upper arm's turn spread down the arm (ROLL) moves the wrung band from the shoulder to
        // the elbow and wrist: there a skin's spikes may move with it, but never grow in number.
        const count = (S) => S.spikes.reduce((x, y) => x + y, 0);
        if (ROLL_POSES.has(pose)) { rollSpikes.before += count(B); rollSpikes.after += count(A); if (count(A) > count(B)) fail(`${at} ${pose}: spreading the upper arm's turn leaves ${count(A)} spiked skin edges, more than its ${count(B)}`); }
        else if (newSpikes) fail(`${at} ${pose}: the joint layer pulls out ${newSpikes} skin edges past their neighbours`);
        stretchRows.push({ pose, before: B.maxStretch, after: A.maxStretch, spikes: B.spikes.reduce((x, y) => x + y, 0) });
        for (const [name, b] of Object.entries(B.joints)) {
          const a = A.joints[name];
          rows.push({ asset, lod, pose, mesh: datas[k].mesh.name, joint: name, points: b.points, before: +b.p05.toFixed(4), after: +a.p05.toFixed(4) });
          const twist = pose === 'pronate' || pose === 'supinate', rolled = ROLL_POSES.has(pose);
          // 3. never worse; on a turned wrist the elbow takes the forearm's share, at a bounded cost;
          //    on an upper arm turned about itself elbow and wrist take theirs, kept above a floor.
          if (rolled && /^(elbow|wrist)/.test(name)) { if (a.p05 < ROLL_FLOOR) fail(`${at} ${pose} ${name}: the upper arm's turn spread down the arm leaves it at ${a.p05.toFixed(3)}, under ${ROLL_FLOOR}`); }
          else if (twist && name.startsWith('elbow')) { if (a.p05 < b.p05 - ELBOW_COST) fail(`${at} ${pose} ${name}: the forearm's share of the turn wrings the elbow from ${b.p05.toFixed(3)} to ${a.p05.toFixed(3)}`); }
          else if (a.p05 < b.p05 - KEEP) fail(`${at} ${pose} ${name}: the joint layer collapses it from ${b.p05.toFixed(3)} to ${a.p05.toFixed(3)}`);
          if (twist && name.startsWith('wrist')) {
            gains.wrist.push(a.p05 - b.p05);
            const e = `elbow${name.slice(5)}`, worst0 = Math.min(b.p05, B.joints[e].p05), worst1 = Math.min(a.p05, A.joints[e].p05);
            gains.pair.push(worst1 - worst0);
            if (worst1 < worst0 + PAIR_GAIN) fail(`${at} ${pose}: the forearm's worse joint (${name}, ${e}) goes from ${worst0.toFixed(3)} only to ${worst1.toFixed(3)}`);
          }
          if (rolled && name.startsWith('shoulder')) {
            const x = name.slice(8), arm = (J) => Math.min(J[`shoulder${x}`].p05, J[`elbow${x}`].p05, J[`wrist${x}`].p05);
            gains.arm.push(arm(A.joints) - arm(B.joints));
            if (arm(A.joints) < arm(B.joints) + ROLL_GAIN) fail(`${at} ${pose}: the arm's worst joint goes from ${arm(B.joints).toFixed(3)} only to ${arm(A.joints).toFixed(3)}`);
          }
        }
      }
    }
    // 3b. the town's own arm layers (human-life.js, human-actions.js) over the idle, as humans.js
    //     runs them, at the nearest level: greeting, hands on the hips and behind the back, talking,
    //     and every hold the jaunts hand out; at each beat's end the layer runs as humans.js runs it.
    if (lod === 0) {
      const root = new THREE.Group(); root.add(r.scene);
      const idle = r.gltf.animations.find((a) => a.name === 'idle_natural_v1') ?? r.gltf.animations.find((a) => a.name === 'idle') ?? r.gltf.animations[0];
      const dress = /adult_dress_v1|"skirt":\s*true/.test(r.scene.userData?.chicago4d_human?.wardrobe_assembly_json ?? '');
      toRest(r);
      const mixer = new THREE.AnimationMixer(r.scene);
      if (idle) mixer.clipAction(idle).play();
      const life = createHumanLife({ id: `joints:${asset}`, scene: r.scene });
      const acts = createHumanActions({ id: `joints:${asset}`, scene: r.scene, greeting: dress ? 'nod' : 'brow', skirt: dress });
      const viewer = new THREE.Vector3(0, 1.6, 2.2);
      // T-4560. Match the clip and grip information passed by HumanActor.
      // A free stance and an arm reaching for a fixed grip differ at the shoulder.
      const opts = { state: 'standing', root, viewer, naturalStanding: idle?.name === 'idle_natural_v1' };
      for (const beat of BEATS) {
        beat.start?.(acts);
        opts.busy = !!(acts?.carrying || acts?.held);
        for (let f = 0; f < beat.frames; f++) {
          life?.unwind();
          joints.unwind();
          mixer.update(1 / 30);
          life?.apply(1 / 30, opts);
          acts?.apply(1 / 30, opts);
          if (f < beat.frames - 1) { joints.apply(); continue; }
          r.scene.updateMatrixWorld(true);
          const B = measure(r, datas[0], setsOf[0], skin(datas[0])), h0 = handState(r);
          const lo0 = ['l', 'r'].map((x) => r.bone(`lowerarm_${x}`).quaternion.clone());
          const acted = joints.apply();
          r.scene.updateMatrixWorld(true);
          const A = measure(r, datas[0], setsOf[0], skin(datas[0])), drift = handDrift(h0, handState(r));
          if (drift.m > HAND_M || drift.deg > HAND_DEG) fail(`${at} ${beat.name}: a hand moved ${(drift.m * 1000).toFixed(4)} mm / ${drift.deg.toFixed(4)} deg`);
          live.beats++;
          if (acted) live.acted++;
          live.turn = Math.max(live.turn, ...['l', 'r'].map((x, i) => r.bone(`lowerarm_${x}`).quaternion.angleTo(lo0[i]) / DEG));
          for (const x of ['l', 'r']) {
            const w0 = B.joints[`wrist_${x}`].p05, w1 = A.joints[`wrist_${x}`].p05, e0 = B.joints[`elbow_${x}`].p05, e1 = A.joints[`elbow_${x}`].p05;
            const s0 = B.joints[`shoulder_${x}`]?.p05 ?? 1, s1 = A.joints[`shoulder_${x}`]?.p05 ?? 1;
            const arm0 = Math.min(s0, e0, w0), arm1 = Math.min(s1, e1, w1);
            live.arms++;
            if (arm1 > arm0 + 0.003) live.armsBetter++; else if (arm1 < arm0 - 0.003) live.armsWorse++;
            live.armWorst = Math.min(live.armWorst, arm1 - arm0);
            if (arm1 < arm0 - ARM_KEEP) fail(`${at} ${beat.name}: the ${x === 'l' ? 'left' : 'right'} arm's worst joint (shoulder, elbow, wrist) goes from ${arm0.toFixed(3)} to ${arm1.toFixed(3)}`);
            live.wrist0 = Math.min(live.wrist0, w0); live.wrist1 = Math.min(live.wrist1, w1);
            // The forearm's worse joint: held to 0.005 where it is the arm's worst, to KEEP where the
            // shoulder is worse (the upper arm's turn spread down a straight arm, ROLL).
            if (Math.min(w1, e1) < Math.min(w0, e0) - (Math.min(w0, e0) <= s0 ? 0.005 : KEEP)) fail(`${at} ${beat.name}: the ${x === 'l' ? 'left' : 'right'} forearm's worse joint goes from ${Math.min(w0, e0).toFixed(3)} to ${Math.min(w1, e1).toFixed(3)}`);
            if (w1 < w0 - KEEP) fail(`${at} ${beat.name}: the ${x === 'l' ? 'left' : 'right'} wrist goes from ${w0.toFixed(3)} to ${w1.toFixed(3)}`);
          }
        }
        beat.end?.(acts);
      }
      joints.unwind();
      mixer.uncacheRoot(r.scene);
      root.remove(r.scene);
    }
    // 2. through every clip's frames: hands kept, no NaN.
    const mixer = new THREE.AnimationMixer(r.scene);
    for (const clip of r.gltf.animations) {
      toRest(r);
      const action = mixer.clipAction(clip); action.reset().play();
      for (let f = 0; f < 6; f++) {
        mixer.setTime((f / 6) * clip.duration);
        r.scene.updateMatrixWorld(true);
        const h0 = handState(r), lo0 = [r.bone('lowerarm_l').quaternion.clone(), r.bone('lowerarm_r').quaternion.clone()];
        if (joints.apply()) clipActed++;
        clipTurn = Math.max(clipTurn, ...['l', 'r'].map((x, i) => r.bone(`lowerarm_${x}`).quaternion.angleTo(lo0[i]) / DEG));
        const h1 = handState(r);
        clipFrames++;
        const drift = handDrift(h0, h1);
        if (drift.m > worstHand.m || drift.deg > worstHand.deg) worstHand = { ...drift, at: `${at} ${clip.name}` };
        if (drift.m > HAND_M || drift.deg > HAND_DEG) fail(`${at} clip ${clip.name} frame ${f}: a hand moved ${(drift.m * 1000).toFixed(4)} mm / ${drift.deg.toFixed(4)} deg`);
        for (const b of r.bones.values()) { const q = b.quaternion; if (!Number.isFinite(q.x + q.y + q.z + q.w)) { fail(`${at} clip ${clip.name}: ${b.name} not a number`); break; } }
        joints.unwind();
      }
      action.stop();
    }
    mixer.uncacheRoot(r.scene);
  }
}
const median = (a) => pct(a, 0.5);
const summary = {
  townLayers: { beats: live.beats, acted: live.acted, mostForearmTurnDeg: +live.turn.toFixed(2), worstWrist: { before: +live.wrist0.toFixed(4), after: +live.wrist1.toFixed(4) },
    arms: { measured: live.arms, better: live.armsBetter, worse: live.armsWorse, mostLost: +(-live.armWorst).toFixed(4) } },
  rigs, posed, clipFrames,
  clips: { framesActed: clipActed, mostForearmTurnDeg: +clipTurn.toFixed(2) },
  wristGain: { median: +median(gains.wrist).toFixed(4), min: +Math.min(...gains.wrist).toFixed(4) },
  forearmWorstJointGain: { median: +median(gains.pair).toFixed(4), min: +Math.min(...gains.pair).toFixed(4) },
  worstHand: { mm: +(worstHand.m * 1000).toFixed(6), deg: +worstHand.deg.toFixed(6), at: worstHand.at },
  reachOverheadArmGain: { median: +median(gains.arm).toFixed(4), min: +Math.min(...gains.arm).toFixed(4) },
  reachOverheadSpikes: rollSpikes,
  layer: { WRIST, BEND, ROLL },
  drawnThickness: { floor: VOLUME_FLOOR, worstStretchGrowth: +volume.stretch.toFixed(3) },
  crossings: { edges: growth.length, worstGrowth: growth.length ? +Math.max(...growth).toFixed(3) : 1 },
};
// Per pose and joint, over all bodies and levels: the median and worst p05 before and after.
const table = {};
for (const row of rows) { const k = `${row.pose}|${row.joint.slice(0, -2)}`; (table[k] ??= { b: [], a: [] }); table[k].b.push(row.before); table[k].a.push(row.after); }
console.log('pose              joint     before median/min   after median/min');
for (const [k, v] of Object.entries(table).sort()) {
  const [pose, joint] = k.split('|');
  console.log(`${pose.padEnd(17)} ${joint.padEnd(9)} ${median(v.b).toFixed(3)} / ${Math.min(...v.b).toFixed(3)}       ${median(v.a).toFixed(3)} / ${Math.min(...v.a).toFixed(3)}`);
}
for (const [k, v] of Object.entries(volume.rows)) {
  const a = median(v.map((x) => x[0])), b = median(v.map((x) => x[1]));
  if (a < 0.9 && b - a < VOLUME_GAIN * (1 - a)) fail(`${k}: drawn at ${b.toFixed(3)} of its thickness from ${a.toFixed(3)}, under ${VOLUME_GAIN} of the loss given back`);
}
console.log('as drawn          joint     thickness, bones alone median/min   kept (human-joint-volume.js)');
for (const [k, v] of Object.entries(volume.rows).sort()) {
  const [pose, joint] = k.split(' '), a = v.map((x) => x[0]), b = v.map((x) => x[1]);
  console.log(`${pose.padEnd(17)} ${joint.padEnd(9)} ${median(a).toFixed(3)} / ${Math.min(...a).toFixed(3)}                      ${median(b).toFixed(3)} / ${Math.min(...b).toFixed(3)}`);
}
console.log('pose              skin edge stretch, worst: before  after   spikes before (skins with any)');
for (const pose of Object.keys(POSES)) {
  const v = stretchRows.filter((x) => x.pose === pose);
  console.log(`${pose.padEnd(17)} ${' '.repeat(22)}${Math.max(...v.map((x) => x.before)).toFixed(2).padStart(6)}  ${Math.max(...v.map((x) => x.after)).toFixed(2).padStart(6)}   ${v.filter((x) => x.spikes).length}/${v.length}`);
}
if (gains.wrist.length && !(median(gains.wrist) >= WRIST_GAIN)) fail(`the wrist turn's median gain is ${median(gains.wrist).toFixed(3)}, under ${WRIST_GAIN}`);
if (gains.wrist.some((g) => g < 0)) fail(`a wrist turn's collapse is not lifted on ${gains.wrist.filter((g) => g < 0).length} skins`);
if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify({ summary, rows }, null, 1));
console.log(JSON.stringify(summary));
console.log(`${rigs} rigs, ${posed} poses, ${clipFrames} clip frames in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (failures.length) { console.error(failures.join("\n") + (failed > failures.length ? `\n... and ${failed - failures.length} more` : "")); process.exit(1); }
console.log('ok: every body and level keeps 56 joints and binds its clips; the joint layer keeps every hand, lifts every turned wrist and the worse of wrist and elbow, spreads an upper arm\'s turn down a straight arm (the arm\'s worst joint up), leaves no town arm worse, and pulls out no spike; and as drawn every bent knee, hip and elbow keeps its thickness');
