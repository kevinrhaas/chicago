// SPDX-License-Identifier: GPL-3.0-or-later
// T-4300 (People H14): independent lips, one-sided brows and mouth, and the lids' skin, on six
// real published heads with drawn teeth, speaking and blinking in neutral, greeting, smile,
// concentration and surprise. Measured in Node on the skinned, morphed vertices (CPU, the same
// formulas Three's shader applies): every state is reachable and distinct; neutral restores the
// source geometry exactly; teeth stay on their bones with the lips in front of them and their
// gums hidden; lips never cross; the lid margins (where a blink meets) do not move; and past
// four heads Full degrades nearest-first to the jaw, blink and pictured smile.
// What this cannot show: how it looks. The matched before/after views in motion and a GPU run
// remain the ticket's visual review.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url), vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', vendor).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: threeURL, shortCircuit: true } : next(s, c) });
const THREE = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', vendor));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const { surfaceFor, restMatrix, headFrame, shapeBlink, lidEdges } = await import(new URL('renderers/web/js/human-skin.js', here));
const { createMouth, lipRim, LIP_RIM, LIP_ARCS, drawnTeeth, drawnLook, teethGeometry } = await import(new URL('renderers/web/js/human-mouth.js', here));
const { createExpressionPool, createHumanExpression, expressionCost, EXPRESSION_TARGETS, EXPRESSION_LIMITS, setUltraExpressionBudget } = await import(new URL('renderers/web/js/human-expression.js', here));
const { createLipDriver } = await import(new URL('renderers/web/js/human-visemes.js', here));
const { PEOPLE_ULTRA } = await import(new URL('renderers/web/js/device-profile.js', here));
const { ARTICULATION_TARGETS, ARTICULATION_LIMITS } = await import(new URL('renderers/web/js/human-face-articulation.js', here));
const { dressHair, metricSurface } = await import(new URL('renderers/web/js/human-hair.js', here));
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const warn = console.warn; console.warn = (...a) => { if (!/Couldn't load texture/.test(String(a[0]))) warn(...a); };

const HEADS = ['settler_1812', 'glessner_frances_m_1904', 'child_boy_1812', 'potawatomi_woman_1812', 'glessner_john_j_1904', 'ryan_kate_1904_cook'];
const STATES = ['neutral', 'greeting', 'smile', 'concentration', 'surprise'];
const HZ = 60, MM = 1000;
/** Floors, metres. Clearances are the least over every sampled frame of every head and state. */
const FLOOR = Object.freeze({ gum_m: .001, front_m: .001, lips_m: .0002, margin_m: .00015, attached_m: 1e-6 });

function bare(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const material of doc.materials ?? []) {
    delete material.normalTexture; delete material.occlusionTexture; delete material.emissiveTexture;
    if (material.pbrMetallicRoughness) { delete material.pbrMetallicRoughness.baseColorTexture; delete material.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const a = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([a, Buffer.alloc(-a.length & 3, 32)]), bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

/** A published lod0 head with its drawn teeth, its mouth, and (John) its facial hair cards. */
async function head(asset) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bare(await fs.readFile(new URL(`assets/humans/web/${asset}.lod0.glb`, here))), '');
  const root = gltf.scene; root.updateMatrixWorld(true);
  let skin = null;
  root.traverse(o => { if (!skin && o.isSkinnedMesh && surfaceFor(o.material) === 'skin') skin = o; });
  assert(skin, `${asset}: a skin`);
  shapeBlink(skin, root);
  const R = restMatrix(skin, root), look = drawnLook({ id: `h14:${asset}`, age: 40 });
  const strips = drawnTeeth(skin.geometry, { metres: R, look });
  assert(strips, `${asset}: drawn teeth`);
  const g = teethGeometry(skin.geometry, { metres: R, apart: true, strips: strips.map(row => ({ strip: row.strip, bone: skin.skeleton.bones.findIndex(b => b.name === row.bone) })) });
  const teeth = new THREE.SkinnedMesh(g, skin.material); teeth.userData.chiTeeth = true;
  teeth.position.copy(skin.position); teeth.quaternion.copy(skin.quaternion); teeth.scale.copy(skin.scale);
  teeth.bind(skin.skeleton, skin.bindMatrix); skin.parent.add(teeth);
  const hair = asset === 'glessner_john_j_1904' ? dressHair(root, { lod: 0, person: 'glessner_john_j', year: 1904 }) : null;
  const mouth = createMouth({ id: asset, scene: root }); root.userData.chiMouth = mouth;
  root.updateMatrixWorld(true);
  // The lips' inner edge, with which of LIP_RIM each vertex is, and whose lip.
  const uv = skin.geometry.attributes.uv, f = headFrame(skin, root), last = LIP_RIM.length - 1;
  const rim = Array.from(lipRim(uv), i => {
    let k = -1, d = Infinity;
    LIP_RIM.forEach(([u, w], j) => { const e = Math.hypot(uv.getX(i) - u, uv.getY(i) - w); if (e < d) { d = e; k = j; } });
    const lower = k >= LIP_ARCS.lower[0] && k <= LIP_ARCS.lower[1], upper = k <= LIP_ARCS.upper || k >= last - LIP_ARCS.upper;
    return { i, k, lower, upper };
  });
  const margins = new Set(); for (const e of lidEdges(metricSurface(skin, root), f)) { margins.add(e.a); margins.add(e.b); }
  const blink = ['eyeBlinkLeft', 'eyeBlinkRight'].map(name => skin.morphTargetDictionary[name]);
  return { asset, root, skin, teeth, hair, mouth, f, rim, margins, blink, strips };
}
function snapshotOriginal(meshes) {
  return meshes.map(mesh => ({ mesh, geometry: mesh.geometry, names: { ...mesh.morphTargetDictionary }, count: mesh.morphTargetInfluences.length,
    positions: (mesh.geometry.attributes.position.array ?? mesh.geometry.attributes.position.data.array).slice(),
    targets: mesh.geometry.morphAttributes.position.slice() }));
}
function exactOriginal(saved, what) {
  for (const s of saved) {
    assert.equal(s.mesh.geometry, s.geometry, `${what}: the source geometry is back`);
    assert.deepEqual(s.mesh.morphTargetDictionary, s.names, `${what}: the source's target names are back`);
    assert.equal(s.mesh.morphTargetInfluences.length, s.count, `${what}: the source's target count is back`);
    assert.deepEqual(s.mesh.geometry.attributes.position.array ?? s.mesh.geometry.attributes.position.data.array, s.positions, `${what}: positions unchanged`);
    assert.deepEqual(s.mesh.geometry.morphAttributes.position, s.targets, `${what}: targets unchanged`);
  }
}
const meshesOf = h => [h.skin, h.teeth, ...(h.hair?.face ? [h.hair.face] : [])];

const v = new THREE.Vector3();
/** A vertex's posed place (morphs and bones), in the head's rest frame: [x, y, z] metres. */
function posed(mesh, i, f) {
  mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(f.o);
  return [v.dot(f.x), v.dot(f.y), v.dot(f.z)];
}
/** Linear interpolation along a row of points sorted by x. */
function along(row, x, c) {
  if (x <= row[0][0]) return row[0][c];
  for (let j = 1; j < row.length; j++) if (x <= row[j][0]) { const t = (x - row[j - 1][0]) / (row[j][0] - row[j - 1][0]); return row[j - 1][c] + t * (row[j][c] - row[j - 1][c]); }
  return row[row.length - 1][c];
}
/**
 * The mouth now: the least distance from each upper-lip edge point up to the upper teeth's gum,
 * from each lower-lip edge point down to the lower teeth's gum, of each edge point in front of
 * its own row of teeth, and between the two lips' edges (across the middle three quarters of
 * the mouth, where the lips meet; their corners belong to both).
 */
function mouthNow(h) {
  const { f, teeth } = h, cols = h.strips[0].strip.cols;
  const rows = [0, 1, 2, 3].map(r => Array.from({ length: cols }, (_, c) => posed(teeth, r * cols + c, f)));
  const [upperGum, upperEdge, lowerEdge, lowerGum] = rows;
  const lips = h.rim.map(p => ({ ...p, at: posed(h.skin, p.i, f) }));
  const xs = lips.map(p => p.at[0]), half = (Math.max(...xs) - Math.min(...xs)) / 2, mid = (Math.max(...xs) + Math.min(...xs)) / 2;
  const middle = lips.filter(p => Math.abs(p.at[0] - mid) < .75 * half);
  let gum = Infinity, front = Infinity, between = Infinity;
  for (const p of middle) {
    const [x, y, z] = p.at;
    if (p.upper && !p.lower) {
      gum = Math.min(gum, along(upperGum, x, 1) - y);
      front = Math.min(front, z - Math.max(along(upperGum, x, 2), along(upperEdge, x, 2)));
    }
    if (p.lower && !p.upper) {
      gum = Math.min(gum, y - along(lowerGum, x, 1));
      front = Math.min(front, z - Math.max(along(lowerGum, x, 2), along(lowerEdge, x, 2)));
    }
  }
  const up = middle.filter(p => p.upper && !p.lower).map(p => p.at).sort((a, b) => a[0] - b[0]);
  const down = middle.filter(p => p.lower && !p.upper).map(p => p.at).sort((a, b) => a[0] - b[0]);
  for (const p of down) if (p[0] >= up[0][0] && p[0] <= up[up.length - 1][0]) between = Math.min(between, along(up, p[0], 1) - p[1]);
  return { gum, front, between };
}
/** Each tooth's place in its own bone's frame: unchanged while the teeth are attached. */
function teethInBones(h) {
  const g = h.teeth.geometry, si = g.attributes.skinIndex, out = [], m = new THREE.Matrix4();
  for (let i = 0; i < g.attributes.position.count; i++) {
    h.teeth.getVertexPosition(i, v).applyMatrix4(h.teeth.matrixWorld);
    v.applyMatrix4(m.copy(h.skin.skeleton.bones[si.getX(i)].matrixWorld).invert());
    out.push(v.toArray());
  }
  return out;
}
/** Mean posed movement (mm, along the head's up) of a set of skin vertices from `rest`. */
function rise(h, ids, rest) { let s = 0; for (const i of ids) s += posed(h.skin, i, h.f)[1] - rest.get(i)[1]; return s / ids.length * MM; }
/** The face's landmark sets, from rest positions in the head frame. */
function regions(h) {
  const p = h.skin.geometry.attributes.position, R = restMatrix(h.skin, h.root), out = { browL: [], browR: [], innerL: [], innerR: [], lidL: [], lidR: [], cornerL: [], cornerR: [] };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(R).sub(h.f.o);
    const x = v.dot(h.f.x), y = v.dot(h.f.y), z = v.dot(h.f.z), ax = Math.abs(x), side = x > 0 ? 'L' : 'R';
    if (z < -.02) continue;
    if (y > .012 && y < .03 && ax > .012 && ax < .045) out[`brow${side}`].push(i);
    if (y > .008 && y < .025 && ax > .012 && ax < .025) out[`inner${side}`].push(i);
    if (y > -.0145 && y < -.009 && ax > .02 && ax < .042) out[`lid${side}`].push(i);
  }
  out.upperLip = h.rim.filter(r => r.upper && !r.lower && (r.k <= 5 || r.k >= LIP_RIM.length - 6)).map(r => r.i);
  out.lowerLip = h.rim.filter(r => r.lower && !r.upper && r.k >= 17 && r.k <= 21).map(r => r.i);
  for (const r of h.rim) if (r.k >= 11 && r.k <= 14 || r.k >= LIP_RIM.length - 15 && r.k <= LIP_RIM.length - 12) {
    v.fromBufferAttribute(p, r.i).applyMatrix4(R).sub(h.f.o); (v.dot(h.f.x) > 0 ? out.cornerL : out.cornerR).push(r.i);
  }
  for (const [k, ids] of Object.entries(out)) assert(ids.length >= 2, `${h.asset}: region ${k} is represented`);
  return out;
}
function restOf(h) { h.root.updateMatrixWorld(true); const m = new Map(), n = h.skin.geometry.attributes.position.count; for (let i = 0; i < n; i++) m.set(i, posed(h.skin, i, h.f)); return m; }
const speechAt = t => ({ upper: .8 * Math.max(0, Math.sin(2 * Math.PI * 3.6 * t)), lower: .9 * Math.max(0, Math.sin(2 * Math.PI * 3.6 * t + 1.3)), round: .6 * Math.max(0, Math.sin(2 * Math.PI * 1.1 * t)) });
/** Natural blinks: shut for 0.15 s every 0.8 s, peaking at exactly 1. */
const blinkAt = t => { const u = (t % .8) / .15; return u < 1 ? 1 - Math.abs(2 * u - 1) : 0; };
function command(x, state) {
  if (state === 'neutral') return x.clear({ transition_s: .3 });
  if (state === 'greeting') return x.greet();
  if (state === 'smile') return x.set('smile', { intensity: .8, transition_s: .35 });
  return x.set(state, { intensity: .8 });
}
const big = (options = {}) => createExpressionPool({ detail: 'full', maxBytes: 256 * 1024 ** 2, ...options });

const heads = [];
for (const asset of HEADS) heads.push(await head(asset));
const report = { heads: [], states: {}, clearance: { gum_mm: Infinity, front_mm: Infinity, between_mm: Infinity, teeth_drift_m: 0, margin_mm: 0 }, pools: {} };

// 1. Costs. The articulated set costs more; the six fields' price is unchanged.
for (const h of heads) {
  const plain = expressionCost(h.root), rich = expressionCost(h.root, { articulated: true });
  assert(rich.bytes > plain.bytes && rich.meshes === plain.meshes);
  report.heads.push({ asset: h.asset, vertices: plain.vertices, meshes: plain.meshes, plain_mib: +(plain.bytes / 1024 ** 2).toFixed(2), articulated_mib: +(rich.bytes / 1024 ** 2).toFixed(2) });
  h.plain = plain; h.rich = rich;
}

// 2. The fields themselves: only the front of the face moves, by bounded millimetres, with
// no flipped normal; the teeth take none; the lid margins (a blink's contact) stay put.
for (const h of heads) {
  const pool = big(), x = createHumanExpression({ id: h.asset, scene: h.root, pool });
  x.set('smile', { transition_s: 0 }); x.apply(0, { near: true, distance: 1 });
  assert(x.admitted && x.snapshot().articulated, `${h.asset}: a Full pool with spare bytes articulates`);
  const R = restMatrix(h.skin, h.root), R3 = new THREE.Matrix3().setFromMatrix4(R), p = h.skin.geometry.attributes.position, n = h.skin.geometry.attributes.normal, d = new THREE.Vector3();
  for (const name of ARTICULATION_TARGETS) {
    const k = h.skin.morphTargetDictionary[name], t = h.skin.geometry.morphAttributes.position[k], tn = h.skin.geometry.morphAttributes.normal[k];
    let most = 0, margin = 0;
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(t, i).applyMatrix3(R3); const m = d.length(); most = Math.max(most, m);
      v.fromBufferAttribute(p, i).applyMatrix4(R).sub(h.f.o);
      const at = [v.dot(h.f.x), v.dot(h.f.y), v.dot(h.f.z)];
      if (at[1] < -.15 || at[2] < -.045 || Math.abs(at[0]) > .09) assert.equal(m, 0, `${h.asset} ${name}: only the front face moves`);
      if (h.margins.has(i)) margin = Math.max(margin, m);
      for (const sign of [1, -1]) {
        const base = new THREE.Vector3().fromBufferAttribute(n, i), turned = base.clone().addScaledVector(new THREE.Vector3().fromBufferAttribute(tn, i), sign);
        if (base.lengthSq() > .5) assert(turned.dot(base) > .4, `${h.asset} ${name}: no flipped normal`);
      }
    }
    assert(most > 0 && most < .004, `${h.asset} ${name}: bounded (${most})`);
    assert(margin < FLOOR.margin_m, `${h.asset} ${name}: the lid margins stay where a blink meets them (${margin})`);
    report.clearance.margin_mm = Math.max(report.clearance.margin_mm, +(margin * MM).toFixed(4));
  }
  for (const name of [...EXPRESSION_TARGETS, ...ARTICULATION_TARGETS]) {
    const t = h.teeth.geometry.morphAttributes.position[h.teeth.morphTargetDictionary[name]];
    assert(t.array.every(value => value === 0), `${h.asset} ${name}: teeth are carried by bones alone`);
  }
  assert.equal(h.teeth.geometry.morphAttributes.position.length, h.skin.geometry.morphAttributes.position.length, 'skin and teeth keep one program');
  if (h.hair?.face) for (const name of ARTICULATION_TARGETS) assert(h.hair.face.morphTargetDictionary[name] !== undefined, 'facial hair cards follow the lips and brows');
  x.clear({ transition_s: 0 }); x.apply(0, { near: true, distance: 1 }); x.dispose();
}

// 3. Five states, speaking and blinking, one head at a time in a roomy Full pool.
for (const h of heads) {
  const saved = snapshotOriginal(meshesOf(h)), rest = restOf(h), zone = regions(h), bones0 = teethInBones(h);
  const pool = big(), x = createHumanExpression({ id: h.asset, scene: h.root, pool });
  const settle = (seconds, { talk = 0, speak = false, blink = false } = {}) => {
    let t = 0, frame = 0;
    for (; t < seconds; t += 1 / HZ, frame++) {
      x.speak(speak ? speechAt(t) : null);
      x.apply(1 / HZ, { near: true, distance: 1 });
      h.mouth.apply(1 / HZ, { talk });
      if (blink) {
        const natural = blinkAt(t), shut = x.composeBlink(natural, 0);
        if (natural === 1) assert.equal(shut, 1, `${h.asset}: a blink shuts fully`);
        for (const k of h.blink) h.skin.morphTargetInfluences[k] = shut;
      }
      if (frame % 3 === 0) {
        h.root.updateMatrixWorld(true);
        const m = mouthNow(h), c = report.clearance;
        c.gum_mm = Math.min(c.gum_mm, m.gum * MM); c.front_mm = Math.min(c.front_mm, m.front * MM); c.between_mm = Math.min(c.between_mm, m.between * MM);
        assert(m.gum >= FLOOR.gum_m, `${h.asset}: the teeth's gums stay behind the lips (${m.gum})`);
        assert(m.front >= FLOOR.front_m, `${h.asset}: the lips stay in front of the teeth (${m.front})`);
        assert(m.between >= FLOOR.lips_m, `${h.asset}: the lips never cross (${m.between})`);
        const bones = teethInBones(h);
        for (let i = 0; i < bones.length; i++) c.teeth_drift_m = Math.max(c.teeth_drift_m, Math.hypot(bones[i][0] - bones0[i][0], bones[i][1] - bones0[i][1], bones[i][2] - bones0[i][2]));
      }
    }
    for (const k of h.blink) h.skin.morphTargetInfluences[k] = 0;
    h.root.updateMatrixWorld(true);
  };
  const shapes = new Map();
  for (const state of STATES) {
    assert(command(x, state) !== false, `${state} is a command`);
    // A greeting holds for 1.5 s after its 0.45 s rise, then lets go by itself.
    settle(state === 'greeting' ? .9 : 1.6, { talk: 1, speak: true, blink: true });
    // The expression alone, speech released and the talk's jaw at rest: what the state itself does.
    settle(.4);
    const s = x.snapshot();
    const m = { admitted: s.admitted, articulated: s.articulated, browL: rise(h, zone.browL, rest), browR: rise(h, zone.browR, rest), inner: (rise(h, zone.innerL, rest) + rise(h, zone.innerR, rest)) / 2,
      cornerL: rise(h, zone.cornerL, rest), cornerR: rise(h, zone.cornerR, rest), upperLip: rise(h, zone.upperLip, rest), lowerLip: rise(h, zone.lowerLip, rest),
      lid: (rise(h, zone.lidL, rest) + rise(h, zone.lidR, rest)) / 2 };
    for (const k of Object.keys(m)) if (typeof m[k] === 'number') m[k] = +m[k].toFixed(3);
    shapes.set(state, m);
    (report.states[state] ??= []).push({ asset: h.asset, ...m });
    if (state === 'neutral') {
      // Speech held the face; once it and the expression let go, the source is back exactly.
      for (let i = 0; i < 3; i++) x.apply(1 / HZ, { near: true, distance: 1 });
      assert(!x.admitted && pool.snapshot().bytes === 0, `${h.asset}: neutral releases its geometry`);
      exactOriginal(saved, `${h.asset} neutral after speech`);
      for (const k of ['browL', 'browR', 'cornerL', 'cornerR', 'upperLip', 'lowerLip', 'lid']) assert(Math.abs(m[k]) < 1e-6, `${h.asset}: neutral rests exactly (${k} ${m[k]})`);
    } else {
      assert(s.admitted && s.articulated, `${h.asset} ${state}: articulated`);
      x.clear({ transition_s: 0 }); x.speak(null); for (let i = 0; i < 3; i++) x.apply(1 / HZ, { near: true, distance: 1 });
      exactOriginal(saved, `${h.asset} ${state} back to neutral`);
      assert.equal(pool.snapshot().bytes, 0);
    }
  }
  const S = Object.fromEntries(shapes);
  assert(S.greeting.cornerL > .25 && S.greeting.cornerR > .25, `${h.asset}: a greeting lifts both lip corners`);
  assert(S.smile.cornerL > S.greeting.cornerL + .5 && S.smile.cornerR > S.greeting.cornerR + .5, `${h.asset}: a smile lifts them further than a greeting`);
  assert(S.smile.lid > .15, `${h.asset}: a smile lifts the lower lids' skin`);
  assert(S.concentration.inner < -.5, `${h.asset}: concentration lowers the inner brows`);
  assert(Math.abs(S.concentration.browL - S.concentration.browR) > .2, `${h.asset}: concentration sets one brow lower than the other`);
  assert(S.concentration.lid > .1, `${h.asset}: concentration narrows the eyes`);
  assert(S.surprise.browL > 1.2 && S.surprise.browR > 1.2, `${h.asset}: surprise lifts both brows`);
  assert(S.surprise.lid < -.1, `${h.asset}: surprise widens the eyes`);
  assert(S.surprise.lowerLip < -1, `${h.asset}: surprise drops the lower lip`);
  const keys = ['browL', 'browR', 'inner', 'cornerL', 'cornerR', 'upperLip', 'lowerLip', 'lid'];
  for (const a of STATES) for (const b of STATES) if (a < b) assert(keys.some(k => Math.abs(S[a][k] - S[b][k]) > .1), `${h.asset}: ${a} and ${b} differ`);
  x.dispose(); exactOriginal(saved, `${h.asset} disposed`);
}
report.clearance.teeth_drift_m = +report.clearance.teeth_drift_m.toExponential(2);
assert(report.clearance.teeth_drift_m < FLOOR.attached_m, 'the teeth stay on their bones');
for (const k of ['gum_mm', 'front_mm', 'between_mm']) report.clearance[k] = +report.clearance[k].toFixed(3);

// 4. Separate controls on one head: each lip alone, one brow or one corner alone, and speech
// over a held expression returning to that expression exactly.
{
  const h = heads[0], rest = restOf(h), zone = regions(h), x = createHumanExpression({ id: h.asset, scene: h.root, pool: big() });
  const hold = (fn) => { fn(); for (let i = 0; i < 2; i++) x.apply(1 / HZ, { near: true, distance: 1 }); h.root.updateMatrixWorld(true); };
  hold(() => x.speak({ upper: 1 }));
  assert(x.admitted && x.snapshot().articulated, 'speech alone admits the face');
  const up = { upper: rise(h, zone.upperLip, rest), lower: rise(h, zone.lowerLip, rest) };
  hold(() => x.speak({ lower: 1 }));
  const down = { upper: rise(h, zone.upperLip, rest), lower: rise(h, zone.lowerLip, rest) };
  assert(up.upper > 1.5 && Math.abs(up.lower) < .2, `the upper lip moves alone (${JSON.stringify(up)})`);
  assert(down.lower < -1.5 && Math.abs(down.upper) < .2, `the lower lip moves alone (${JSON.stringify(down)})`);
  hold(() => { x.speak(null); x.set('surprise', { transition_s: 0, intensity: .8, asymmetry: 0 }); });
  const even = rise(h, zone.browL, rest) - rise(h, zone.browR, rest);
  hold(() => x.set('surprise', { transition_s: 0, intensity: .8, asymmetry: 1 }));
  const left = rise(h, zone.browL, rest) - rise(h, zone.browR, rest);
  hold(() => x.set('surprise', { transition_s: 0, intensity: .8, asymmetry: -1 }));
  const right = rise(h, zone.browL, rest) - rise(h, zone.browR, rest);
  assert(Math.abs(even) < .05 && left > .5 && right < -.5, `brows are even, or either one higher (${even}, ${left}, ${right})`);
  hold(() => x.set('smile', { transition_s: 0, intensity: .8, asymmetry: 1 }));
  const smirk = rise(h, zone.cornerL, rest) - rise(h, zone.cornerR, rest);
  assert(smirk > .4, `one corner higher than the other (${smirk})`);
  const held = x.snapshot();
  for (let i = 0; i < 30; i++) { x.speak(speechAt(i / HZ)); x.apply(1 / HZ, { near: true, distance: 1 }); }
  assert.deepEqual(x.snapshot().articulation, held.articulation, 'speech never changes the expression\u2019s own lips');
  hold(() => x.speak(null));
  const k = h.skin.morphTargetDictionary;
  for (const name of ARTICULATION_TARGETS) assert.equal(h.skin.morphTargetInfluences[k[name]], held.articulation[ARTICULATION_TARGETS.indexOf(name)], `${name} returns to the expression's own weight`);
  report.controls = { upper_alone_mm: up, lower_alone_mm: down, brow_even_mm: +even.toFixed(4), brow_left_mm: +left.toFixed(3), brow_right_mm: +right.toFixed(3), smirk_mm: +smirk.toFixed(3) };
  x.dispose();
}

// 5. Six heads near at once. Full keeps four expressive heads, nearest first; the fifth and
// sixth keep their jaw, full blinks and their own source geometry. A Full budget of exactly
// four articulated heads admits four articulated heads.
const most = Math.max(...heads.map(h => h.rich.bytes));
for (const order of [[0, 1, 2, 3, 4, 5], [5, 3, 1, 0, 4, 2]]) {
  const saved = heads.map(h => snapshotOriginal(meshesOf(h)));
  const pool = createExpressionPool({ detail: 'full', maxBytes: 4 * most });
  const xs = heads.map(h => createHumanExpression({ id: h.asset, scene: h.root, pool }));
  xs.forEach(x => x.set('smile', { intensity: .8, transition_s: .3 }));
  const jaws = heads.map(() => 0);
  for (let frame = 0; frame < 40; frame++) for (const i of order) {
    xs[i].speak(speechAt(frame / HZ)); xs[i].apply(1 / HZ, { near: true, distance: 1 + i });
    // A voice's level drives each jaw (human-mouth.js say), deterministic for every head.
    heads[i].mouth.say(.5 + .5 * Math.sin(frame / 4 + i)).apply(1 / HZ, { talk: 1 }); jaws[i] = Math.max(jaws[i], heads[i].mouth.snapshot().jaw_deg);
    assert.equal(xs[i].composeBlink(1, .2), 1, 'every head blinks fully');
  }
  heads.forEach(h => h.mouth.say(null));
  const s = pool.snapshot(), admitted = xs.map(x => x.admitted), rich = xs.map(x => x.snapshot().articulated);
  assert.equal(s.heads, 4); assert(s.bytes <= s.max_bytes);
  assert.deepEqual(admitted, [true, true, true, true, false, false], `the four nearest are expressive (${order})`);
  for (const i of [4, 5]) { exactOriginal(saved[i], `${heads[i].asset} past four`); assert(jaws[i] > 1, 'a fallback head still talks with its jaw'); }
  report.pools[`staged_${order.join('')}`] = { ...s, admitted, articulated: rich };
  // A sixth head stepping nearest takes the farthest expressive head's place.
  for (let frame = 0; frame < 3; frame++) for (const i of order) xs[i].apply(1 / HZ, { near: true, distance: i === 5 ? .5 : 1 + i });
  assert.deepEqual(xs.map(x => x.admitted), [true, true, true, false, false, true], 'the nearest four, again');
  exactOriginal(saved[3], `${heads[3].asset} evicted`);
  xs.forEach(x => x.dispose()); heads.forEach((h, i) => exactOriginal(saved[i], `${h.asset} after the group`));
  assert.equal(pool.snapshot().bytes, 0);
}
// The shipped budgets: Full articulates only from spare bytes and otherwise admits exactly as
// before; Balanced never articulates; Light admits nothing.
for (const detail of ['full', 'balanced', 'light']) {
  const pool = createExpressionPool({ detail }), xs = heads.map(h => createHumanExpression({ id: h.asset, scene: h.root, pool }));
  xs.forEach(x => x.set('smile', { transition_s: 0 }));
  for (let frame = 0; frame < 3; frame++) xs.forEach((x, i) => x.apply(1 / HZ, { near: true, distance: 1 + i }));
  const s = pool.snapshot(), admitted = xs.map(x => x.admitted), rich = xs.map(x => x.snapshot().articulated);
  assert(s.heads <= (detail === 'full' ? 4 : detail === 'balanced' ? 2 : 0) && s.bytes <= s.max_bytes);
  const k = admitted.lastIndexOf(true); assert(admitted.slice(0, k + 1).every(Boolean), `${detail}: nearest first`);
  if (detail !== 'full') assert(!rich.some(Boolean), `${detail}: never articulated`);
  // Without articulation the six fields alone would have admitted exactly these plain heads.
  let used = 0, count = 0; const plainOnly = heads.map(h => { const ok = count < s.max_heads && used + h.plain.bytes <= s.max_bytes; if (ok) { used += h.plain.bytes; count++; } return ok; });
  if (detail === 'full') assert(admitted.filter(Boolean).length >= Math.min(1, plainOnly.filter(Boolean).length), 'Full still admits its nearest head');
  report.pools[detail] = { ...s, admitted, articulated: rich, six_fields_only_would_admit: plainOnly };
  xs.forEach(x => x.dispose());
}
// 6. The talk's own lips (human-mouth.js `lips`), with no speak(): the mouth's syllables, a
// voice's level, and a reviewed timed line (human-visemes.js, through mouth.articulate) each move
// a Full face's own lip fields; the teeth stay on their bones behind lips that never cross; the
// face is let go, exactly, when the talk ends. Talk alone never takes the six fields (Balanced,
// or Full with no room to articulate), and speak() wins over the talk's lips.
const LINE = { timing: { lang: 'en', reviewed: true, phones: [[.1, .2, 'M'], [.2, .35, 'AA1'], [.35, .43, 'P'], [.43, .6, 'IY1'], [.6, .7, 'F'], [.7, .9, 'UW1'], [.9, 1, 'S'], [1, 1.25, 'AA1']] } };
report.talk = {};
for (const h of heads) {
  const saved = snapshotOriginal(meshesOf(h)), bones0 = teethInBones(h);
  const pool = big(), x = createHumanExpression({ id: h.asset, scene: h.root, pool }), driver = createLipDriver(), seen = {};
  for (const mode of ['beat', 'level', 'timed']) {
    const most = { upper: 0, lower: 0, round: 0, spread: 0 };
    // (The talk's own syllables pause for breath between phrases: long enough to take in a phrase.)
    for (let frame = 0; frame < HZ * (mode === 'beat' ? 4 : 1.5); frame++) {
      const t = frame / HZ;
      if (mode === 'level') h.mouth.say(.5 + .5 * Math.sin(t * 9));
      if (mode === 'timed') assert.equal(driver.drive(h.mouth, { voice: { level: .5 }, cue: { clip: LINE, t }, now: t }), 'timed');
      x.apply(1 / HZ, { near: true, distance: 1 });
      h.mouth.apply(1 / HZ, { talk: 1 });
      const w = h.skin.morphTargetInfluences, k = h.skin.morphTargetDictionary, width = k.chiExprWidth === undefined ? 0 : w[k.chiExprWidth];
      if (k.chiExprUpperLip === undefined) continue;
      most.upper = Math.max(most.upper, w[k.chiExprUpperLip]); most.lower = Math.max(most.lower, w[k.chiExprLowerLip]);
      most.round = Math.max(most.round, -width); most.spread = Math.max(most.spread, width);
      if (frame % 3 === 0) {
        h.root.updateMatrixWorld(true);
        const m = mouthNow(h), c = report.clearance;
        c.gum_mm = Math.min(c.gum_mm, m.gum * MM); c.front_mm = Math.min(c.front_mm, m.front * MM); c.between_mm = Math.min(c.between_mm, m.between * MM);
        assert(m.gum >= FLOOR.gum_m && m.front >= FLOOR.front_m && m.between >= FLOOR.lips_m, `${h.asset} ${mode}: teeth hidden, lips in front and apart (${JSON.stringify(m)})`);
        const bones = teethInBones(h);
        for (let i = 0; i < bones.length; i++) c.teeth_drift_m = Math.max(c.teeth_drift_m, Math.hypot(bones[i][0] - bones0[i][0], bones[i][1] - bones0[i][1], bones[i][2] - bones0[i][2]));
      }
    }
    const s = x.snapshot();
    assert(s.admitted && s.articulated && s.voiced, `${h.asset} ${mode}: talk alone articulates the face`);
    assert(most.upper > .03 && most.lower > .08 && most.round > .03 && most.spread > .03, `${h.asset} ${mode}: both lips move and the mouth rounds and spreads (${JSON.stringify(most)})`);
    for (const key of Object.keys(most)) most[key] = +most[key].toFixed(3);
    seen[mode] = most;
    if (mode === 'level') h.mouth.say(null);
  }
  // Talk over: the voice stops, the jaw comes to rest, the face goes back exactly.
  driver.reset(); h.mouth.hush(); h.mouth.say(null);
  for (let i = 0; i < HZ; i++) { h.mouth.apply(1 / HZ, { talk: 0 }); x.apply(1 / HZ, { near: true, distance: 1 }); }
  assert(!x.admitted && pool.snapshot().bytes === 0, `${h.asset}: talk over, the face is let go`);
  h.root.updateMatrixWorld(true); exactOriginal(saved, `${h.asset} after talk`);
  report.talk[h.asset] = seen;
  x.dispose();
}
assert(report.clearance.teeth_drift_m < FLOOR.attached_m, 'the teeth stay on their bones while talking');
{
  const h = heads[0], saved = snapshotOriginal(meshesOf(h));
  assert(h.rich.bytes > h.plain.bytes + 1, 'an articulated face costs more than the six fields');
  for (const [why, pool] of [['Balanced', createExpressionPool({ detail: 'balanced' })], ['Full with no room to articulate', createExpressionPool({ detail: 'full', maxBytes: h.plain.bytes + 1 })]]) {
    const x = createHumanExpression({ id: h.asset, scene: h.root, pool });
    for (let i = 0; i < 30; i++) { x.apply(1 / HZ, { near: true, distance: 1 }); h.mouth.apply(1 / HZ, { talk: 1 }); }
    assert(!x.admitted && pool.snapshot().bytes === 0, `${why}: talk alone takes no face`);
    exactOriginal(saved, `${h.asset} talking at ${why}`); x.dispose();
  }
  const x = createHumanExpression({ id: h.asset, scene: h.root, pool: big() });
  for (let i = 0; i < 10; i++) { x.speak({ upper: 1 }); x.apply(1 / HZ, { near: true, distance: 1 }); h.mouth.apply(1 / HZ, { talk: 1 }); }
  assert.equal(x.snapshot().voiced, null, 'speak() wins over the talk\u2019s lips');
  assert.equal(h.skin.morphTargetInfluences[h.skin.morphTargetDictionary.chiExprUpperLip], 1);
  x.speak(null); x.dispose(); h.mouth.say(null);
  for (let i = 0; i < HZ; i++) h.mouth.apply(1 / HZ, { talk: 0 });
  exactOriginal(saved, `${h.asset} after speak`);
}

// 7. Ultra (a strong computer that chose it) holds four articulated heads; Full keeps 32 MiB
// (two articulated, the rest the six fields). A layer's own cap (hidden: 0 heads) stands.
{
  const U = PEOPLE_ULTRA.expressions, pool = createExpressionPool({ detail: 'full' }), hidden = createExpressionPool({ detail: 'full', maxHeads: 0 }), balanced = createExpressionPool({ detail: 'balanced' });
  assert(U.heads === 4 && U.bytes >= 4 * most, `Ultra's allowance holds four articulated lod0 heads (${U.bytes} >= ${4 * most})`);
  assert.equal(pool.snapshot().max_bytes, EXPRESSION_LIMITS.full_bytes);
  assert.equal(setUltraExpressionBudget(U), true);
  assert(pool.snapshot().max_bytes === U.bytes && pool.snapshot().ultra && hidden.snapshot().max_heads === 0 && balanced.snapshot().max_bytes === EXPRESSION_LIMITS.balanced_bytes, 'Ultra re-caps Full pools only');
  const saved = heads.map(h => snapshotOriginal(meshesOf(h))), xs = heads.map(h => createHumanExpression({ id: h.asset, scene: h.root, pool }));
  xs.forEach(x => x.set('smile', { intensity: .8, transition_s: 0 }));
  for (let frame = 0; frame < 3; frame++) xs.forEach((x, i) => x.apply(1 / HZ, { near: true, distance: 1 + i }));
  const ultra = pool.snapshot(), rich = xs.map(x => x.snapshot().articulated);
  assert.deepEqual(rich, [true, true, true, true, false, false], `Ultra: the four nearest are articulated (${rich})`);
  setUltraExpressionBudget(null);
  const back = pool.snapshot();
  assert(back.max_bytes === EXPRESSION_LIMITS.full_bytes && back.bytes <= back.max_bytes && !back.ultra, 'Ultra off: Full\u2019s own cap, the farthest let go');
  xs.forEach(x => x.dispose()); heads.forEach((h, i) => exactOriginal(saved[i], `${h.asset} after Ultra`));
  report.pools.ultra = { ...ultra, articulated: rich }; report.pools.ultra_off = back;
}
report.budget = { four_articulated_lod0_mib: +(4 * most / 1024 ** 2).toFixed(1), four_plain_lod0_mib: +(4 * Math.max(...heads.map(h => h.plain.bytes)) / 1024 ** 2).toFixed(1),
  full_default_mib: EXPRESSION_LIMITS.full_bytes / 1024 ** 2, balanced_default_mib: EXPRESSION_LIMITS.balanced_bytes / 1024 ** 2 };
report.floors_mm = { gum: FLOOR.gum_m * MM, front: FLOOR.front_m * MM, lips: FLOOR.lips_m * MM, margin: FLOOR.margin_m * MM };
report.limits_mm = Object.fromEntries(Object.entries(ARTICULATION_LIMITS).map(([k, val]) => [k, val * MM]));
console.log(JSON.stringify(report, null, 1));
console.log('PASS human face articulation (T-4300): six heads speaking and blinking reach neutral, greeting, smile, concentration and surprise; exact neutral; teeth attached and clear; lips independent and never crossing; lid margins still; four-head Full fallback; the talk\u2019s own lips (syllables, level, timed line) articulate Full faces and let go exactly; Ultra holds four articulated heads');
