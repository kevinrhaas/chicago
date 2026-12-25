// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4455: building a figure must not change the shared GLTF it is cloned from.
 *
 *   node tools/test_human_source_untouched.mjs [--json <file>]
 *
 * Found in T-4325 (tools/test_human_stalls.mjs): two runs of the busy street on the same parsed
 * GLTFs diverged from frame 1. The second figure built from a parse moved its eye globes in the
 * parse's own geometry (seatEyeGlobes reused a copy's flag that BufferGeometry.copy had shared
 * with the source's userData), so the third fitted its eye pivots to globes already moved. And
 * the first figure of a parse shaped the parse's shared blink targets and cornea normals from its
 * own face, so what a later figure found depended on who came first.
 *
 * Over five 1904 people (two women in skirts, two men, a child) at every level, through the real
 * humans.js build (HumanActor.buildSteps, every phase) with and without the published variation
 * kit (plain figures, varied people, the same person twice), it checks that:
 *
 *   1. Readying a parse (human-skin.js readyFigureSource, the build's first step on a parse) writes
 *      only the export's blink targets and its iris and pupil normals, once. A near level's parse
 *      is readied for close-up too (T-4294, human-closeup.js closeupSourceSteps, the build's next
 *      step on it): that lays the lids' line, the cap's edge and the collars' ease as attributes
 *      of their own, from the parse alone, once, and writes nothing else.
 *   2. After that, building any number of figures and tearing them down leaves every byte of the
 *      parse's geometry (attributes, morph targets, index, groups, user data), every node's
 *      transform, every bind and inverse bind matrix and every morph weight exactly as it was.
 *      Its shared materials are patched by the first figure and by none after it.
 *   3. A build on a parse nobody readied writes the same bytes as readying it, and nothing else.
 *   4. Figures of the same person are identical whichever was built first, and identical to one
 *      built from a fresh parse (bones, binds, morph weights, geometry, materials).
 *   5. Figures whose eyes move alike share one moved copy of the eye geometry (positions only),
 *      never the parse's own, and the last figure to let go disposes it, having first let go of
 *      the source's attributes it borrowed (whose GPU buffers others still draw); nothing of the
 *      parse is disposed by a figure's teardown. It prints what the moved eyes cost.
 *
 * The busy street itself (per-frame digests on one set of parses, twice, against fresh parses)
 * is in tools/test_human_stalls.mjs.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const argv = process.argv.slice(2);
const JSON_OUT = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const H = await import(new URL('js/humans.js', web));
const S = await import(new URL('js/human-skin.js', web));
const V = await import(new URL('js/human-variation.js', web));
const C = await import(new URL('js/human-closeup.js', web));
hooks.deregister();

// Interleaved morph targets are copied once for a varied face's private blink (human-skin.js
// fitBlinkTargets); three warns each time. Not this test's subject.
const warn = console.warn;
console.warn = (...a) => { if (!/InterleavedBufferAttribute\.clone/.test(String(a[0]))) warn(...a); };

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const ASSETS = ['reynolds_mary_1904_maid', 'glessner_john_j_1904', 'ryan_kate_1904_cook', 'nelson_charles_1904_coachman', 'child_boy_1904'];
const files = async (url) => {
  try {
    const b = await fs.readFile(new URL(String(url).replace('https://example.org/humans/web/', folder.href)));
    return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  } catch { return { ok: false }; }
};
const kit = await V.loadVariationKit('https://example.org/humans/web/', files);
assert(kit?.axes?.length, 'the published variation kit loads');

// ---- What a parse holds, keyed by traversal order and name, so two parses compare.
const fnv = (a) => {
  if (!a) return 'null';
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let h = 2166136261;
  for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619) >>> 0;
  return `${a.constructor.name}:${a.length}:${h.toString(16)}`;
};
const attrBytes = (a) => (a.isInterleavedBufferAttribute ? `${fnv(a.data.array)}@${a.offset}/${a.data.stride}` : fnv(a.array));
const plain = (u) => JSON.stringify(u, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype ? `<${v.constructor?.name}>` : v));
function materialState(m) {
  const out = {};
  for (const [p, v] of Object.entries(m)) {
    if (p === 'uuid' || p === '_listeners' || p === 'id') continue;
    if (typeof v === 'function') out[p] = `fn:${v.toString()}`;
    else if (v?.isColor) out[p] = v.getHexString();
    else if (v?.isTexture) out[p] = `tex:${v.name}`;
    else if (v && typeof v === 'object' && v.toArray) out[p] = v.toArray();
    // A twin's ownership mark (fabric.js hatBand) says who disposes it, not how it looks.
    else if (p === 'userData') { const { chiBandOwned, ...rest } = v ?? {}; out[p] = plain(rest); }
    else if (p === 'defines') out[p] = plain(v);
    else if (v === null || typeof v !== 'object') out[p] = v;
  }
  return JSON.stringify(out);
}
/** { kind: Map(key -> value) } for geometry, nodes, skins, morphs and materials. */
function snapshot(scene, animations = []) {
  const s = { geometry: new Map(), nodes: new Map(), skins: new Map(), morphs: new Map(), materials: new Map(), clips: new Map() };
  const gIds = new Map(), mIds = new Map(), nIds = new Map();
  let n = 0;
  scene.traverse((o) => nIds.set(o, n++));
  scene.traverse((o) => {
    const k = `${nIds.get(o)}:${o.type}:${o.name}`;
    s.nodes.set(`${k}.trs`, JSON.stringify([o.position.toArray(), o.quaternion.toArray(), o.scale.toArray(), o.matrix.toArray(), o.visible, o.parent ? nIds.get(o.parent) : null]));
    s.nodes.set(`${k}.userData`, plain(o.userData));
    if (o.morphTargetInfluences) s.morphs.set(k, JSON.stringify([...o.morphTargetInfluences]));
    if (o.morphTargetDictionary) s.morphs.set(`${k}.dict`, JSON.stringify(o.morphTargetDictionary));
    if (o.isSkinnedMesh) {
      s.skins.set(`${k}.bind`, JSON.stringify(o.bindMatrix.toArray()));
      s.skins.set(`${k}.bones`, JSON.stringify(o.skeleton.bones.map((b) => nIds.get(b))));
      s.skins.set(`${k}.inverses`, fnv(new Float64Array(o.skeleton.boneInverses.flatMap((m) => m.elements))));
    }
    if (o.geometry) {
      const g = o.geometry;
      if (!gIds.has(g)) {
        const gk = `g${gIds.size}:${g.name}`;
        gIds.set(g, gk);
        for (const [a, v] of Object.entries(g.attributes)) s.geometry.set(`${gk}.${a}`, `${attrBytes(v)} ${v.itemSize} ${v.normalized} ${v.count}`);
        for (const [a, l] of Object.entries(g.morphAttributes)) l.forEach((v, i) => s.geometry.set(`${gk}.morph.${a}.${i}`, attrBytes(v)));
        s.geometry.set(`${gk}.index`, g.index ? fnv(g.index.array) : 'none');
        s.geometry.set(`${gk}.layout`, JSON.stringify([g.groups, g.drawRange, g.morphTargetsRelative]));
        s.geometry.set(`${gk}.userData`, plain(g.userData));
      }
      s.nodes.set(`${k}.geometry`, gIds.get(g));
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m) continue;
        if (!mIds.has(m)) { mIds.set(m, `m${mIds.size}:${m.name}`); s.materials.set(mIds.get(m), materialState(m)); }
      }
      s.nodes.set(`${k}.material`, JSON.stringify([o.material].flat().map((m) => mIds.get(m))));
    }
  });
  for (const c of animations) c.tracks.forEach((t, i) => s.clips.set(`${c.name}.${i}`, `${t.name} ${fnv(t.times)} ${fnv(t.values)}`));
  return s;
}
const KINDS = ['geometry', 'nodes', 'skins', 'morphs', 'clips'];
function changes(a, b, kinds = KINDS) {
  const out = [];
  if (process.env.T4455_DEBUG) for (const kind of kinds) for (const [k, v] of b[kind]) if (a[kind].get(k) !== v && kind === 'materials') {
    const x = JSON.parse(a[kind].get(k) ?? '{}'), y = JSON.parse(v);
    for (const p of new Set([...Object.keys(x), ...Object.keys(y)])) if (JSON.stringify(x[p]) !== JSON.stringify(y[p])) console.log('   ', k, p, String(JSON.stringify(x[p])).slice(0, 200), '=>', String(JSON.stringify(y[p])).slice(0, 200));
  }
  for (const kind of kinds) {
    for (const [k, v] of b[kind]) if (a[kind].get(k) !== v) out.push(`${kind} ${k}`);
    for (const k of a[kind].keys()) if (!b[kind].has(k)) out.push(`${kind} ${k} (gone)`);
  }
  return out;
}

// ---- A figure, as drawn: every node's transform, binds, morph weights, geometry and materials.
function figure(body) { return snapshot(body.scene); }

let actorN = 0;
function actor(assetId, { person = null, id = null } = {}) {
  return new H.HumanActor({
    instance: { id: id ?? `t4455_${actorN++}`, person_id: person, scene: '1904', appearance: { asset_id: assetId },
      placement: { local_e: 0, local_n: 0, heading_deg: 0 }, animation: { clip: 'walk', loop: true }, behaviour: { state: 'walking' }, display: 'shown' },
    assets: { release() {} },
  });
}
// The figures each parse is asked for: plain ones, two people, and each of them again.
const CAST = [
  { label: 'plain A', variation: null, key: 'street_a' },
  { label: 'plain B', variation: null, key: 'street_b' },
  { label: 'person X', variation: 'kit', key: 'person_x' },
  { label: 'plain A again', variation: null, key: 'street_a' },
  { label: 'person Y', variation: 'kit', key: 'person_y' },
  { label: 'person X again', variation: 'kit', key: 'person_x' },
  { label: 'plain C', variation: null, key: 'street_c' },
];
const variationOf = (c) => (c.variation === 'kit' ? { kit, persons: {} } : { persons: {} });
const parse = async (bytes) => loader.parseAsync(bytes.slice(0), '');

const out = { assets: {}, seats: {} };
let closeupLaid = 0;
let checked = 0, figuresBuilt = 0, seatBytes = 0, seatFigures = 0, sharedSeats = 0;
for (const assetId of ASSETS) for (const lod of [0, 1, 2, 3]) {
  const label = `${assetId} lod${lod}`;
  const bytes = geometryOnly(await fs.readFile(new URL(`${assetId}.lod${lod}.glb`, folder)));

  // 1. Readying writes the blink targets, the iris/pupil normals and the skin's curvature, once.
  const gltf = await parse(bytes);
  const raw = snapshot(gltf.scene, gltf.animations);
  assert.equal(S.figureSourceReady(gltf.scene), false, `${label}: a fresh parse is not ready`);
  assert.equal(S.readyFigureSource(gltf.scene), true, `${label}: readied`);
  // T-4294: a near level's close-up pieces that lie on the parse's own geometry, as the build's
  // next step lays them: attributes of their own and nothing else, once.
  const skinReady = snapshot(gltf.scene, gltf.animations);
  assert.equal(C.closeupSourceReady(gltf.scene), false, `${label}: a fresh parse holds no close-up piece`);
  if (C.closeupLevel(lod)) {
    assert.equal(C.readyCloseupSource(gltf.scene), true, `${label}: readied for close-up`);
    const laid = changes(skinReady, snapshot(gltf.scene, gltf.animations), [...KINDS, 'materials']);
    for (const c of laid) assert(/^geometry g\d+:[^.]*\.chiH08(Edge|Move)?$/.test(c), `${label}: readying for close-up laid only its own attributes, not ${c}`);
    assert(laid.some((c) => /\.chiH08$/.test(c)), `${label}: the lids' line is laid on the parse`);
    assert.equal(C.readyCloseupSource(gltf.scene), false, `${label}: readying for close-up twice does nothing`);
    closeupLaid += laid.length;
  }
  const ready = snapshot(gltf.scene, gltf.animations);
  const readied = changes(raw, skinReady, KINDS);
  // T-3553 (the skin pass): and the skin's curvature, a new attribute skin-light.js bakes once.
  for (const c of readied) assert(/^geometry g\d+:[^.]*\.(morph\.(position|normal)\.\d+|normal|chiCurv)$/.test(c), `${label}: readying wrote only blink targets, cornea normals and skin curvature, not ${c}`);
  const eyeNormals = readied.filter((c) => /\.normal$/.test(c)).length;
  assert(eyeNormals >= 1, `${label}: the iris and pupil take their domed normals`);
  if (lod <= 1) assert(readied.some((c) => /\.morph\.position\./.test(c)), `${label}: the near levels' blink targets are shaped`);
  assert.equal(S.readyFigureSource(gltf.scene), false, `${label}: readying twice does nothing`);
  assert.deepEqual(changes(ready, snapshot(gltf.scene, gltf.animations)), [], `${label}: and writes nothing`);

  // Dispose watches: a figure's teardown never disposes a piece of the parse.
  const sourceGeometries = new Set();
  gltf.scene.traverse((o) => { if (o.geometry) sourceGeometries.add(o.geometry); });
  let sourceDisposed = 0;
  for (const g of sourceGeometries) g.addEventListener('dispose', () => sourceDisposed++);

  // 2. Any number of figures leave it as it was; materials change with the first only.
  const bodies = [], made = [];
  let materialsAfterFirst = null;
  for (const c of CAST) {
    const a = actor(assetId, { id: c.key });
    const body = a.build(gltf, lod, variationOf(c));
    figuresBuilt++;
    bodies.push({ a, body, c });
    made.push(figure(body));
    const now = snapshot(gltf.scene, gltf.animations);
    assert.deepEqual(changes(ready, now), [], `${label}: building ${c.label} left the parse's geometry, transforms, binds and morph weights as they were`);
    if (!materialsAfterFirst) materialsAfterFirst = now;
    else assert.deepEqual(changes(materialsAfterFirst, now, ['materials']), [], `${label}: ${c.label} patched no shared material the first figure had not`);
  }

  // 4. The same person is the same figure whoever was built before; and as on a fresh parse.
  const fresh = await parse(bytes);
  for (const [i, c] of CAST.entries()) {
    const first = CAST.findIndex((d) => d.key === c.key && d.variation === c.variation);
    if (first !== i) assert.deepEqual(changes(made[first], made[i], [...KINDS, 'materials']), [], `${label}: ${c.label} is the figure built first as ${CAST[first].label}`);
  }
  const plainFresh = figure(actor(assetId, { id: 'street_a' }).build(fresh, lod, { persons: {} }));
  assert.deepEqual(changes(made[0], plainFresh, [...KINDS, 'materials']), [], `${label}: a figure on a used parse is the figure on a fresh parse`);
  const personFresh = figure(actor(assetId, { id: 'person_x' }).build(await parse(bytes), lod, { kit, persons: {} }));
  assert.deepEqual(changes(made[2], personFresh, [...KINDS, 'materials']), [], `${label}: a varied person on a used parse is the same person on a fresh parse`);

  // 3. A build on a parse nobody readied writes what readying writes, and nothing else, even when
  // the first figure built on it is a varied person (whose own face once shaped the shared blink).
  const unready = await parse(bytes);
  for (const c of [CAST[2], CAST[0], CAST[4]]) actor(assetId, { id: c.key }).build(unready, lod, variationOf(c));
  assert.deepEqual(changes(ready, snapshot(unready.scene, unready.animations)), [], `${label}: builds on an unreadied parse wrote exactly what readying writes`);

  // 5. Moved eyes: shared between figures that move them alike, never the parse's own, disposed
  // by the last figure to let go.
  const eyesOf = (body) => body.meshes.filter((m) => /^eyes__(sclera|iris|pupil)$/.test(m.material?.name ?? ''));
  const plainBodies = bodies.filter((b) => !b.c.variation);
  const seats = new Set();
  for (const { body } of plainBodies) for (const m of eyesOf(body)) {
    assert(!sourceGeometries.has(m.geometry) || !m.geometry.userData.chiEyeSeat, `${label}: a moved eye is never the parse's own geometry`);
    if (m.geometry.userData.chiEyeSeat) seats.add(m.geometry);
  }
  for (const g of seats) assert(!sourceGeometries.has(g), `${label}: moved eyes are a copy`);
  const perFigure = (body) => eyesOf(body).map((m) => m.geometry);
  if (seats.size) {
    const first = perFigure(plainBodies[0].body);
    for (const { body } of plainBodies.slice(1)) assert.deepEqual(perFigure(body), first, `${label}: plain figures share one moved copy of the eyes`);
    for (const m of eyesOf(plainBodies[0].body)) {
      const g = m.geometry;
      if (!seats.has(g)) continue;
      // Its own positions, everything else the source's own attributes.
      const src = gltf.scene.getObjectByName(m.name).geometry;
      for (const [k, a] of Object.entries(g.attributes)) if (k !== 'position') assert.equal(a, src.attributes[k], `${label}: a moved eye shares the source's ${k}`);
      assert.notEqual(g.attributes.position, src.attributes.position);
      seatBytes += g.attributes.position.array.byteLength;
    }
    seatFigures += plainBodies.length; sharedSeats += seats.size;
  }
  const seatDisposed = new Map([...seats].map((g) => [g, 0]));
  const sourceAttributes = new Set([...sourceGeometries].flatMap((s) => [s.index, ...Object.values(s.attributes), ...Object.values(s.morphAttributes).flat()].filter(Boolean)));
  for (const g of seats) g.addEventListener('dispose', () => {
    seatDisposed.set(g, seatDisposed.get(g) + 1);
    // Disposing deletes a geometry's buffers: it must have let go of the source's first.
    const held = [g.index, ...Object.values(g.attributes), ...Object.values(g.morphAttributes).flat()].filter((a) => a && sourceAttributes.has(a));
    assert.equal(held.length, 0, `${label}: the moved eyes let go of the source's attributes before they are disposed`);
  });
  for (const [i, { a, body }] of bodies.entries()) {
    a.teardown(body);
    const left = bodies.slice(i + 1).filter((b) => !b.c.variation).length;
    for (const [g, n] of seatDisposed) assert.equal(n, left ? 0 : 1, `${label}: the shared moved eyes are disposed ${left ? 'only by the last figure wearing them' : 'once, by the last figure'}`);
  }
  assert.equal(sourceDisposed, 0, `${label}: no figure's teardown disposed a geometry of the parse`);
  assert.deepEqual(changes(ready, snapshot(gltf.scene, gltf.animations)), [], `${label}: after every teardown the parse is as readied`);

  out.assets[label] = { readied: readied.length, figures: CAST.length, shared_moved_eyes: seats.size };
  checked++;
}
out.seats = { shared_copies: sharedSeats, plain_figures: seatFigures, position_bytes: seatBytes };
console.log(`ok  ${checked} parses (${ASSETS.length} people x 4 levels), ${figuresBuilt} figures built: after readying (blink targets and cornea normals, once) no build or teardown changed a byte of geometry, a transform, a bind or a morph weight; shared materials patched by the first figure only`);
console.log(`ok  the same person is the same figure whoever was built first and on a fresh parse; a build on an unreadied parse writes only what readying writes`);
console.log(`ok  close-up (T-4294): the near levels' parses took ${closeupLaid} attributes of their own when readied, from the parse alone, and none from a figure`);
console.log(`ok  moved eyes: ${sharedSeats} shared copies for ${seatFigures} plain figures (${(seatBytes / 1024).toFixed(1)} KiB of positions in all, the rest the source's own attributes), disposed by the last figure; the parse's own never disposed`);
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(out, null, 1));
console.log('human source untouched: OK');
