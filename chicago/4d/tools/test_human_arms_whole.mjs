// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 — the owner, 2026-12-05 (1871 on the fire morning, a man in a cloth cap and a coat with his
// right arm, shoulder and sleeve gone, the shirt showing through the hole): "this person lost their
// arm make sure that does not happen anywhere".
//
// What it was: he had tipped his cap to the visitor. The greeting keeps the hand off the hat's
// triangles (human-actions.js clear), and a made cap's peak runs out to nothing round the back, so
// some of its triangles have no area; three.js's closestPointToPoint on one is NaN, the wrist went
// to NaN, every bone of the right arm took a NaN turn, and since NaN equals nothing the arm layer's
// rebase then kept that NaN as the clip's own pose for good. A bone that is not a number draws every
// point skinned to it nowhere: the arm, the hand, the sleeve and the coat's shoulder.
//
// For every body at its nearest and farthest levels, with its own hat and with every kind of made
// hat a dress file gives it (each kind's smallest and largest brim), on the CPU, through the town's
// own arm and life layers, it must:
//   1. greet a visitor in front (a hand to the brim or the brow), stand with hands on the hips and
//      behind the back, and carry every kind of goods the jaunts hand out (stage-props.js GOODS),
//      and at every frame leave every bone of the body a number;
//   2. never need the arm layer's mend (a bone put back because its turn was not a number);
//   3. keep both arms whole at every look: each arm's drawn points (skin and the cloth that follows
//      the arm) all numbers and lying round the arm's own bones, as many as standing at rest;
//   4. and an arm the bones throw away is seen (self-test, meant to fire): a NaN upper arm is caught
//      as a missing arm, and humans.js mendBones puts it back whole.
// HUMAN_ACTIONS_MODULE=<path> runs another copy of human-actions.js (a before/after count).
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
const js = (name) => new URL(`renderers/web/js/${name}`, here);
let actionsURL = js('human-actions.js');
if (process.env.HUMAN_ACTIONS_MODULE) {
  actionsURL = js('human-actions.before.tmp.js');
  await fs.copyFile(process.env.HUMAN_ACTIONS_MODULE, actionsURL);
}
const { createHumanActions } = await import(actionsURL);
if (process.env.HUMAN_ACTIONS_MODULE) await fs.unlink(actionsURL);
const { createHumanLife } = await import(js('human-life.js'));
const hats = await import(js('human-hats.js'));
const { GOODS } = await import(js('stage-props.js'));
// mendBones/restBones live in humans.js, which pulls in the whole town; read the two functions out.
const humansText = await fs.readFile(js('humans.js'), 'utf8');
const fnText = (name) => { const i = humansText.indexOf(`export function ${name}(`); assert(i >= 0, `humans.js has ${name}`); const j = humansText.indexOf('\n}\n', i); return humansText.slice(i + 7, j + 2); };
const { restBones, mendBones } = new Function(`${fnText('restBones')}\n${fnText('mendBones')}\nreturn { restBones, mendBones };`)();

function geometryOnly(bytes) {
  const n = bytes.readUInt32LE(12), doc = JSON.parse(bytes.subarray(20, 20 + n));
  for (const m of doc.materials ?? []) {
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
  }
  const json0 = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([json0, Buffer.alloc(-json0.length & 3, 32)]);
  const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
const read = async (p) => JSON.parse(await fs.readFile(new URL(p, here), 'utf8'));

// ---- the bodies and the hats ------------------------------------------------------------------
const ASSETS = (await fs.readdir(new URL('assets/humans/web/', here))).filter((f) => f.endsWith('.lod0.glb')).map((f) => f.slice(0, -9)).sort();
assert(ASSETS.length >= 30, `bodies: ${ASSETS.length}`);
// Every made hat a dress file gives a body: one of each kind at its smallest and largest brim.
const assetOf = new Map();
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk);
  if (o && typeof o === 'object') { const id = o.person ?? o.id; if (typeof id === 'string' && typeof o.asset_id === 'string') assetOf.set(id, o.asset_id); Object.values(o).forEach(walk); }
};
walk(await read('data/humans/inside_1871.json'));
const kinds = new Map();   // asset|kind -> { small, large }
const add = (asset, hat) => {
  if (!asset || !hat || typeof hat !== 'object') return;
  const s = hats.hatSpec(hat);
  if (!s) return;
  const k = `${asset}|${s.kind}`, e = kinds.get(k) ?? { asset, small: null, large: null };
  if (!e.small || s.brim < hats.hatSpec(e.small).brim) e.small = hat;
  if (!e.large || s.brim > hats.hatSpec(e.large).brim) e.large = hat;
  kinds.set(k, e);
};
const withSeasons = (d, f) => { f(d.hat); for (const s of Object.values(d.seasons ?? {})) f(s?.hat); };
for (const f of ['dress_1812_town', 'dress_1812_children', 'dress_1835_town', 'dress_1871_town', 'dress_1904_prairie']) {
  const file = await read(`data/humans/variation/${f}.json`);
  for (const [pid, d] of Object.entries(file.persons ?? {})) withSeasons(d, (h) => add(d.asset ?? assetOf.get(pid), h));
}
const madeHats = new Map();  // asset -> [hat]
for (const { asset, small, large } of kinds.values()) {
  const list = madeHats.get(asset) ?? [];
  list.push(small);
  if (large !== small) list.push(large);
  madeHats.set(asset, list);
}
assert([...madeHats.values()].flat().some((h) => hats.hatSpec(h).kind === 'cap'), 'a cloth cap is among the made hats');

// ---- the arms ---------------------------------------------------------------------------------
const SIDE = { l: /^(upperarm|lowerarm|hand|thumb_0\d|index_0\d|middle_0\d|ring_0\d|pinky_0\d)_l$/, r: /^(upperarm|lowerarm|hand|thumb_0\d|index_0\d|middle_0\d|ring_0\d|pinky_0\d)_r$/ };
const shows = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
/** Each arm's drawn points: every point a drawn triangle uses whose heaviest bone is of that arm. */
function armPoints(scene) {
  const out = { l: [], r: [] };
  scene.traverse((o) => {
    if (!o.isSkinnedMesh || !shows(o) || !o.skeleton) return;
    const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    if (!si || !sw) return;
    const drawn = new Set();
    if (g.index) { const end = Math.min(g.index.count, g.drawRange.start + g.drawRange.count); for (let i = g.drawRange.start; i < end; i++) drawn.add(g.index.getX(i)); }
    else for (let i = 0; i < g.attributes.position.count; i++) drawn.add(i);
    for (const s of ['l', 'r']) {
      const ids = [];
      for (const i of drawn) {
        let best = 0, bi = -1;
        for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > best) { best = w; bi = si.getComponent(i, c); } }
        if (bi >= 0 && SIDE[s].test(o.skeleton.bones[bi]?.name ?? '')) ids.push(i);
      }
      if (ids.length) out[s].push({ mesh: o, ids });
    }
  });
  return out;
}
const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-12), 0, 1); return p.distanceTo(a.addScaledVector(ab, t)); };
/** An arm as drawn: how many of its points are numbers, and how many lie round its own bones. */
function armState(scene, bone, parts, s) {
  scene.updateMatrixWorld(true);
  const S = bone(`upperarm_${s}`).getWorldPosition(new THREE.Vector3()), E = bone(`lowerarm_${s}`).getWorldPosition(new THREE.Vector3());
  const W = bone(`hand_${s}`).getWorldPosition(new THREE.Vector3()), T = W.clone().addScaledVector(W.clone().sub(E).normalize(), 0.2);
  const k = new THREE.Vector3().setFromMatrixColumn(scene.matrixWorld, 0).length() || 1;
  let n = 0, finite = 0, round = 0;
  const v = new THREE.Vector3();
  for (const { mesh, ids } of parts[s]) {
    for (const i of ids) {
      n++;
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      if (!Number.isFinite(v.x + v.y + v.z)) continue;
      finite++;
      const d = Math.min(segDist(v, S.clone(), E.clone()), segDist(v, E.clone(), W.clone()), segDist(v, W.clone(), T.clone()));
      if (Number.isFinite(d) && d < 0.2 * k) round++;
    }
  }
  return { n, finite, round, share: n ? round / n : 0 };
}
const badBones = (scene) => { const out = []; scene.traverse((o) => { if (!o.isBone) return; const P = o.position, Q = o.quaternion, S = o.scale; if (!Number.isFinite(P.x + P.y + P.z + Q.x + Q.y + Q.z + Q.w + S.x + S.y + S.z)) out.push(o.name); }); return out; };

// ---- the rigs ---------------------------------------------------------------------------------
async function rig(asset, lod) {
  const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(bytes), '');
  const root = new THREE.Group(); root.position.set(4, 0.3, -7); root.rotation.y = 0.7; root.add(gltf.scene);
  root.scale.setScalar(1.04);   // a person drawn a little taller than made: the reach must follow
  const clip = gltf.animations.find((a) => a.name === 'idle_natural_v1') ?? gltf.animations.find((a) => a.name === 'idle') ?? gltf.animations[0];
  const mixer = new THREE.AnimationMixer(gltf.scene);
  if (clip) mixer.clipAction(clip).play();
  mixer.update(0); root.updateMatrixWorld(true);
  const bones = new Map(); gltf.scene.traverse((o) => { if (o.isBone) bones.set(o.name, o); });
  return { root, scene: gltf.scene, mixer, bone: (n) => bones.get(n), rest: restBones(gltf.scene) };
}
const failures = [];
let runs = 0, looks = 0, frames = 0, worstShare = 1, worstAt = '';
/** One run: a fresh arm and life layer over the rig, through `plan`'s beats, every frame checked. */
function run(r, label, plan) {
  // Every run starts from the body as made.
  for (const [o, p, q, s] of r.rest) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
  r.mixer.setTime(0); r.root.updateMatrixWorld(true);
  const id = `arms:${label}`;
  const life = createHumanLife({ id, scene: r.scene }), acts = createHumanActions({ id, scene: r.scene });
  if (!acts || !r.bone('upperarm_r') || !r.bone('hand_l')) return;
  runs++;
  const parts = armPoints(r.scene);
  // At rest first: how many of each arm's points lie round it (the bar the arm is held to).
  const base = {};
  for (let i = 0; i < 10; i++) { r.mixer.update(1 / 30); life?.apply(1 / 30, { state: 'standing', root: r.root }); acts.apply(1 / 30, { state: 'standing', root: r.root }); }
  r.root.updateMatrixWorld(true);
  for (const s of ['l', 'r']) base[s] = armState(r.scene, r.bone, parts, s);
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(r.root.quaternion);
  const viewer = r.bone('head').getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, 2.2);
  let firstBad = null;
  for (const beat of plan) {
    beat.start?.(acts);
    for (let f = 0; f < beat.frames; f++) {
      const opts = { state: 'standing', root: r.root, viewer: beat.viewer ? viewer : null };
      r.mixer.update(1 / 30);
      life?.apply(1 / 30, opts);
      acts.apply(1 / 30, opts);
      if (acts.takeNod()) life?.nod();
      frames++;
      const bad = badBones(r.scene);
      if (bad.length && !firstBad) firstBad = `${beat.name} frame ${f}: ${bad.slice(0, 4).join(', ')}${bad.length > 4 ? ` and ${bad.length - 4} more` : ''} not a number`;
      if (f === beat.frames - 1 || (beat.look && beat.look.includes(f))) {
        looks++;
        for (const s of ['l', 'r']) {
          const a = armState(r.scene, r.bone, parts, s);
          const bar = Math.min(base[s].share - 0.03, 0.9);
          if (a.share < worstShare) { worstShare = a.share; worstAt = `${label} ${beat.name} ${s}`; }
          if (a.finite < a.n || a.share < bar) failures.push(`${label}: ${beat.name} (frame ${f}): the ${s === 'l' ? 'left' : 'right'} arm is not whole: ${a.finite} of ${a.n} points are numbers, ${a.round} round its bones (at rest ${base[s].round})`);
        }
      }
    }
    beat.end?.(acts);
  }
  if (firstBad) failures.push(`${label}: ${firstBad}`);
  if ((acts.mended ?? 0) > 0) failures.push(`${label}: the arm layer had to mend ${acts.mended} bone turns that were not numbers`);
}
const GREET = { name: 'greeting', frames: 75, viewer: true, look: [20, 35, 50], start: (a) => a.greet() };
const HOLDS = [...new Map(Object.entries(GOODS).filter(([, g]) => g.hold).map(([k, g]) => [JSON.stringify(g.hold), [k, g.hold]])).values()];
const FULL = [
  GREET,
  { name: 'after the greeting', frames: 45 },
  { name: 'hands on the hips', frames: 40, start: (a) => a.setPose?.('hips') },
  { name: 'hands behind the back', frames: 40, start: (a) => a.setPose?.('behind') },
  ...HOLDS.map(([k, hold]) => ({ name: `carrying a ${k}`, frames: 30, start: (a) => { a.setPose?.('rest'); a.setCarry?.(hold); }, end: (a) => a.setCarry?.(null) })),
  { name: 'greeting while standing at rest', ...GREET, name2: null },
];
const t0 = Date.now();
let selfTested = false;
for (const asset of ASSETS) {
  for (const lod of [0, 3]) {
    let r;
    try { r = await rig(asset, lod); } catch { continue; }
    run(r, `${asset} lod${lod}`, FULL);
    // Every made hat this body is given, worn in place of its own (its own headwear left off).
    const own = []; r.scene.traverse((o) => { if (o.isMesh && /^headwear__/.test(o.material?.name ?? '') && o.visible) own.push(o); });
    for (const hat of madeHats.get(asset) ?? []) {
      own.forEach((o) => { o.visible = false; });
      const done = hats.dressHat(r.scene, hat, { person: `arms_${asset}`, lod });
      if (done) {
        const s = hats.hatSpec(hat);
        run(r, `${asset} lod${lod} in a made ${s.kind} (brim ${s.brim.toFixed(3)} m)`, [GREET, { name: 'after the greeting', frames: 30 }]);
        const worn = []; r.scene.traverse((o) => { if (/_t3522$|_t3553$/.test(o.material?.name ?? '')) worn.push(o); });
        worn.forEach((o) => o.removeFromParent());
      }
      own.forEach((o) => { o.visible = true; });
    }
    // 4. Self-test, once, on the first body with arms: an arm thrown away by its bones is caught,
    //    and mendBones puts it back.
    if (!selfTested && r.bone('upperarm_r')) {
      selfTested = true;
      for (const [o, p, q, s] of r.rest) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
      r.mixer.update(1 / 30); r.root.updateMatrixWorld(true);
      const parts = armPoints(r.scene), whole = armState(r.scene, r.bone, parts, 'r');
      r.bone('upperarm_r').quaternion.set(NaN, NaN, NaN, NaN);
      const lost = armState(r.scene, r.bone, parts, 'r');
      const caught = lost.finite < lost.n;
      console.log(`   self-test | ${caught ? 'FAIL caught' : 'NOT CAUGHT'} — ${asset} lod${lod} with a NaN upper arm: ${lost.finite} of ${lost.n} right-arm points are numbers (whole: ${whole.finite} of ${whole.n})`);
      assert(caught, 'self-test: a NaN upper arm is seen as a missing arm');
      const put = mendBones(r.rest);
      const back = armState(r.scene, r.bone, parts, 'r');
      assert(put >= 1 && back.finite === back.n && badBones(r.scene).length === 0, `self-test: mendBones puts the arm back (${put} bones, ${back.finite} of ${back.n} points)`);
      console.log(`   self-test | mendBones put ${put} bone back; the right arm whole again (${back.finite} of ${back.n} points)`);
    }
  }
}
console.log(`${runs} runs on ${ASSETS.length} bodies (levels 0 and 3, own hats and ${[...madeHats.values()].flat().length} made hats), ${frames} frames, ${looks} looks at both arms; `
  + `least of an arm round its bones: ${(worstShare * 100).toFixed(1)}% (${worstAt}); ${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (failures.length) {
  console.log(failures.slice(0, 40).join('\n'));
  if (failures.length > 40) console.log(`... and ${failures.length - 40} more`);
}
if (process.env.HUMAN_ACTIONS_MODULE) process.exit(0);
assert.equal(failures.length, 0, `${failures.length} arms not whole`);
console.log('PASS: every arm whole, greeting, posing and carrying, in every hat, at every level');
