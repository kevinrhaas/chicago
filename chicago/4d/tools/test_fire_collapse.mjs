// SPDX-License-Identifier: GPL-3.0-or-later
// T-3891: burnt buildings come down in pieces (renderers/web/js/fire-collapse.js, city-fire.js).
// Checks:
//  - the plan: a frame house's roof falls in before its walls go, its walls inside the fire file's
//    fall window, two in five of its chimneys drop later; a stone or brick block's roof inside its
//    roof window, its walls thrown down only where the fire file throws them (and its broken
//    shells broken section by section), its whole shells keeping every wall;
//  - the walls go section by section, a face at a time, in a seeded order, each to a stump of its
//    kind, every section of every face covered; the progress only rises;
//  - the shader cuts the same sections in the same order to the same stumps (city-fire.js's GLSL
//    carries fire-collapse.js's constants);
//  - every 1871 kit's faces are walls, roof and chimney as the shader reads them (the real kit.glb);
//  - the drawn pieces: a wall topples about its foot in a second or two and lands, heard once;
//    brick and stone break to rubble where they land; a roof drops into the house with a whoosh;
//    a chimney goes over; the pool holds by detail tier and lets the oldest lying piece go first.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const vendor = pathToFileURL(path.join(web, 'vendor/three-0.185.1/three.module.js')).href;
const THREE = await import(vendor);
const asData = (text) => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64');
const fireMapUrl = pathToFileURL(path.join(web, 'js/fire-map.js')).href;
const src = fs.readFileSync(path.join(web, 'js/fire-collapse.js'), 'utf8')
  .replaceAll("from 'three'", `from ${JSON.stringify(vendor)}`).replaceAll("'./fire-map.js'", JSON.stringify(fireMapUrl));
const C = await import(asData(src));
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const fireDoc = read('data/fire/1871.json'), model = fireDoc.model;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// ── the plan ──────────────────────────────────────────────────────────────────────────────────
{
  const fr = { fall_start_min: 20, fall_min: 10, ...model.frame };
  let drops = 0;
  for (let i = 0; i < 400; i++) {
    const p = C.collapsePlan('frame', model, `house:${i}`);
    ok(p.mode === C.MODE.frame, 'a frame house falls as frame');
    ok(p.roof < p.c0 && p.c0 < p.c1, `house ${i}: its roof falls in before its walls go`);
    ok(p.roof >= fr.fall_start_min - 4 && p.c1 <= fr.fall_start_min + fr.fall_min, `house ${i}: inside the fire file's fall window`);
    if (p.chimney !== null) { drops++; ok(p.chimney > p.c1, 'a chimney drops only after the house is down'); }
  }
  ok(drops > 120 && drops < 200, `two in five chimneys drop (${drops} of 400)`);
  const ms = { full_min: 55, roof_fall_min: 40, fade_min: 45, ...model.masonry };
  const down = C.collapsePlan('masonry', model, 'block', { wallsFall: true });
  ok(down.mode === C.MODE.masonryDown && down.roof >= ms.roof_fall_min && down.roof <= ms.roof_fall_min + 15 && down.c0 > ms.full_min, 'walls thrown down after the roof');
  const broken = C.collapsePlan('masonry', model, 'block', { shell: 1 });
  ok(broken.mode === C.MODE.brokenShell && broken.c1 <= ms.full_min + ms.fade_min, 'a broken shell breaks while it burns out');
  const whole = C.collapsePlan('masonry', model, 'block', { shell: 2 });
  ok(whole.mode === C.MODE.none && C.progressOf(whole, 1e6) === 0, 'a whole shell keeps every wall');
  let last = -1;
  for (let m = -5; m < 60; m += 0.1) { const P = C.progressOf(down, m + 50); ok(P >= last && P >= 0 && P <= C.STEPS, 'progress only rises'); last = P; }
  ok(C.progressOf(down, down.c0 - 1) === 0 && C.progressOf(down, down.c1) === C.STEPS, 'none before, all after');
}

// ── the sections ──────────────────────────────────────────────────────────────────────────────
{
  for (const len of [3, 7.2, 12, 26.4, 40]) {
    const s = C.sectionsAlong(len);
    const covered = s.reduce((n, x) => n + (x.hi - x.lo), 0);
    ok(Math.abs(covered - len) < 0.26 * 2, `a ${len} m face is covered by its sections (${covered.toFixed(2)})`);
    ok(s.every((x) => x.hi - x.lo <= C.SECTION_M + 1e-9), 'no section longer than SECTION_M');
  }
  const seed = C.seedOf(512.3, -880.1);
  ok(seed >= 0 && seed < 1, 'a seed in 0..1');
  const ords = [];
  for (const face of [1, 2, 3, 4]) for (const { j } of C.sectionsAlong(12)) {
    const o = C.sectionOrder(seed, face, j); ords.push({ face, o });
    ok(o > 0.03 && o < 0.95, 'every section falls inside the walls\' window');
    ok(C.stumpOf(C.MODE.frame, seed, face, j, 7) <= 0.86, 'a frame stump is a sill and a few studs');
    const md = C.stumpOf(C.MODE.masonryDown, seed, face, j, 20);
    ok(md >= 2 && md <= 7, 'a thrown-down wall breaks a tenth to a third of the way up');
    const bs = C.stumpOf(C.MODE.brokenShell, seed, face, j, 20);
    ok(bs >= 8.3 && bs <= 20, 'a broken shell stands part way to its eave');
  }
  // A face goes as a run: the spread within a face is narrower than across the building.
  const spread = (xs) => Math.max(...xs) - Math.min(...xs);
  const inFace = Math.max(...[1, 2, 3, 4].map((f) => spread(ords.filter((x) => x.face === f).map((x) => x.o))));
  ok(inFace <= 0.9 * 0.34 + 1e-9, `a face's sections fall close together (${inFace.toFixed(3)})`);
}

// ── the shader cuts what the pieces show ───────────────────────────────────────────────────────
{
  const glsl = fs.readFileSync(path.join(web, 'js/city-fire.js'), 'utf8');
  const cut = glsl.slice(glsl.indexOf('const COLLAPSE_CUT'), glsl.indexOf('/** The near kit material learns'));
  for (const k of ['7.31', '0.381966', '13.7', '0.7071', '0.618034', '5.3', '0.29', '0.4142', '3.71', '0.3 + 0.55', '0.1 + 0.25', '0.42 + 0.4', '0.24 * fgJag', '0.04 + 0.9', '0.66', '0.34', '+ 64.0'])
    ok(cut.includes(k), `the shader's cut carries ${k}`);
  ok(src.includes('seed * 7.31 + face * 0.381966') && src.includes('seed * 13.7 + face * 0.7071 + j * 0.618034'), 'fire-collapse.js orders sections as the shader does');
  ok(/instanceMatrix\[3\]\.x \* 0\.0173 \+ instanceMatrix\[3\]\.z \* 0\.0071/.test(glsl) && src.includes('0.0173') && src.includes('0.0071'), 'one seed, from the instance');
  ok(glsl.includes('teachDepth(o.customDepthMaterial)'), 'the shadow pass cuts the same walls');
  ok(!/\bsetMatrixAt\([^)]*\)[^;]*1 - 0\.94/.test(glsl) && !glsl.includes('1 - 0.94 * st.fall'), 'no near house is squashed into the ground as it burns');
}

// ── every kit's parts (the real kit.glb) ───────────────────────────────────────────────────────
{
  const glb = fs.readFileSync(path.join(root, 'data/context/1871/kit.glb'));
  const jl = glb.readUInt32LE(12), js = JSON.parse(glb.subarray(20, 20 + jl).toString('utf8')), bin = 20 + jl + 8;
  const acc = (i) => {
    const a = js.accessors[i], bv = js.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
    const off = bin + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new T(glb.buffer.slice(glb.byteOffset + off, glb.byteOffset + off + a.count * n * T.BYTES_PER_ELEMENT));
  };
  const kit = read('data/context/1871/kit.json');
  for (const t of kit.templates) {
    const node = js.nodes.find((n) => n.name === t.nodes.near), prim = js.meshes[node.mesh].primitives[0];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(acc(prim.attributes.POSITION), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(acc(prim.attributes.NORMAL), 3));
    g.setIndex(new THREE.BufferAttribute(acc(prim.indices), 1));
    const { part, chimney } = C.classifyKit(g, t);
    const count = (c) => part.filter((x) => x === c).length;
    for (const c of [1, 2, 3, 4]) ok(count(c) >= 8, `${t.id}: wall ${c} is drawn (${count(c)})`);
    ok(count(5) >= 4, `${t.id}: a roof`);
    ok(part.every((x) => x >= 1 && x <= 6), `${t.id}: every face has a part`);
    const pos = g.getAttribute('position');
    for (let i = 0; i < part.length; i++) if (part[i] === 6) ok(pos.getY(i) >= t.eave_m - 0.6, `${t.id}: a chimney stands on the roof`);
    if (chimney) ok(Math.abs(chimney.x) < t.width_m / 2 && Math.abs(chimney.z) < t.depth_m / 2 && chimney.top > t.eave_m, `${t.id}: its chimney inside the walls, over the eave`);
    if (['timber_cottage', 'timber_house', 'brick_cottage', 'brick_mansard'].includes(t.id)) ok(chimney && count(6) <= 40, `${t.id}: one chimney, not its dormers`);
  }
}

// ── the drawn pieces ──────────────────────────────────────────────────────────────────────────
{
  const calls = { flame: 0, smoke: 0, sparks: 0 };
  const fx = { flame: () => calls.flame++, smoke: () => calls.smoke++, sparks: (at, n) => { calls.sparks += n; } };
  const heard = [];
  const parent = new THREE.Group();
  const col = C.createCollapse({ parent, fx, tier: () => 'full', onFall: (kind, at, size) => heard.push({ kind, size }) });
  const run = (s) => { for (let t = 0; t < s; t += 1 / 30) col.update(1 / 30); };
  col.wall({ foot: { x: 0, y: 3, z: 0 }, along: { x: 1, z: 0 }, out: { x: 0, z: 1 }, w: 3.6, h: 4, t: 0.22, dir: 1, color: [0.05, 0.04, 0.03], kind: 'frame', burning: 1 });
  ok(col.counts.falling === 1, 'a wall section starts to fall');
  let landedAt = null;
  for (let t = 0; t < 5; t += 1 / 30) { col.update(1 / 30); if (landedAt === null && col.counts.falling === 0) landedAt = t; }
  ok(landedAt > 0.8 && landedAt < 3.5, `it goes over in a second or two (${landedAt?.toFixed(2)} s)`);
  ok(heard.filter((h) => h.kind === 'frame').length === 1, 'heard once as it lands, a timber crash');
  ok(calls.flame > 0 && calls.smoke > 0 && calls.sparks > 0, 'it burns as it falls and throws dust and sparks where it lands');
  const box = parent.getObjectByName('fire-collapse:pieces');
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  box.getMatrixAt(0, m); m.decompose(p, q, s);
  ok(p.z > 1.5 && p.y < 3.4, `it lies out in the street where it fell (${p.z.toFixed(2)}, ${p.y.toFixed(2)})`);
  col.wall({ foot: { x: 10, y: 3, z: 0 }, along: { x: 1, z: 0 }, out: { x: 0, z: 1 }, w: 3.6, h: 9, t: 0.5, dir: 1, color: [0.1, 0.08, 0.07], kind: 'masonry' });
  run(5);
  ok(col.counts.rubble >= 2 && heard.some((h) => h.kind === 'masonry'), 'brick and stone break to rubble where they land, heard as masonry');
  ok(heard.some((h) => h.kind === 'whoosh'), 'a big wall going is a whoosh too');
  const before = heard.length;
  col.roof({ at: { x: 0, y: 7, z: 20 }, w: 8, d: 12, yaw: 0, floor: 3.5, color: [0.03, 0.03, 0.03] });
  ok(heard[before]?.kind === 'whoosh', 'a roof falling in: the whoosh as it goes');
  run(3);
  ok(heard.slice(before + 1).some((h) => h.kind === 'frame'), 'and its crash as it lands');
  col.topple({ foot: { x: 30, y: 3, z: 0 }, dir: { x: 1, z: 0 }, w: 0.75, h: 7, t: 0.6, color: [0.07, 0.035, 0.025], kind: 'chimney' });
  run(5);
  ok(heard.some((h) => h.kind === 'chimney'), 'a chimney goes over and is heard');
  const cap = C.collapseBudget('full').pieces;
  for (let i = 0; i < cap * 3; i++) {
    col.wall({ foot: { x: i, y: 3, z: 50 }, along: { x: 1, z: 0 }, out: { x: 0, z: 1 }, w: 3, h: 4, dir: 1, color: [0.05, 0.05, 0.05] });
    if (i % 10 === 9) run(3);
  }
  ok(col.counts.pieces <= cap, `the pool holds (${col.counts.pieces} of ${cap})`);
  ok(C.collapseBudget('light').pieces < C.collapseBudget('balanced').pieces && C.collapseBudget('balanced').pieces < cap, 'fewer pieces at a time on lighter detail');
  col.setMounds([{ x: 0, y: 3, z: 0, w: 8, d: 10, h: 1, yaw: 0, color: [0.03, 0.03, 0.03] }]);
  col.update(1 / 30);
  ok(col.counts.mounds === 1, 'a heap inside the walls');
  col.clear();
  ok(col.counts.pieces === 0 && col.counts.rubble === 0, 'a jump in the fire time clears what was falling');
  col.dispose();
}

console.log(`FIRE COLLAPSE PASS — ${checks} checks`);
