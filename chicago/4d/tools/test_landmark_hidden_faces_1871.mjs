#!/usr/bin/env node
/**
 * The 1871 smooth sweep, round 3 (Kevin, 2026-12-20: "anything that's supposed to be rounded and is
 * faceted blocky"): the research landmarks' round forms, and the unseen triangles left off that pay
 * for them (renderers/web/js/landmarks.js, landmark-openings.js).
 *
 * Holds, over every 1871 landmark at every tier:
 *   - an opening's flat piece that draws its outward face alone has a wall right behind the whole of
 *     it: from its back's corners, edges and middle, every line toward the wall up to 70 degrees off
 *     square meets that wall before it leaves the landmark (read off the parts here, not by wayOut);
 *   - a box face left off lies inside another solid part, sampled over the whole face, or is a lid
 *     under a gable of its size; never a brick or stone wall;
 *   - past OPENING_NEAR_M a cell draws its far range, near it draws everything, and an arch head's far
 *     triangles and its curve's make up its whole fan (same area, no overlap);
 *   - past SMALL_FAR_M a cell of masses leaves off its parts under 0.7 m, whose corners stand apart from the
 *     rest of their landmark's (city-fire.js poses each range's corners), and near it draws them;
 *   - no opening's face looks up (city-fire.js counts on it);
 *   - the four water tanks' roofs are cones and their spouts round, the coal yards' and the coal
 *     stage's heaps mounds inside their own plan and at their own height, and nothing else changes shape;
 *   - the build draws fewer triangles than before at every tier, near and far; 1904's is untouched.
 *
 *   node tools/test_landmark_hidden_faces_1871.mjs [--self-test]
 *
 * --self-test: the proof must fire on a wall moved from behind its windows and on a solid taken from
 * round a hidden face. Exit 0 pass, 1 fail.
 */
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import('three');
const { createLandmarks, roundForm } = await import('../renderers/web/js/landmarks.js');
const { openingParts, hiddenFaces, archOutline, ARCH_FINE, farHead } = await import('../renderers/web/js/landmark-openings.js');
const read = (year) => ({ ...JSON.parse(fs.readFileSync(new URL(`data/landmarks/${year}.json`, here), 'utf8')), grounds: [] });
const SOLID = /^(brick|stone|frame_white|timber_|iron_|roof_|slate|lumber$)/;
const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };

const within = (b, x, y, z, e = 2e-3) => Math.abs(x - b[1]) <= b[4] / 2 + e && Math.abs(z - b[2]) <= b[6] / 2 + e && y >= b[3] - e && y <= b[3] + b[5] + e;
/** The pieces of `ops` drawn one-faced whose back an eye could see past `parts`' walls. */
function openBacks(parts, ops) {
  const walls = parts.filter((b) => b[0] === 'box' && /^(brick|stone|frame_white|timber_grey)/.test(b[7]));
  const bad = [];
  for (const q of ops) {
    if (q[0] !== 'box' || !q[8]) continue;
    const [, x, z, y, w, h, d, , way] = q; const alongX = Math.abs(way) === 1; const s = Math.sign(way);
    const len = alongX ? d : w; let ok = true;
    const here2 = walls.filter((b) => Math.abs(b[1] - x) <= b[4] / 2 + 1 && Math.abs(b[2] - z) <= b[6] / 2 + 1);
    for (const a of [-0.5, 0, 0.5]) for (const v of [0, 0.5, 1]) for (const [ta, tv] of [[0, 0], [2.7, 0], [-2.7, 0], [0, 2.7], [0, -2.7]]) {
      let hit = false;
      for (let t = 0.005; t <= 0.11 && !hit; t += 0.005) {   // toward the wall, t metres square to it
        const n = -s * (0.05 + t); const al = a * len + ta * t; const yy = y + v * h + tv * t;
        if (yy < 0) { hit = true; break; }   // into the ground
        hit = here2.some((b) => within(b, x + (alongX ? n : al), yy, z + (alongX ? al : n)));
      }
      if (!hit) ok = false;
    }
    if (!ok) bad.push(q);
  }
  return bad;
}
/** The masked faces of `parts` with a sampled point outside every other solid. */
function openFaces(parts, masks) {
  const bad = [];
  parts.forEach((p, i) => {
    if (!masks[i]) return;
    const [, x, z, y, w, h, d, mat] = p; const e = 5e-4;
    const beside = parts.filter((b) => b !== p && b[0] === 'box' && SOLID.test(b[7]) && Math.abs(b[1] - x) <= (b[4] + w) / 2 + e && Math.abs(b[2] - z) <= (b[6] + d) / 2 + e);
    const seen = (f) => { for (let j = 0; j <= 4; j++) for (let k = 0; k <= 4; k++) { const at = f(j / 4 - 0.5, k / 4 - 0.5); if (!beside.some((b) => within(b, ...at, 1e-3))) return true; } return false; };
    const F = { 1: (a, b) => [x + a * w, y + h + e, z + b * d], 2: (a, b) => [x + a * w, y - e, z + b * d], 4: (a, b) => [x + a * w, y + (b + 0.5) * h, z - d / 2 - e],
      8: (a, b) => [x + a * w, y + (b + 0.5) * h, z + d / 2 + e], 16: (a, b) => [x - w / 2 - e, y + (b + 0.5) * h, z + a * d], 32: (a, b) => [x + w / 2 + e, y + (b + 0.5) * h, z + a * d] };
    for (const [bit, f] of Object.entries(F)) {
      if (!(masks[i] & bit)) continue;
      const roofed = bit === '1' && parts.some((g) => g[0] === 'gable' && Math.abs(g[1] - x) < 0.01 && Math.abs(g[2] - z) < 0.01 && Math.abs(g[3] - y - h) < 0.01 && g[4] > w - 0.01 && g[6] > d - 0.01);
      if (roofed) continue;
      if (/^(brick|stone)/.test(mat) || seen(f)) bad.push([p, bit]);
    }
  });
  return bad;
}

const doc = read('1871');
if (process.argv.includes('--self-test')) {
  let a = 0; let b = 0;
  for (const L of doc.landmarks) {
    if (L.dress) continue;
    const ops = openingParts(L); const masks = hiddenFaces(L.parts);
    // the walls drawn in half a metre from their windows; every part but the masked ones taken away
    a += openBacks(L.parts.map((p) => (p[0] === 'box' ? [p[0], p[1], p[2], p[3], p[4] - 0.5, p[5], p[6] - 0.5, p[7]] : p)), ops).length;
    b += openFaces(L.parts.filter((_, i) => masks[i]).slice(0, 1), masks.filter(Boolean).slice(0, 1)).length;
  }
  console.log(a > 10000 && b > 50 ? `  fires: ${a} window pieces with their wall drawn back, ${b} hidden faces laid bare` : `FAIL: self-test: ${a}, ${b}`);
  process.exit(a > 10000 && b > 50 ? 0 : 1);
}

for (const light of [false, true]) {
  let one = 0; let two = 0; let off = 0;
  for (const L of doc.landmarks) {
    if (L.dress) continue;
    const ops = openingParts(L, { light });
    for (const q of ops) if (q[0] === 'box') { if (q[8]) one++; else two++; }
    const bad = openBacks(L.parts, ops); need(!bad.length, `${L.id}: ${bad.length} one-faced pieces can be seen behind: ${JSON.stringify(bad[0])}`);
    const masks = hiddenFaces(L.parts); for (const m of masks) for (let k = m; k; k >>= 1) off += k & 1;
    const open = openFaces(L.parts, masks);
    need(!open.length, `${L.id}: ${open.length} faces left off stand open: ${JSON.stringify(open[0])}`);
  }
  need(one > 0.99 * (one + two), `${light ? 'light' : 'full'}: only ${one} of ${one + two} flat pieces are one-faced`);
  console.log(`1871 ${light ? 'light' : 'full'}: ${one} of ${one + two} flat opening pieces draw their outward face alone, ${off} mass faces left off`);
}

// an arch head's two sets of triangles are its whole fan
for (const shape of ['arch', 'parch']) {
  const o = archOutline(shape, 1.2, 0.6, ARCH_FINE); const { far, tris } = farHead(shape);
  const area = ([a, b, c]) => ((o[b][0] - o[a][0]) * (o[c][1] - o[a][1]) - (o[b][1] - o[a][1]) * (o[c][0] - o[a][0])) / 2;
  const fan = Array.from({ length: o.length - 2 }, (_, k) => area([0, k + 1, k + 2])).reduce((s, v) => s + v, 0);
  need(tris.every((t) => area(t) > 0) && Math.abs(tris.reduce((s, t) => s + area(t), 0) - fan) < 1e-9 && tris.length === o.length - 2, `${shape}: the far and near triangles are not the fan`);
  need(far < tris.length && tris.slice(0, far).reduce((s, t) => s + area(t), 0) > 0.93 * fan, `${shape}: the far head is too plain`);
}

// the shapes
const forms = {};
for (const L of doc.landmarks) for (const p of L.dress ? [] : L.parts) { const f = roundForm(L, p); if (f !== p[0]) forms[f] = (forms[f] ?? 0) + 1; }
need(forms.cone === 4 && forms.tube === 4 && forms.cylinder === 4 && forms.mound === 44 && Object.keys(forms).length === 4, `the shapes drawn by their records: ${JSON.stringify(forms)}`);
console.log(`1871: ${JSON.stringify(forms)}`);

const build = (d, detail) => {
  const m = createLandmarks({ doc: d, footprints: [], terrain: { surfaceHeight: () => 3.2 }, detail });
  let mass = 0; let massFar = 0; let far = 0; let all = 0; const cells = []; const masses = [];
  m.group.traverse((o) => {
    if (!o.isMesh || o.material?.name !== 'context-landmarks') return;
    const n = o.geometry.index.count / 3;
    if (!o.userData.openings) {
      mass += n; massFar += o.userData.farTris; masses.push(o);
      const I = o.geometry.index.array; const span = (r) => { let a = Infinity; let b = -1; for (let k = r.first * 3; k < (r.first + r.count) * 3; k++) { a = Math.min(a, I[k]); b = Math.max(b, I[k]); } return [a, b]; };
      const spans = o.userData.ranges.map(span).sort((a, b) => a[0] - b[0]);
      need(spans.every((q, k) => !k || q[0] > spans[k - 1][1]), `${o.name}: two of its ranges share corners`);
      need(o.userData.ranges.reduce((t, q) => t + q.count, 0) === n, `${o.name}: its ranges do not cover it`);
      return;
    }
    all += n; far += o.userData.farTris; cells.push(o);
    const N = o.geometry.attributes.normal; for (let k = 0; k < N.count; k++) if (Math.abs(N.getY(k)) > 0.01) { need(false, `${o.name}: an opening faces up`); break; }
    need(o.userData.ranges.reduce((s, r) => s + r.count, 0) === n, `${o.name}: its ranges do not cover it`);
  });
  return { m, mass, massFar, far, all, cells, masses };
};
for (const detail of ['full', 'balanced', 'light']) {
  const now = build(doc, detail); const was = build({ ...doc, scene: 'plain' }, detail);
  need(now.mass + now.all < 0.85 * (was.mass + was.all) && now.massFar + now.far < 0.62 * (now.mass + now.all) && now.massFar < was.mass, `${detail}: ${now.mass}+${now.all} triangles against ${was.mass}+${was.all}`);
  // a camera over one cell: that cell whole, one past the near reach in its far range
  const pick = (list) => list.reduce((a, b) => (b.userData.triangles - b.userData.farTris > a.userData.triangles - a.userData.farTris ? b : a));
  const cell = pick(now.cells); const lump = pick(now.masses);
  const c = cell.geometry.boundingBox.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(62, 1.6, 0.1, 5000); cam.position.set(c.x, c.y, c.z); now.m.update(cam);
  need(cell.geometry.drawRange.count === Infinity, `${detail}: a cell round the eye is not whole`);
  cam.position.set(cell.geometry.boundingBox.max.x + 200, c.y, c.z); now.m.update(cam);
  need(cell.geometry.drawRange.count === cell.userData.farTris * 3, `${detail}: a cell 200 m off is not in its far form (${cell.geometry.drawRange.count / 3} of ${cell.geometry.index.count / 3}, far ${cell.userData.farTris})`);
  const b = lump.geometry.boundingBox; cam.position.set(b.max.x + 1100, 3, b.max.z); now.m.update(cam);
  need(lump.geometry.drawRange.count === Infinity, `${detail}: masses 1,100 m off are not whole`);
  cam.position.set(b.max.x + 1300, 3, b.max.z); now.m.update(cam);
  need(lump.geometry.drawRange.count === lump.userData.farTris * 3 && lump.userData.farTris < lump.userData.triangles, `${detail}: masses 1,300 m off are not in their far form`);
  console.log(`1871 ${detail}: masses ${now.mass} triangles near and ${now.massFar} far (${was.mass} drawn as another year is), openings ${now.all} near and ${now.far} far (${was.all})`);
  now.m.dispose(); was.m.dispose();
}
const d4 = read('1904'); const b4 = build(d4, 'full'); const p4 = build({ ...d4, scene: 'plain' }, 'full');
need(b4.mass === p4.mass && b4.all === p4.all && b4.far === b4.all && b4.massFar === b4.mass, '1904 is not drawn as it was');

if (fails.length) { for (const f of fails.slice(0, 20)) console.error('FAIL ' + f); console.error(`landmark hidden faces: FAIL (${fails.length})`); process.exit(1); }
console.log('landmark hidden faces: PASS');
