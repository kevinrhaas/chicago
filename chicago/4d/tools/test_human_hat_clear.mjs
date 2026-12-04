// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 — the owner, 2026-12-04: "peter and franz webers head pops out breaks through the top of
// their hat". A made hat (human-hats.js) is worn over the head, so no point of the head or its hair
// cap may stand out through its crown. For every hat a dress file gives a person (every year, every
// season) on the body that person is drawn in, the hat is built on the real body and each point of
// the head above the band is looked at from inside the head: a point the hat's surface does not
// cover is out through it. It must:
//   1. build every (body, hat) pair the dress files name, at the nearest and farthest levels;
//   2. leave no point of the head out through a crown (a brim's underside is not a crown: only
//      points above the band count);
//   3. keep a tall crown taller than a low one (the clearance raises only crowns too low).
// HATS_MODULE=<path> measures another copy of human-hats.js (a before/after count). Not a pixel test.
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
// HATS_MODULE: another copy of human-hats.js, beside this tree's (its sibling imports resolve here).
let hatsURL = new URL('renderers/web/js/human-hats.js', here);
if (process.env.HATS_MODULE) {
  hatsURL = new URL('renderers/web/js/human-hats.before.tmp.js', here);
  await fs.copyFile(process.env.HATS_MODULE, hatsURL);
}
const hats = await import(hatsURL);
if (process.env.HATS_MODULE) await fs.unlink(hatsURL);
const { headFrame, metricSurface } = await import(new URL('renderers/web/js/human-hair.js', here));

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
async function load(asset, lod) {
  const bytes = geometryOnly(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here)));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
  gltf.scene.updateMatrixWorld(true);
  return gltf.scene;
}

// 1. Every (body, hat) the dress files give.
const pairs = new Map();
const add = (asset, hat, who) => {
  if (!asset || !hat || typeof hat !== 'object' || !hats.hatSpec(hat)) return;
  // One of each outline: crowns and brims to the centimetre, the rest to a twentieth.
  const s = hats.hatSpec(hat), cm = (v) => Math.round(v * 100), tw = (v) => Math.round(v * 20);
  const key = [asset, s.kind, cm(s.crown), cm(s.brim), tw(s.taper), tw(s.roll), tw(s.droop), cm(s.tilt), cm(s.perch), tw(s.puff), cm(s.pull)].join('|');
  if (!pairs.has(key)) pairs.set(key, { asset, hat, who });
};
const withSeasons = (d, f) => { f(d.hat); for (const s of Object.values(d.seasons ?? {})) f(s?.hat); };
// Who is drawn in which body: the 1871 city's people (inside_1871.json), the dress files' own
// asset, the persons file's instance.
const assetOf = new Map();
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk);
  if (o && typeof o === 'object') { const id = o.person ?? o.id; if (typeof id === 'string' && typeof o.asset_id === 'string') assetOf.set(id, o.asset_id); Object.values(o).forEach(walk); }
};
walk(await read('data/humans/inside_1871.json'));
for (const f of ['dress_1812_town', 'dress_1812_children', 'dress_1835_town', 'dress_1871_town', 'dress_1904_prairie']) {
  const file = await read(`data/humans/variation/${f}.json`);
  for (const [pid, d] of Object.entries(file.persons ?? {})) withSeasons(d, (h) => add(d.asset ?? assetOf.get(pid), h, pid));
}
const persons = (await read('assets/humans/web/hm08_variation_persons.json')).persons;
for (const [pid, v] of Object.entries(persons)) {
  const d = v.dress ?? {};
  let asset = d.asset ?? null;
  if (!asset) for (const p of v.drawn_as ?? []) { try { asset = (await read(p)).appearance?.asset_id; } catch { /* none */ } if (asset) break; }
  withSeasons(d, (h) => add(asset, h, pid));
}
assert(pairs.size >= 20, `hats to try: ${pairs.size}`);

// 2. Out through the crown: from a point inside the head, along to each head point above the band.
const ray = new THREE.Raycaster();
let checked = 0, worst = { n: 0 };
const bodies = new Map();
const failures = [];
for (const lod of [0, 3]) {
  for (const { asset, hat, who } of pairs.values()) {
    const kb = `${asset}.${lod}`;
    if (!bodies.has(kb)) { try { bodies.set(kb, await load(asset, lod)); } catch { bodies.set(kb, null); } }
    const scene = bodies.get(kb);
    if (!scene) continue;
    const done = hats.dressHat(scene, hat, { person: who, lod });
    if (!done) continue;
    const worn = [];
    scene.traverse((o) => { if (o.isSkinnedMesh && o.geometry === done.mesh.geometry || /_t3522$|_t3553$/.test(o.material?.name ?? '')) worn.push(o); });
    let hair = null, skin = null;
    scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      if (/^hair($|__)/.test(o.material?.name ?? '') && (!hair || o.geometry.attributes.position.count > hair.geometry.attributes.position.count)) hair = o;
      else if (/^skin($|__)/.test(o.material?.name ?? '')) skin ??= o;
    });
    const f = headFrame(hair, scene);
    // The hat's own points, in the same metric frame as the head's (its geometry is built there).
    const hatMesh = new THREE.Mesh(done.mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    hatMesh.updateMatrixWorld(true);
    const centre = f.o.clone().addScaledVector(f.y, .04).addScaledVector(f.z, -.08);
    let out = 0, n = 0;
    for (const m of [hair, skin]) {
      if (!m) continue;
      const S = metricSurface(m, scene), v = new THREE.Vector3();
      for (let i = 0; i < S.count; i++) {
        v.set(S.P[3 * i], S.P[3 * i + 1], S.P[3 * i + 2]);
        const local = v.clone().sub(f.o);
        const y = local.dot(f.y), x = local.dot(f.x), z = local.dot(f.z);
        // Above the band (a little above the brow before, lower behind), within the head.
        if (y < .06 || Math.hypot(x, z + .08) > .13) continue;
        n++;
        const d = v.clone().sub(centre), len = d.length();
        ray.set(centre, d.normalize()); ray.far = len + 1e-4;
        const hits = ray.intersectObject(hatMesh, false);
        // Inside the hat, the way out to the point crosses nothing; a point out through it lies past the hat.
        if (hits.length) { out++; if (process.env.HAT_DEBUG && who === process.env.HAT_DEBUG) console.log('out', lod, x.toFixed(3), y.toFixed(3), z.toFixed(3), m.material.name, hits[0].distance.toFixed(3), len.toFixed(3)); }
      }
    }
    for (const o of worn) o.removeFromParent();
    checked++;
    if (out > worst.n) worst = { n: out, asset, lod, who, kind: hat.kind, crown: hat.crown_m };
    if (out) failures.push(`${asset} lod${lod} ${hat.kind} crown ${hat.crown_m ?? '-'} (${who}): ${out} of ${n} head points out through the crown`);
  }
}
console.log(`${checked} hats tried on ${[...bodies.values()].filter(Boolean).length} bodies; most points out: ${worst.n}${worst.n ? ` (${worst.asset} lod${worst.lod} ${worst.kind} crown ${worst.crown}, ${worst.who})` : ''}`);
if (process.env.HATS_MODULE) { console.log(failures.slice(0, 40).join('\n')); process.exit(0); }
assert(!failures.length, `heads out through their hats:\n${failures.slice(0, 20).join('\n')}`);

// 3. A tall crown stays taller than a low one on the same head.
{
  const top = async (crown) => {
    const scene = await load('glessner_john_j_1904', 0);
    const done = hats.dressHat(scene, { kind: 'round', rgb: [0, 0, 0], crown_m: crown, brim_m: .05 }, { person: `c${crown}`, lod: 0 });
    done.mesh.geometry.computeBoundingBox();
    return done.mesh.geometry.boundingBox.max.y;
  };
  const silk = await top(.17), derby = await top(.11), low = await top(.04);
  assert(silk - derby > .05, `a silk hat stands over a derby: ${(silk - derby).toFixed(3)} m`);
  assert(derby >= low - 1e-6, 'a low crown raised no higher than a derby');
}
console.log('ok human hat clear: no head out through a made hat');
