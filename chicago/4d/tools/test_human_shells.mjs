// SPDX-License-Identifier: GPL-3.0-or-later
// T-4309 round 10 (People H24): a modelled hat turned the right way out, and hats and shoes
// smoothed on the nearest level (renderers/web/js/human-shells.js), on the shipped figures.
//
// An independent reviewer (2026-12-27, build-server pictures of dev): "the felt top hat has
// horizontal banding and its crown shows visible flat faces; the leather boot toes are visibly
// flat-faceted". Read on the parsed GLBs, as humans.js tailorMenswear leaves them:
//
//   1. turned out: every modelled hat whose shell was wound and lit inside out (negative signed
//      volume about its centroid, most normals pointing in) now has a positive volume and most
//      normals out, on every level; what is drawn is the same (a two-sided material).
//   2. smoothed (lod0 only): the angle between neighbouring faces (p50/p90/p99/max over every
//      edge two faces share; and over a shoe's front 30 %, its toe), triangles and vertices,
//      before and after; no new open edge (each boundary edge cut in two, no crack); skin weights
//      still sum to one; a shoe's sole no lower.
//   3. memory: the bytes each smoothed mesh adds per parsed source and per varied figure
//      (human-variation.js gives each varied person its own position and normal), and that no
//      phone (light) or shared-memory (balanced) tier loads lod0 (humans.js HUMAN_TIERS,
//      tools/memory_ceilings.json), so their figures are unchanged.
//
// Node evidence only: no GPU, no device, no picture. `--json <file>` writes every number.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const engine = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', engine).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: threeURL, shortCircuit: true } : s.startsWith('three/addons/') ? { url: new URL(s.slice(6), engine).href, shortCircuit: true } : next(s, c)) });
const THREE = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', engine).href);
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', engine).href);
const S = await import(new URL('renderers/web/js/human-shells.js', here));
globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class extends Event {};
await MeshoptDecoder.ready;
const jsonAt = process.argv.indexOf('--json'), jsonOut = jsonAt > 0 ? process.argv[jsonAt + 1] : null;

// humans.js wires it where every parse is tailored
const humans = await fs.readFile(new URL('renderers/web/js/humans.js', here), 'utf8');
assert(humans.includes("import { shapeShells } from './human-shells.js';") && /splitLapelSilk\(root\); cutSackSkirts\(root\); shapeShells\(root, lod\);/.test(humans)
  && humans.includes('return tailorMenswear(job.gltf, job.e.lod);') && humans.includes('return tailorMenswear(await dress(job.gltf), job.e.lod);'), 'humans.js tailorMenswear shapes every parse with its level');

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// materials by name only (no textures to fetch)
loader.register((parser) => ({ name: 'names', loadMaterial(i) { const m = new THREE.MeshStandardMaterial(); m.name = parser.json.materials[i].name ?? ''; m.side = parser.json.materials[i].doubleSided ? THREE.DoubleSide : THREE.FrontSide; return Promise.resolve(m); } }));
async function parse(asset, lod) {
  const raw = await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here));
  return (await loader.parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), '')).scene;
}
const shells = (root) => { const out = []; root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && (S.SHELLS.hat.test(o.material.name) || S.SHELLS.shoe.test(o.material.name))) out.push(o); }); return out; };

const q = (a, x) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * x))] : 0;
function measure(geo, isShoe) {
  const p = geo.attributes.position, idx = geo.index.array;
  const key = (i) => `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`;
  let zmin = Infinity, zmax = -Infinity, ymin = Infinity;
  for (let i = 0; i < p.count; i++) { zmin = Math.min(zmin, p.getZ(i)); zmax = Math.max(zmax, p.getZ(i)); ymin = Math.min(ymin, p.getY(i)); }
  const toeFrom = zmax - (zmax - zmin) * 0.3;
  const fn = [], fz = [], edges = new Map();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    A.fromBufferAttribute(p, idx[t]); B.fromBufferAttribute(p, idx[t + 1]); C.fromBufferAttribute(p, idx[t + 2]);
    const n = B.clone().sub(A).cross(C.clone().sub(A));
    fn.push(n.length() > 1e-14 ? n.normalize() : null); fz.push((A.z + B.z + C.z) / 3);
    for (const [u, v] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) {
      const ku = key(u), kv = key(v), k = ku < kv ? `${ku}|${kv}` : `${kv}|${ku}`;
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push(t / 3);
    }
  }
  const all = [], toe = [];
  let open = 0;
  for (const f of edges.values()) {
    if (f.length === 1) { open++; continue; }
    if (f.length !== 2 || !fn[f[0]] || !fn[f[1]]) continue;
    const a = Math.acos(Math.min(1, Math.abs(fn[f[0]].dot(fn[f[1]])))) * 180 / Math.PI;
    all.push(a);
    if (isShoe && (fz[f[0]] + fz[f[1]]) / 2 > toeFrom) toe.push(a);
  }
  all.sort((a, b) => a - b); toe.sort((a, b) => a - b);
  const pct = (a) => a.length ? [q(a, .5), q(a, .9), q(a, .99), a[a.length - 1]].map((v) => +v.toFixed(1)) : null;
  let skin = 0;
  const sw = geo.attributes.skinWeight;
  if (sw) for (let i = 0; i < sw.count; i++) { let s = 0; for (let c = 0; c < 4; c++) s += sw.getComponent(i, c); skin = Math.max(skin, Math.abs(s - 1)); }
  return { triangles: idx.length / 3, vertices: p.count, open, dihedral_deg: pct(all), toe_dihedral_deg: pct(toe), volume: S.signedVolume(geo), outward: S.outwardShare(geo), skin_sum_err: skin, sole_y: ymin };
}
function bytes(geo) {
  const seen = new Set();
  let b = geo.index ? geo.index.array.byteLength : 0, varied = 0;
  for (const [name, a] of Object.entries(geo.attributes)) {
    const arr = a.isInterleavedBufferAttribute ? a.data.array : a.array;
    if (!seen.has(arr)) { seen.add(arr); b += arr.byteLength; }
    // a varied person's own position and normal (human-variation.js quantised(): its own type, or floats)
    if (name === 'position' || name === 'normal') varied += a.count * a.itemSize * (a.array.BYTES_PER_ELEMENT ?? 4);
  }
  return { source: b, varied };
}

const FIGURES = [
  ['glessner_john_j_1904', 'Kimball\'s derby and boots (the reviewed felt)'],
  ['nelson_charles_1904_coachman', 'the coachman\'s silk top hat and top boots (the reviewed leather)'],
  ['peck_philip_1835', 'a top hat of 1835'],
  ['glessner_frances_m_1904', 'a lady\'s hat'],
  ['bardwell_otis_1835', 'closed leather shoes'],
];
const report = { shells: S.SHELLS.ALPHA, meshes: [], lod1: [], memory: {} };
let extraSource = 0, extraVaried = 0;
console.log('lod0, before -> after: triangles, vertices, neighbouring faces apart (deg p50/p90/p99/max), toe, volume, normals out');
for (const [asset, what] of FIGURES) {
  const root = await parse(asset, 0), list = shells(root);
  const before = new Map(list.map((m) => [m, { ...measure(m.geometry, S.SHELLS.shoe.test(m.material.name)), bytes: bytes(m.geometry) }]));
  const done = S.shapeShells(root, 0);
  assert.deepEqual(S.shapeShells(root, 0), { turned: 0, smoothed: 0 }, `${asset}: a second pass changes nothing`);
  for (const m of list) {
    const shoe = S.SHELLS.shoe.test(m.material.name), b = before.get(m), a = { ...measure(m.geometry, shoe), bytes: bytes(m.geometry) };
    const row = { asset, what, mesh: m.material.name, before: b, after: a };
    report.meshes.push(row);
    extraSource += a.bytes.source - b.bytes.source; extraVaried += a.bytes.varied - b.bytes.varied;
    console.log(`  ${m.material.name.padEnd(30)} ${b.triangles}->${a.triangles} tris, ${b.vertices}->${a.vertices} verts, ${b.dihedral_deg.join('/')} -> ${a.dihedral_deg.join('/')}`
      + (shoe ? `, toe ${b.toe_dihedral_deg.join('/')} -> ${a.toe_dihedral_deg.join('/')}` : '')
      + `, volume ${b.volume < 0 ? '-' : '+'}->${a.volume < 0 ? '-' : '+'}, out ${b.outward.toFixed(2)}->${a.outward.toFixed(2)}, +${((a.bytes.source - b.bytes.source) / 1024).toFixed(1)} KiB a source, +${((a.bytes.varied - b.bytes.varied) / 1024).toFixed(1)} KiB a varied figure`);
    assert.equal(a.triangles, b.triangles * 4, `${m.material.name}: each triangle in four`);
    assert.equal(a.open, b.open * 2, `${m.material.name}: no crack (each open edge cut in two, none new)`);
    assert(a.volume > 0 && a.outward > 0.5, `${m.material.name}: the right way out (volume ${a.volume}, out ${a.outward})`);
    assert(a.skin_sum_err < 0.01, `${m.material.name}: skin weights sum to one (${a.skin_sum_err})`);
    assert(a.dihedral_deg[1] <= b.dihedral_deg[1] && a.dihedral_deg[2] < b.dihedral_deg[2], `${m.material.name}: neighbouring faces closer`);
    if (shoe) assert(a.sole_y >= b.sole_y - 1e-6 && a.toe_dihedral_deg[1] < b.toe_dihedral_deg[1] * 0.7, `${m.material.name}: front smoother, sole no lower`);
    else assert(a.dihedral_deg[1] < b.dihedral_deg[1] * 0.6, `${m.material.name}: crown smoother`);
  }
  // the other levels: hats turned out, nothing cut
  const r1 = await parse(asset, 1), l1 = shells(r1), t1 = new Map(l1.map((m) => [m, measure(m.geometry, false)]));
  const d1 = S.shapeShells(r1, 1);
  assert.equal(d1.smoothed, 0, `${asset} lod1: nothing cut`);
  for (const m of l1) {
    const a = measure(m.geometry, false), b = t1.get(m);
    assert.equal(a.triangles, b.triangles, `${asset} lod1 ${m.material.name}: triangles unchanged`);
    if (S.SHELLS.hat.test(m.material.name)) assert(a.volume > 0, `${asset} lod1 ${m.material.name}: turned out too`);
    report.lod1.push({ asset, mesh: m.material.name, triangles: a.triangles, volume_before: b.volume, volume_after: a.volume });
  }
  console.log(`    (${asset}: lod0 ${JSON.stringify(done)}; lod1 ${JSON.stringify(d1)})`);
}
// every reviewed shell came in turned or smoothed
const derby = report.meshes.find((r) => r.mesh === 'headwear__derby_felt');
assert(derby && derby.before.volume < 0 && derby.before.outward < 0.5, 'the derby came inside out');

// the tiers that load lod0
const tiers = JSON.parse(humans.match(/export const HUMAN_TIERS = Object\.freeze\((\{[^)]*\})\)/)[1].replace(/(\w+):/g, '"$1":'));
const ceilings = JSON.parse(await fs.readFile(new URL('tools/memory_ceilings.json', here), 'utf8'));
const seen = {};
(function walk(o) { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (['mobile', 'shared', 'chromebook', 'desktop'].includes(k) && typeof v?.tier === 'string') (seen[k] ??= new Set()).add(v.tier); walk(v); } })(ceilings);
for (const vp of ['mobile', 'shared', 'chromebook']) for (const t of seen[vp] ?? []) assert(!tiers[t].includes(S.SHELLS.lod), `${vp} (${t}) does not load lod${S.SHELLS.lod}`);
assert(seen.mobile && seen.shared, 'memory_ceilings.json names the phone and shared tiers');
report.memory = { tiers, viewport_tiers: Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v]])), lod0_extra_bytes_per_source_for_these_meshes: extraSource, lod0_extra_bytes_per_varied_figure_for_these_meshes: extraVaried, phone_and_shared_change_bytes: 0 };
console.log(`\nmemory: these ${report.meshes.length} meshes add ${(extraSource / 1024).toFixed(0)} KiB across their ${FIGURES.length} lod0 sources and ${(extraVaried / 1024).toFixed(0)} KiB across one varied figure of each; lod0 is drawn only at the full tier (${JSON.stringify(tiers)}); the phone (${[...seen.mobile].join()}) and shared (${[...seen.shared].join()}) tiers load none of it: unchanged.`);
if (jsonOut) { await fs.writeFile(jsonOut, JSON.stringify(report, null, 1)); console.log(`wrote ${jsonOut}`); }
console.log('Node evidence only; no device, GPU or picture.\nPASS test_human_shells');
