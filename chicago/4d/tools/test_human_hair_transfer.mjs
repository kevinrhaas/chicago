#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4303 (People H17): hair under motion, hats and budget transfers, on real heads.
// Real LOD1 figures (read only, geometry only, from assets/humans/web) are dressed with the
// renderer's own hair (human-hair.js) and admitted by its own budget (human-hair-dynamics.js)
// in a 17-head Full crowd walking, turning and in the module's gusts, at 30, 60 and 120 Hz,
// then paused and resumed through a hitch. Measured, from the layers' own uniforms:
//   - the drawn density step a frame (chiCards.y while drawn, 0 when not): no one-frame swap;
//   - the tip offset while drawn, frame to frame, at admission changes: no spring reset seen;
//   - root drift: the sway at the strands' roots (the vertex rule of the strand shader on the
//     real cards), within 2 mm;
//   - hat clearance: no card changes its side of a worn hat's band under any sway;
//   - ear and collar clearance: added penetration of loose tips into the body's skin and
//     garments at the largest sway the spring allows, in 16 directions;
//   - tied restraint (2 mm), loose bound (8 mm), pause (nothing moves) and recovery.
// CPU and Node only: pixel coverage and the look in motion need a GPU and a person (open).
// `HAIR_JS_DIR=<dir>` runs the same scenario against another copy of the two modules (a
// "before" measurement); the gates apply only to this checkout's.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', root).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next){
  if(s==='three') return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/')) return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const js = process.env.HAIR_JS_DIR ? new URL(process.env.HAIR_JS_DIR.replace(/\/?$/, '/'), 'file:///').href : new URL('renderers/web/js/', root).href;
const gated = !process.env.HAIR_JS_DIR;
const { dressHair } = await import(js + 'human-hair.js');
const { HairBudget, HAIR_QUALITY } = await import(js + 'human-hair-dynamics.js');
const { HAIR_TRANSFER } = gated ? await import(js + 'human-hair-dynamics.js') : { HAIR_TRANSFER: null };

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

// Loose: shoulder-length curls (the 1812 girl), neck-length curls (the toddler), the 1830s cut
// brushed over the ears, bare-headed and under a slouch hat and a top hat. Tied, under worn hats:
// the 1904 era cut under a felt hat and a coachman's silk hat, the 1812 officer's club under his
// chapeau. And a 1904 lady's bun under her hat, whose only near cards are her brows and lashes.
const HEADS = [
  { file: 'child_girl_1812', year: 1812, style: { cut: 'girl_curls_1812', facial: [], colour: 'dark_brown' } },
  { file: 'child_toddler_1812', year: 1812, style: { cut: 'toddler_curls_1812', facial: [], colour: 'dark_brown' } },
  { file: 'bardwell_otis_1835', person: 'rc_bardwell_otis', year: 1835 },
  { file: 'mahoney_patrick_1835', year: 1835 },
  { file: 'peck_philip_1835', year: 1835 },
  { file: 'billings_august_1904_stable_helper', year: 1904 },
  { file: 'nelson_charles_1904_coachman', year: 1904 },
  { file: 'officer_first_infantry_1812', year: 1812, style: { cut: 'clubbed_behind_1812', facial: [], colour: 'dark_brown' } },
  { file: 'glessner_frances_m_1904', person: 'glessner_frances_m', year: 1904 },
];
const bytes = new Map(HEADS.map(h => [h.file, readFileSync(new URL(`assets/humans/web/${h.file}.lod1.glb`, root))]));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function figure(spec, id) {
  const gltf = await loader.parseAsync(geometryOnly(bytes.get(spec.file)), '');
  const body = new THREE.Group(); body.add(gltf.scene); body.updateMatrixWorld(true);
  const hair = dressHair(gltf.scene, { lod: 1, person: spec.person ?? null, year: spec.year, style: spec.style ?? null, budgeted: true });
  assert.ok(hair?.runtime && hair.mesh, `${spec.file}: a near hair layer with motion`);
  // The scalp's cards sway (the motion uniform); a head with none has only its face's cards.
  const mesh = gltf.scene.getObjectByName('hair_cards') ?? hair.face;
  const motion = mesh.material.userData.chiHairMotion;
  assert.equal(!!motion, mesh.name === 'hair_cards', `${spec.file}: the scalp cards, and only they, carry the motion uniform`);
  mesh.onBeforeRender?.();   // the worn hat's band, as the first drawn frame finds it
  return { id, spec, scene: gltf.scene, root: body, mesh, motion, hair, heading: 0, distance: 0, inRange: true, indoors: false, disposed: false };
}

// ------------------------------------------------------------------ geometry of the real cards
const r3 = v => Math.round(v * 1e3) / 1e3, mm = v => (v * 1e3).toFixed(2);
// The strand shader's vertex rule (human-hair.js strandMaterial, dynamic): the sway (x, 0, y) of
// the motion uniform scaled by the square of the way along the strand and by `chiHairFree`, with
// any component into the card's own outward normal removed.
function sway(out, m, card, free, n) {
  const k = card * card * free;
  out.set(m.x * k, 0, m.y * k);
  const d = out.dot(n);
  if (d < 0) out.addScaledVector(n, -d);
  return out;
}
const lists = new Map();
function cards(f) {
  if (lists.has(f.spec.file)) return lists.get(f.spec.file);
  const g = f.mesh.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.chiCard, F = g.attributes.chiHairFree;
  const out = { p: [], n: [], y: [], free: [] };
  for (let i = 0; i < P.count; i++) {
    out.p.push(new THREE.Vector3().fromBufferAttribute(P, i));
    out.n.push(new THREE.Vector3().fromBufferAttribute(N, i).normalize());
    out.y.push(C.getY(i)); out.free.push(F ? F.getX(i) : 0);
  }
  lists.set(f.spec.file, out);
  return out;
}

// Root drift: the largest sway at the roots (the first tenth of every strand) for an offset `m`.
function rootDrift(f, m) {
  const c = cards(f), v = new THREE.Vector3();
  let worst = 0, exact = 0;
  for (let i = 0; i < c.p.length; i++) {
    if (c.y[i] > .1) continue;
    const d = sway(v, m, c.y[i], c.free[i], c.n[i]).length();
    worst = Math.max(worst, d);
    if (c.y[i] === 0) exact = Math.max(exact, d);
  }
  return { worst, exact };
}

// Hat clearance: the strand shader clips a card above a worn hat's band (vChiSkinP.y > band, in
// the cards' own space) after the sway. For the largest sway in 16 directions, count the cards
// that cross the band either way (a crossing down shows a tip from under the brim; up, clips it).
function hatCrossings(f, limit) {
  const band = f.mesh.material.userData.chiCards.value.z, c = cards(f), v = new THREE.Vector3();
  let down = 0, up = 0, above = 0, near = 0, nearMove = 0;
  for (let i = 0; i < c.p.length; i++) {
    const was = c.p[i].y > band;
    if (was) above++;
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      sway(v, { x: limit * Math.cos(a), y: limit * Math.sin(a) }, c.y[i], c.free[i], c.n[i]);
      const now = c.p[i].y + v.y > band;
      if (was && !now) down++; else if (!was && now) up++;
      if (!was && band - c.p[i].y < .02) { near++; nearMove = Math.max(nearMove, v.length()); }
    }
  }
  return { band, down, up, above, near: near / 16, nearMove };
}

// Ear and collar clearance: rest-pose world positions (the skeleton's own skinning) of the free
// cards against the triangles of the body's skin, garments and worn hats. For the largest sway
// (16 directions, the spring's limit) each drawn card vertex's straight path from rest must cross
// no body triangle (a card at rest within 1 mm of the body, the groom's own contact, is left out),
// and its swayed end is compared with the body: the closest it comes (by kind of surface).
function surface(f) {
  const tris = [], kind = [];
  f.scene.updateMatrixWorld(true);
  f.scene.traverse(o => {
    if (!o.isSkinnedMesh || !o.visible || o === f.mesh || o.name === 'hair_cards_face') return;
    const name = o.material?.name ?? '';
    const k = /^skin/.test(name) ? 'skin' : /^(garment|accessory)/.test(name) ? 'garment' : /^headwear/.test(name) ? 'hat' : null;
    if (!k) return;
    const P = o.geometry.attributes.position, at = [], v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); o.applyBoneTransform(i, v); at.push(o.localToWorld(v.clone())); }
    const idx = o.geometry.index;
    for (let t = 0; t + 2 < (idx ? idx.count : P.count); t += 3) {
      const [ia, ib, ic] = idx ? [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)] : [t, t + 1, t + 2];
      tris.push(new THREE.Triangle(at[ia], at[ib], at[ic])); kind.push(k);
    }
  });
  const cell = .02, grid = new Map(), key = (x, y, z) => `${x}|${y}|${z}`, box = new THREE.Box3();
  tris.forEach((t, i) => {
    box.setFromPoints([t.a, t.b, t.c]);
    for (let x = Math.floor(box.min.x / cell); x <= Math.floor(box.max.x / cell); x++)
      for (let y = Math.floor(box.min.y / cell); y <= Math.floor(box.max.y / cell); y++)
        for (let z = Math.floor(box.min.z / cell); z <= Math.floor(box.max.z / cell); z++) (grid.get(key(x, y, z)) ?? grid.set(key(x, y, z), []).get(key(x, y, z))).push(i);
  });
  const c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), h = new THREE.Vector3(), w = new THREE.Vector3(), x = new THREE.Vector3();
  // The triangles of the cells round a point (each once): every one within 2 cm of it.
  const around = (q) => {
    const cx = Math.floor(q.x / cell), cy = Math.floor(q.y / cell), cz = Math.floor(q.z / cell), out = new Set();
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) for (const i of grid.get(key(x, y, z)) ?? []) out.add(i);
    return [...out];
  };
  return {
    around,
    near(q, list = around(q)) {
      let best = Infinity, k = null;
      for (const i of list) { const d = tris[i].closestPointToPoint(q, c).distanceTo(q); if (d < best) { best = d; k = kind[i]; } }
      return k ? { d: best, kind: k } : null;
    },
    // Möller–Trumbore: the kind of the first body triangle the segment q0 -> q1 passes through.
    crosses(q0, q1, list = around(q0)) {
      const dir = x.subVectors(q1, q0), len = dir.length();
      if (!(len > 0)) return null;
      dir.divideScalar(len);
      for (const i of list) {
        const t = tris[i]; e1.subVectors(t.b, t.a); e2.subVectors(t.c, t.a); h.crossVectors(dir, e2);
        const det = e1.dot(h); if (Math.abs(det) < 1e-12) continue;
        w.subVectors(q0, t.a); const u = w.dot(h) / det; if (u < 0 || u > 1) continue;
        w.cross(e1); const v = dir.dot(w) / det; if (v < 0 || u + v > 1) continue;
        const s = e2.dot(w) / det; if (s >= 0 && s <= len) return kind[i];
      }
      return null;
    },
  };
}
function clearance(f, limit) {
  const c = cards(f), body = surface(f), v = new THREE.Vector3(), q = new THREE.Vector3(), q0 = new THREE.Vector3();
  const band = f.mesh.material.userData.chiCards.value.z;
  const world = (out, i, d) => { out.copy(c.p[i]).add(d); f.mesh.applyBoneTransform(i, out); return f.mesh.localToWorld(out); };
  const out = { cross: { skin: 0, garment: 0, hat: 0 }, closest: { skin: Infinity, garment: Infinity, hat: Infinity }, tested: 0, held: 0, kept: 0, tips: 0 };
  const zero = new THREE.Vector3();
  for (let i = 0; i < c.p.length; i++) {
    if (!c.free[i] || c.y[i] <= 0) continue;
    if (c.free[i] < 1) out.held++;
    if (c.y[i] >= .5) { out.kept += c.free[i]; out.tips++; }
    const list = body.around(world(q0, i, zero)), s0 = body.near(q0, list);
    if (!s0 || s0.d > .02 || s0.d < .001) continue;
    out.tested++;
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      sway(v, { x: limit * Math.cos(a), y: limit * Math.sin(a) }, c.y[i], c.free[i], c.n[i]);
      if (c.p[i].y + v.y > band) continue;   // clipped under the hat: not drawn
      world(q, i, v);
      const hit = body.crosses(q0, q, list);
      if (hit) out.cross[hit]++;
      const s1 = body.near(q, list);
      if (s1) out.closest[s1.kind] = Math.min(out.closest[s1.kind], s1.d);
    }
  }
  out.kept /= Math.max(1, out.tips);
  return out;
}

// ------------------------------------------------------------------ the 17-head Full transfer
const results = [];
for (const hz of [30, 60, 120]) {
  const actors = [];
  for (let i = 0; i < 17; i++) actors.push(await figure(HEADS[i % HEADS.length], `head-${String(i).padStart(2, '0')}`));
  const budget = new HairBudget();
  // A ring of walkers, 4 to 20 m from a camera that walks a loop through them, so the 16-head cap
  // hands layers between them again and again. Each walker turns back and forth (up to 90° in
  // under a second) on its own phase; the module's own gust (its ambient wind) blows throughout.
  const place = (a, i, t) => {
    const r = 4 + 16 * ((i * 7) % 17) / 16, w = (i * 2.399) % (Math.PI * 2);
    a.root.position.set(r * Math.cos(w) + .6 * Math.sin(t * 1.3 + i), 0, r * Math.sin(w) + .6 * Math.cos(t * 1.1 + i));
    a.root.rotation.y = (Math.PI / 2) * Math.sin(t * 1.7 + i * .9);
    a.heading = a.root.rotation.y * 180 / Math.PI;
    a.root.updateMatrixWorld(true);
  };
  const cam = t => new THREE.Vector3(8 * Math.cos(t * .5), 1.6, 8 * Math.sin(t * .5));
  const dt = 1 / hz, frames = [];
  let t = 0, prev = null;
  const m = { step: 0, steps: [], tipJump: 0, tipJumpChange: 0, tipSteady: 0, admissions: 0, departures: 0, fadeIn: [], tied: 0, loose: 0,
    pauseMoved: 0, resumeStep: 0, resumeTip: 0, finite: true, root: 0, rootExact: 0, fadingTriangles: 0, overHeads: 0 };
  const since = new Map();
  const frame = (step, paused = false, hitch = false) => {
    if (!paused) t += step;
    const eye = cam(t);
    actors.forEach((a, i) => { if (!paused) place(a, i, t); a.distance = a.root.position.distanceTo(eye); });
    const stats = budget.update(actors, step, 'full');
    m.fadingTriangles = Math.max(m.fadingTriangles, stats.fadingTriangles ?? 0);
    if (stats.heads > HAIR_QUALITY.full.heads) m.overHeads++;
    const now = actors.map(a => {
      const u = a.mesh.material.userData, drawn = a.mesh.visible, v = a.motion?.value ?? { x: 0, y: 0 };
      return { drawn, density: drawn ? u.chiCards.value.y : 0, x: v.x, y: v.y, admitted: a.hair.runtime.enabled };
    });
    if (prev) now.forEach((s, i) => {
      const p = prev[i], a = actors[i];
      m.finite &&= Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.density);
      const d = Math.abs(s.density - p.density);
      if (!paused && !hitch) m.step = Math.max(m.step, d);
      else if (paused) m.pauseMoved = Math.max(m.pauseMoved, d, Math.hypot(s.x - p.x, s.y - p.y));
      if (s.admitted && !p.admitted) { m.admissions++; if (!p.drawn && !hitch) since.set(i, t - step); else since.delete(i); }
      if (!s.admitted && p.admitted) { m.departures++; since.delete(i); }
      if (s.density >= 1 && p.density < 1 && since.has(i)) { m.fadeIn.push(t - since.get(i)); since.delete(i); }
      if (s.drawn && p.drawn && !paused && !hitch) {
        const j = Math.hypot(s.x - p.x, s.y - p.y);
        m.tipJump = Math.max(m.tipJump, j);
        if (s.admitted !== p.admitted) m.tipJumpChange = Math.max(m.tipJumpChange, j);
        else m.tipSteady = Math.max(m.tipSteady, j);
      }
      // A layer that stops drawing is gone with its spring: the last tip drawn is what was seen.
      if (s.drawn && a.motion) {
        const tip = Math.hypot(s.x, s.y);
        if (a.hair.runtime.tied) m.tied = Math.max(m.tied, tip); else m.loose = Math.max(m.loose, tip);
        a.maxTip = Math.max(a.maxTip ?? 0, tip);
      }
    });
    prev = now; frames.push(now);
    return now;
  };
  for (let i = 0; i < 12 * hz; i++) frame(dt);
  const before = m.step;
  // Paused for two seconds (dt 0), the camera moved meanwhile; resumed through a half-second hitch.
  for (let i = 0; i < 2 * hz; i++) frame(0, true);
  const held = prev;
  t += 3;   // the camera and walkers move on while the scene is paused
  const resumed = frame(.5, false, true);
  m.resumeStep = Math.max(...resumed.map((s, i) => Math.abs(s.density - held[i].density)));
  m.resumeTip = Math.max(...resumed.map((s, i) => s.drawn && held[i].drawn ? Math.hypot(s.x - held[i].x, s.y - held[i].y) : 0));
  for (let i = 0; i < 3 * hz; i++) frame(dt);
  m.stepBeforePause = before;
  // Root drift: the largest tip each head drew, in 16 directions, through its real cards' roots.
  for (const a of actors) for (let k = 0; a.motion && a.maxTip && k < 16; k++) {
    const r = rootDrift(a, { x: a.maxTip * Math.cos(k * Math.PI / 8), y: a.maxTip * Math.sin(k * Math.PI / 8) });
    m.root = Math.max(m.root, r.worst); m.rootExact = Math.max(m.rootExact, r.exact);
  }
  results.push({ hz, ...m, fadeIn: m.fadeIn.length ? [Math.min(...m.fadeIn), Math.max(...m.fadeIn)] : null });
  budget.dispose();
  for (const a of actors) a.hair.dispose();
}

// ------------------------------------------------------------------ clearance on each head
const heads = [];
for (const spec of HEADS) {
  const f = await figure(spec, spec.file);
  if (!f.motion) { f.hair.dispose(); continue; }
  const tied = f.hair.runtime.tied, limit = HAIR_QUALITY.full.motion_m * (tied ? .25 : 1);
  const hat = hatCrossings(f, limit), clear = clearance(f, limit), root = rootDrift(f, { x: limit, y: 0 });
  heads.push({ file: spec.file, cut: f.hair.style.cut, tied, limit, hatBand: hat.band < 1e3 ? r3(hat.band) : null, hat, clear, root, radius: f.hair.runtime.radius });
  f.hair.dispose();
}

// ------------------------------------------------------------------ report and gates
for (const r of results) {
  console.log(`${r.hz} Hz: density step ${(r.step * 100).toFixed(2)} pts/frame (resume after pause ${(r.resumeStep * 100).toFixed(2)}), `
    + `${r.admissions} admissions / ${r.departures} departures, fade-in ${r.fadeIn ? r.fadeIn.map(s => (s * 1e3).toFixed(0)).join('–') + ' ms' : 'none'}; `
    + `tip ${mm(r.tipJump)} mm/frame drawn (${mm(r.tipJumpChange)} at admission changes, ${mm(r.tipSteady)} otherwise, ${mm(r.resumeTip)} on resume); `
    + `tied ${mm(r.tied)} mm, loose ${mm(r.loose)} mm; root drift ${mm(r.root)} mm (exact roots ${mm(r.rootExact)}); `
    + `paused change ${r.pauseMoved}; blending-out triangles up to ${r.fadingTriangles}`);
}
for (const h of heads) {
  console.log(`${h.file} (${h.cut}, ${h.tied ? 'tied' : 'loose'}, radius ${h.radius?.toFixed?.(3) ?? '-'} m): hat band ${h.hatBand ?? 'none'}, `
    + `${h.hat.down} card vertices swayed down from under it and ${h.hat.up} up into it (of ${h.hat.above} under it, 16 directions), within 2 cm below it sway ${mm(h.hat.nearMove)} mm; `
    + `largest sway ${mm(h.limit)} mm crosses skin (ears, neck) ${h.clear.cross.skin}, garments (collar) ${h.clear.cross.garment}, hats ${h.clear.cross.hat} times `
    + `(${h.clear.tested} card vertices 1 mm–2 cm from the body, 16 directions; closest swayed ${['skin', 'garment', 'hat'].map(k => k + ' ' + (Number.isFinite(h.clear.closest[k]) ? mm(h.clear.closest[k]) : '-')).join(', ')} mm); `
    + `${h.clear.held} vertices held below full sway, tips keep ${(h.clear.kept * 100).toFixed(1)}% of theirs; root drift ${mm(h.root.worst)} mm`);
}

if (gated) {
  const T = HAIR_TRANSFER;
  for (const r of results) {
    const frameS = Math.min(1 / r.hz, T.frame_s), bound = 1.5 * frameS / T.far_s + 1e-9;
    assert.ok(r.finite, `${r.hz} Hz: every uniform finite`);
    assert.ok(r.admissions >= 6 && r.departures >= 6, `${r.hz} Hz: the crowd hands layers over (${r.admissions}/${r.departures})`);
    assert.ok(r.step <= bound, `${r.hz} Hz: no one-frame density swap (${(r.step * 100).toFixed(2)} ≤ ${(bound * 100).toFixed(2)} pts)`);
    assert.ok(r.resumeStep <= 1.5 * T.frame_s / T.far_s + 1e-9, `${r.hz} Hz: a resumed hitch blends no faster than a 30 Hz frame`);
    assert.ok(r.fadeIn && r.fadeIn[0] >= T.far_s - 1 / r.hz - 1e-9 && r.fadeIn[1] <= T.near_s + 2 / r.hz, `${r.hz} Hz: an incoming layer takes ${T.far_s}–${T.near_s} s`);
    assert.equal(r.overHeads, 0, `${r.hz} Hz: never more than ${HAIR_QUALITY.full.heads} admitted heads`);
    assert.ok(r.tipJumpChange <= r.tipSteady + 1e-9, `${r.hz} Hz: an admission change moves a drawn tip no more than ordinary motion does (${mm(r.tipJumpChange)} ≤ ${mm(r.tipSteady)} mm)`);
    assert.ok(r.resumeTip <= HAIR_QUALITY.full.motion_m / 2, `${r.hz} Hz: resuming through a half-second hitch, no motion explosion (${mm(r.resumeTip)} mm)`);
    assert.equal(r.pauseMoved, 0, `${r.hz} Hz: a paused scene changes no hair`);
    assert.ok(r.tied <= .002 + 1e-12, `${r.hz} Hz: tied hair restrained to 2 mm (${mm(r.tied)})`);
    assert.ok(r.loose <= .008 + 1e-12, `${r.hz} Hz: loose hair within 8 mm (${mm(r.loose)})`);
    assert.ok(r.root <= .002 && r.rootExact === 0, `${r.hz} Hz: roots drift under 2 mm (${mm(r.root)}), exact roots not at all`);
  }
  for (const h of heads) {
    assert.ok(h.root.worst <= .002, `${h.file}: root drift ${mm(h.root.worst)} mm`);
    for (const k of ['skin', 'garment', 'hat']) assert.equal(h.clear.cross[k], 0, `${h.file}: no sway carries a card through the ${k}`);
    assert.ok(h.clear.kept >= .5, `${h.file}: tips keep most of their sway (${(h.clear.kept * 100).toFixed(1)}%)`);
  }
  const hats = heads.filter(h => h.hatBand !== null);
  assert.ok(hats.length >= 5, `the worn hats are found (${hats.map(h => h.file).join(', ')})`);
  assert.ok(heads.some(h => !h.tied) && heads.some(h => h.tied), 'loose and tied heads both tested');
  console.log(`PASS hair transfer on ${HEADS.length} real heads, 17-head Full crowd at 30/60/120 Hz; pixel coverage and visual review need a GPU (open)`);
} else console.log('measured against', js, '(not gated)');
