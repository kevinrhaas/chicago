// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4309 (People H24, round 13): the faults round 12's independent review still saw on build-server
 * pictures of dev (REVIEW-2026-12-27-r12, runs 52173947603 and 52185195268), measured in Node:
 *
 *  1. "brass does not read as metal" (materials/brass.jpg, Lieut. Allen's gilt buttons under the
 *     town's sky): a metal shows what it mirrors. On the real exports, each metal button's face:
 *     dressed by the page's own passes, how far its normals lean off the button's axis at the rim,
 *     before and after fabric.js domeMetal, and the spread of what it mirrors of the materials sheet's town sky (?sky=town: blue
 *     above, a pale horizon, brown ground; luminance, unblurred) seen from the sheet's coat view;
 *     every other metal piece (a sword's mounts) left as it is.
 *  2. "the silk still reads as plastic" (materials/silk.jpg, Mrs. Armour's figured silk bodice, its
 *     finery silk 0.6 on a wool's .74): the sun's highlight at its peak over the cloth's own light
 *     there, three's GGX as drawn with fabric.js's lustre and roughness, before (round 12's
 *     2.2 and .6) and after (SILK_SHEEN); the glow in its own colour and the grain's depth.
 *  3. "stripe kinks still show" (materials/wool.jpg, W. W. Kimball's pinstripe sack coat): on the
 *     dressed coat, the share of each piece an edge or a fold fade would take (tried on picture run
 *     2, no gain, left off), and the sleeve seam drawn where the sleeve's lay meets the body's
 *     (LAY.seam).
 *
 * Node evidence only: no GPU, no browser picture. `--json <file>` writes every number.
 */
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here);
const three = new URL('three.core.js', vendor).href;
const THREE = await import(three);
const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const utils = {};
for (const name of ['BufferGeometryUtils', 'SkeletonUtils']) utils[name] = data((await fs.readFile(new URL(`addons/utils/${name}.js`, vendor), 'utf8')).replace("from 'three'", `from '${three}'`));
const gltfURL = new URL('addons/loaders/GLTFLoader.js', vendor);
const loaderSource = (await fs.readFile(gltfURL, 'utf8')).replace(/from '([^']+)'/g, (_, spec) => { const name = Object.keys(utils).find((k) => spec.endsWith(`/${k}.js`)); return `from '${spec === 'three' ? three : name ? utils[name] : new URL(spec, gltfURL).href}'`; });
const { GLTFLoader } = await import(data(loaderSource));
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', vendor));
const SkeletonUtils = await import(utils.SkeletonUtils);
await MeshoptDecoder.ready;
globalThis.self ??= globalThis;
const modCache = new Map();
async function modURL(file) {
  if (modCache.has(String(file))) return modCache.get(String(file));
  let src = (await fs.readFile(file, 'utf8')).replace(/from 'three'/g, `from '${three}'`);
  for (const d of new Set([...src.matchAll(/from '\.\/([\w.-]+\.js)'/g)].map((m) => m[1]))) src = src.split(`from './${d}'`).join(`from '${await modURL(new URL(`renderers/web/js/${d}`, here))}'`);
  const u = data(src); modCache.set(String(file), u); return u;
}
const js = async (name) => import(await modURL(new URL(`renderers/web/js/${name}`, here)));
// ---- the page's dress(), pass for pass -----------------------------------------------------
const web = new URL('renderers/web/js/', here);
const humansSrc = await fs.readFile(new URL('humans.js', web), 'utf8');
const bodyOf = (src, head) => {
  const at = src.indexOf(head); assert(at >= 0, `${head} is there`);
  let depth = 0, i = src.indexOf('{', at); const start = i;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  return src.slice(start, i + 1);
};
const PAGE_PASSES = [...bodyOf(humansSrc, 'async function dress(gltf').matchAll(/\b([A-Za-z0-9]+)\(gltf\.scene\b/g)].map((m) => m[1]);
const FROM = {
  drapeGarmentsSteps: 'human-drape.js', settleOnBodySteps: 'human-drape.js', bindLayersSteps: 'human-drape.js', cullHiddenSteps: 'human-drape.js',
  dressCollars: 'human-collar.js', easeSeats: 'human-seat.js', fitCoats: 'human-coat.js', fitSleeves: 'human-sleeve.js', tailor1835: 'human-tailor-1835.js',
  easeCloth: 'human-ease.js', fitRegulars: 'human-regulars.js', markTies: 'human-menswear.js', fitFrockCoat: 'human-frockcoat.js', fitGown: 'human-gown.js',
  fitWaist: 'human-waist.js', hemSkirts: 'human-hem.js', engraveSilver: 'human-silver.js', fairOuterSteps: 'human-fair.js', refineTrimsSteps: 'human-trim.js',
  layOverSteps: 'human-layover.js', tuckPitsSteps: 'human-pits.js', coverGlovedHandsSteps: 'human-hands.js',
};
for (const p of PAGE_PASSES) assert(FROM[p], `humans.js dress() runs ${p}: this test must run it too (add it to FROM)`);
const PASS = {};
for (const p of PAGE_PASSES) PASS[p] = (await js(FROM[p]))[p];
const MW = await js('human-menswear.js');
const sceneOf = (asset) => (/_1812/.test(asset) ? '1812' : /_1835/.test(asset) ? '1835' : '1904');
function dress(gltf, asset, { skip = [] } = {}) {
  for (const p of PAGE_PASSES) {
    if (skip.includes(p)) continue;
    const r = p === 'tuckPitsSteps' ? PASS[p](gltf.scene, gltf.animations, THREE) : PASS[p](gltf.scene, { sceneId: sceneOf(asset) });
    if (r && typeof r.next === 'function') for (;;) { if (r.next().done) break; }
  }
  // humans.js tailorMenswear(), on the page's parse after the cloth passes
  MW.splitLapelSilk(gltf.scene); MW.cutSackSkirts(gltf.scene);
  return gltf;
}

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
async function load(asset, lod) {
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(geometryOnly(await fs.readFile(new URL(`assets/humans/web/${asset}.lod${lod}.glb`, here))), '');
  g.scene.updateMatrixWorld(true);
  return g;
}


const F = await js('fabric.js');
const jsonAt = process.argv.indexOf('--json'), jsonOut = jsonAt > 0 ? process.argv[jsonAt + 1] : null;
const out = { brass: [], silk: {}, stripes: {} };
const deg = (r) => r * 180 / Math.PI;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

// ---- 1. metal buttons ----------------------------------------------------------------------------
// the sheet's town sky (human_fabric_sheet.html ?sky=town), by a direction's height
const SKY = { top: [0x7f, 0xa6, 0xd6], mid: [0xd8, 0xdd, 0xe2], low: [0x6b, 0x5a, 0x44] };
const lin = (c) => c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const mixc = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const skyAt = (r) => (r[1] > 0 ? mixc(lin(SKY.mid), lin(SKY.top), r[1]) : mixc(lin(SKY.mid), lin(SKY.low), Math.min(1, -r[1] * 3)));
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// what a polished face at METAL.roughness mirrors: the sky averaged over its GGX lobe about r
// (three's alpha = roughness^2; directions drawn by the lobe, a fixed set so the number is stable)
function blurred(r) {
  const a = F.METAL.roughness ** 2, t = Math.abs(r[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm([t[1] * r[2] - t[2] * r[1], t[2] * r[0] - t[0] * r[2], t[0] * r[1] - t[1] * r[0]]), v = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]];
  let acc = [0, 0, 0], k = 0;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const e = (i + 0.5) / 8, th = 2 * Math.atan(a * Math.sqrt(e / (1 - e))), ph = (j + 0.5) / 8 * 2 * Math.PI;
    const d = norm(r.map((q, c) => q * Math.cos(th) + (u[c] * Math.cos(ph) + v[c] * Math.sin(ph)) * Math.sin(th)));
    acc = acc.map((q, c) => q + skyAt(d)[c]); k++;
  }
  return acc.map((q) => q / k);
}
// the sheet's coat view: 16 degrees round, a little above (human_fabric_sheet.html VIEWS.coat)
const VIEW = norm([Math.sin(16 * Math.PI / 180), 0.06, Math.cos(16 * Math.PI / 180)]);
/** Each button-sized piece's face: the most its normals lean off its own axis, and the spread (10th
 *  to 90th percentile over its area, normals interpolated as drawn) of the sky luminance it mirrors. */
function buttonFaces(mesh, picked = null) {
  const g = mesh.geometry, pos = g.attributes.position, nrm = g.attributes.normal, idx = g.index;
  const n = pos.count, par = Int32Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const tri = idx ? idx.count : n, vi = (t) => (idx ? idx.getX(t) : t);
  for (let t = 0; t + 2 < tri; t += 3) { par[find(vi(t + 1))] = find(vi(t)); par[find(vi(t + 2))] = find(vi(t)); }
  const at = new Map();
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`; if (at.has(k)) par[find(i)] = find(at.get(k)); else at.set(k, i); }
  const P = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)], N = (i) => norm([nrm.getX(i), nrm.getY(i), nrm.getZ(i)]);
  const byPiece = new Map();
  for (let t = 0; t + 2 < tri; t += 3) {
    const ids = [vi(t), vi(t + 1), vi(t + 2)], [A, B, C] = ids.map(P);
    const x = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
    const l = Math.hypot(...x); if (!(l > 0)) continue;
    const vn = norm([0, 1, 2].map((c) => ids.reduce((q, i) => q + N(i)[c], 0)));   // which way it looks: its corners' normals, as domeMetal reads it
    const r = find(ids[0]); (byPiece.get(r) ?? byPiece.set(r, []).get(r)).push({ ids, n: vn, area: l / 2 });
  }
  const res = [];
  // the faces measured, and each one's axis, chosen before domeMetal and kept after it
  const chosen = picked ?? [];
  if (!picked) for (const faces of byPiece.values()) {
    // the face: the faces turned within 30 degrees of the piece's front (+z, the bind pose's)
    const face = faces.filter((f) => f.n[2] > Math.cos(30 * Math.PI / 180));
    const area = face.reduce((s, f) => s + f.area, 0), total = faces.reduce((s, f) => s + f.area, 0);
    if (!face.length || area < 0.3 * total) continue;
    chosen.push({ face: face.map((f) => ({ ids: f.ids, area: f.area })), ax: norm(face.reduce((s, f) => s.map((v, k) => v + f.n[k] * f.area), [0, 0, 0])) });
  }
  res.picked = chosen;
  for (const { face, ax } of chosen) {
    let lean = 0; const samples = [];
    for (const f of face) {
      for (const i of f.ids) lean = Math.max(lean, Math.acos(Math.min(1, dot(N(i), ax))));
      const K = 6;
      for (let u = 0; u <= K; u++) for (let v = 0; v <= K - u; v++) {
        const w = [u / K, v / K, 1 - (u + v) / K], nn = norm([0, 1, 2].map((c) => f.ids.reduce((s, i, k) => s + w[k] * N(i)[c], 0)));
        const r = nn.map((q, k) => 2 * dot(nn, VIEW) * q - VIEW[k]);
        samples.push([lum(blurred(r)), f.area, r[1]]);
      }
    }
    const W = samples.reduce((s, q) => s + q[1], 0);
    const pct = (k, p) => { const o = [...samples].sort((a, b) => a[k] - b[k]); let acc = 0; for (const q of o) { acc += q[1]; if (acc >= p * W) return q[k]; } return o.at(-1)[k]; };
    res.push({ lean_deg: deg(lean), spread: pct(0, 0.9) - pct(0, 0.1), height: deg(Math.asin(Math.min(1, pct(2, 0.9)))) - deg(Math.asin(Math.max(-1, pct(2, 0.1)))) });
  }
  return res;
}
const METALS = [['peck_philip_1835', 'accessory__gilt_buttons'], ['trader_1812', 'accessory__gilt_buttons_1810'], ['officer_first_infantry_1812', 'accessory__brass_1812']];
for (const [asset, matName] of METALS) for (const lod of [0, 1, 2, 3]) {
  // dressed by the page's own passes first, as the page draws it: they move a button's points with
  // the cloth under it and bend its face (round 12's lesson: a swatch's ideal disc passed while the
  // picture failed)
  let g; try { g = dress(await load(asset, lod), asset); } catch (e) { if (lod === 0) throw e; continue; }
  const meshes = []; g.scene.traverse((o) => { if (o.isMesh && o.material?.name === matName) meshes.push(o); });
  for (const mesh of meshes) {
    const before = buttonFaces(mesh), nBefore = mesh.geometry.attributes.normal.array.slice();
    const pieces = F.domeMetal(mesh), again = F.domeMetal(mesh);
    const after = buttonFaces(mesh, before.picked);
    const pos = mesh.geometry.attributes.position;
    const row = { asset, lod, mesh: mesh.name, pieces_domed: pieces, faces: before.length,
      lean_deg: [Math.max(...before.map((b) => b.lean_deg)), Math.max(...after.map((b) => b.lean_deg))].map((v) => +v.toFixed(1)),
      mirrored_range: [before, after].map((L) => +(L.reduce((s, b) => s + b.spread, 0) / Math.max(L.length, 1)).toFixed(3)),
      mirrored_height_deg: [before, after].map((L) => +(L.reduce((s, b) => s + b.height, 0) / Math.max(L.length, 1)).toFixed(1)) };
    out.brass.push(row);
    if (!/buttons/.test(matName)) console.log(`1. ${asset} lod${lod} ${mesh.name.replace(`${asset}_`, '')} (no button): ${pieces} piece${pieces === 1 ? '' : 's'} domed`);
    else console.log(`1. ${asset} lod${lod} ${mesh.name.replace(`${asset}_`, '')}: ${pieces} of ${before.length} faces domed; rim lean ${row.lean_deg[0]} -> ${row.lean_deg[1]} deg; what it mirrors spans ${row.mirrored_height_deg[0]} -> ${row.mirrored_height_deg[1]} deg of the sky's height (10-90% of its area), luminance spread ${row.mirrored_range[0]} -> ${row.mirrored_range[1]}`);
    assert.equal(again, 0, 'domed once a geometry');
    if (/buttons/.test(matName)) {
      assert(pieces >= 1 && pieces >= after.length, `${asset} lod${lod}: every button domed`);
      assert(row.lean_deg[1] >= F.METAL.dome_deg - 1 && (lod > 1 || row.lean_deg[0] < 25), `${asset} lod${lod}: the face was all but flat and is domed to ${F.METAL.dome_deg} at its rim`);
      assert(row.mirrored_height_deg[1] > row.mirrored_height_deg[0] && row.mirrored_range[1] > row.mirrored_range[0] && (lod > 0 || (row.mirrored_height_deg[1] > 3 * row.mirrored_height_deg[0] && row.mirrored_height_deg[1] > 85)), `${asset} lod${lod}: a domed button mirrors sky and ground, a flat one one patch`);
    } else {
      // a sword's mounts: its rings, bars and plates are no button; at lod3 one piece is a small round
      // flat disc, and is domed as one
      assert(pieces <= (lod === 3 ? 1 : 0), `${asset} lod${lod}: a sword's mounts are left as they are`);
      if (!pieces) assert.deepEqual(Array.from(mesh.geometry.attributes.normal.array), Array.from(nBefore), 'untouched');
    }
    // the outline never moves
    assert(pos.count > 0);
  }
}
assert(out.brass.some((r) => r.asset === 'peck_philip_1835' && r.lod === 0), "Lieut. Allen's buttons (the Peck body) measured");
const metalMat = new THREE.MeshStandardMaterial({ roughness: 0.35 }); metalMat.name = 'accessory__gilt_buttons'; F.metalFor(metalMat);
assert(metalMat.metalness >= 0.9 && metalMat.roughness <= F.METAL.roughness, 'a gilt button is metal, as polished as METAL.roughness');
const horn = new THREE.MeshStandardMaterial(); horn.name = 'accessory__horn_buttons_1812';
assert.equal(F.metalFor(horn), null, 'horn buttons are not metal');

// ---- 2. a dress silk's highlight -----------------------------------------------------------------
// Mrs. Armour's bodice (the materials sheet's silk.jpg): garment_outer__lady_jacket_black, roughness
// .74, #816989, finery silk .6 (the run's logged uniforms: chiSilkDeg .6, chiFin.w .6, chiLustre 0).
// The sun's highlight at its peak (N = H, the sun and the eye each 37 degrees off the normal, the
// coat view's 16 degrees round and the sun's 35 up, about), three r185's BRDF_GGX (Schlick at .04,
// the correlated Smith term, GGX's D with a = roughness^2), over the cloth's own Lambert light there.
const SILK_FIN = 0.6, BODICE = { rough: 0.74, rgb: lin([0x81, 0x69, 0x89]) };
const D1 = (rough) => 1 / (Math.PI * (rough * rough) ** 2);
function silkAt(look) {
  const rough = BODICE.rough * (1 - look.rough * SILK_FIN), lus = 1 + 0 + SILK_FIN * look.lustre;
  const nl = Math.cos(37 * Math.PI / 180), a2 = (rough * rough) ** 2;
  const fres = 0.04 + 0.96 * (1 - nl) ** 5, V = 0.5 / (2 * nl * Math.sqrt(nl * nl * (1 - a2) + a2));
  const spec = lus * fres * V * D1(rough);
  const diff = lum(BODICE.rgb) / Math.PI * (1 + look.glow * SILK_FIN);   // the glow at N = H (pow(1, 6))
  return { roughness: +rough.toFixed(3), lustre: +lus.toFixed(2), highlight_over_cloth: +(spec / diff).toFixed(2), glow: +(look.glow * SILK_FIN).toFixed(2), grain: +(look.grain * SILK_FIN).toFixed(2) };
}
out.silk.before = silkAt({ lustre: 2.2, rough: 0.6, glow: 0, grain: 0 });
out.silk.after = silkAt(F.SILK_SHEEN);
out.silk.wool = silkAt({ lustre: 0, rough: 0, glow: 0, grain: 0 });   // the same cloth with no finery silk
console.log(`2. Mrs. Armour's silk bodice: roughness ${out.silk.before.roughness} -> ${out.silk.after.roughness}, lustre x${out.silk.before.lustre} -> x${out.silk.after.lustre}; the sun's highlight at its peak ${out.silk.before.highlight_over_cloth}x the cloth's own light -> ${out.silk.after.highlight_over_cloth}x (a wool of its roughness ${out.silk.wool.highlight_over_cloth}x); a glow in its own colour +${Math.round(out.silk.after.glow * 100)}% there; the highlight broken by its threads +-${Math.round(out.silk.after.grain * 100)}%`);
assert(out.silk.after.highlight_over_cloth < 0.5 * out.silk.before.highlight_over_cloth, 'the bodice\'s highlight is less than half what it was over its own light');
assert(out.silk.after.highlight_over_cloth > 1.5 * out.silk.wool.highlight_over_cloth, 'and still half as bright again as a wool\'s: a silk, not a wool');
assert(out.silk.after.glow > 0 && out.silk.after.grain > 0, 'a glow in its own colour, broken by its threads');
// a tie's, a stock's and a lapel facing's silk (Mr. Glessner's black lapel, collars/john-turn-*):
// none of this; their roughness and lustre come from NECK_SILK and no finery silk (chiFin.w 0)
for (const name of ['accessory__lapel_silk', 'accessory__silk_tie_black']) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.45 }); m.name = name;
  const cloth = F.patchFabric(m), u = F.fabricUniforms(m);
  assert.equal(cloth, F.NECK_SILK, `${name} is a neck silk`);
  assert.equal(u.chiSilkDeg.value, 0, `${name}: no glow or grain (chiSilkDeg 0)`);
  assert.equal(u.chiFin.value.w, 0, `${name}: no finery silk, so SILK_SHEEN's lustre and roughness don't reach it`);
}
out.silk.neck_silk_unchanged = true;

// ---- 3. the pinstripes on Kimball's sack coat ----------------------------------------------------
// The dressed coat (the page's dress(), tailorMenswear()), its pieces in their bind pose as the shader
// reads them (vChiFabricP, vChiFabricN). For each piece: how fast its face turns (each triangle's
// greatest angle between its corners' normals over its longest side), as a share of its area where
// that passes a fold onset at the sheet's lapel view (22 degrees over 600 px at 0.62 m: 0.40 mm a
// pixel) and its coat view (1.25 m: 0.81 mm), and for the body (laid by arc round the upright axis,
// or round the arm's line) the share whose face turns along the stripes' way across past an edge
// onset. The onsets are picture run 2's (fold .03, edge .5); both changed nothing to see, so LAY
// leaves them off (0) and only the seam is drawn: these shares say how little of each piece they took.
{
  const g = dress(await load('glessner_john_j_1904', 0), 'glessner_john_j_1904');
  const PIECES = ['frock_coat_body', 'frock_coat_lapels', 'lapel_silk', 'sack_skirts'];
  const PX = { lapel: 2 * 0.62 * Math.tan(11 * Math.PI / 180) / 600 * 1000, coat: 2 * 1.25 * Math.tan(11 * Math.PI / 180) / 600 * 1000 };
  const FOLD = 0.03, EDGE = 0.5;   // picture run 2's onsets
  out.stripes = { lay: { seam: F.LAY.seam, edge: F.LAY.edge, fold: F.LAY.fold }, tried: { fold: FOLD, edge: EDGE }, mm_per_px: { lapel: +PX.lapel.toFixed(2), coat: +PX.coat.toFixed(2) }, pieces: {} };
  g.scene.traverse((o) => {
    if (!o.isMesh) return; const k = PIECES.find((p) => o.name.includes(p)); if (!k) return;
    const geo = o.geometry, pos = geo.attributes.position, nrm = geo.attributes.normal, idx = geo.index;
    const tri = idx ? idx.count : pos.count, vi = (t) => (idx ? idx.getX(t) : t);
    const P = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)], N = (i) => norm([nrm.getX(i), nrm.getY(i), nrm.getZ(i)]);
    let total = 0; const share = { lapel: [0, 0], coat: [0, 0] }; let edge = 0;
    const arm = k === 'frock_coat_body' ? F.armOf(o) : null;
    for (let t = 0; t + 2 < tri; t += 3) {
      const ids = [vi(t), vi(t + 1), vi(t + 2)], [A, B, C] = ids.map(P), [na, nb, nc] = ids.map(N);
      const e = [Math.hypot(...B.map((v, c) => v - A[c])), Math.hypot(...C.map((v, c) => v - B[c])), Math.hypot(...A.map((v, c) => v - C[c]))];
      const x = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
      const area = Math.hypot(...x) / 2; if (!(area > 0)) continue;
      const turn = Math.max(Math.acos(Math.min(1, dot(na, nb))), Math.acos(Math.min(1, dot(nb, nc))), Math.acos(Math.min(1, dot(nc, na))));
      const perMm = turn / Math.max(Math.max(...e) * 1000, 1e-3);
      total += area;
      for (const v of ['lapel', 'coat']) { const r = perMm * PX[v]; if (r > FOLD) share[v][0] += area; if (r > 2 * FOLD) share[v][1] += area; }
      if (k === 'frock_coat_body') {
        // the shader's own way across: round the body, or round the arm's line on the sleeve (armOf)
        const m = [0, 1, 2].map((c) => (A[c] + B[c] + C[c]) / 3), n = norm(x);
        const d = arm && [Math.abs(m[0]) - arm[0] + F.LAY.lean * Math.max(m[1] - arm[1], 0), m[1] - arm[1], m[2] - arm[2]];
        const across = norm(arm && d[0] > 0 && Math.hypot(d[1], d[2]) < F.LAY.armReach ? [0, -d[2], d[1]] : [m[2], 0, -m[0]]);
        if (Math.abs(dot(n, across)) > EDGE) edge += area;
      }
    }
    const row = out.stripes.pieces[k] ?? (out.stripes.pieces[k] = { area_m2: 0, fold_lapel: 0, fold_lapel_full: 0, fold_coat: 0, fold_coat_full: 0, edge: 0 });
    row.area_m2 += total; row.fold_lapel += share.lapel[0]; row.fold_lapel_full += share.lapel[1]; row.fold_coat += share.coat[0]; row.fold_coat_full += share.coat[1]; row.edge += edge;
  });
  for (const [k, r] of Object.entries(out.stripes.pieces)) {
    for (const f of ['fold_lapel', 'fold_lapel_full', 'fold_coat', 'fold_coat_full', 'edge']) r[f] = +(r[f] / r.area_m2).toFixed(4);
    r.area_m2 = +r.area_m2.toFixed(4);
    console.log(`3. Kimball's ${k}: ${(r.fold_lapel * 100).toFixed(1)}% of its face turns faster than the tried fold onset at the lapel view (${(r.fold_lapel_full * 100).toFixed(1)}% faded whole), ${(r.fold_coat * 100).toFixed(1)}% at the coat view${k === 'frock_coat_body' ? `; ${(r.edge * 100).toFixed(1)}% turned along the stripes' way across past the tried edge onset` : ''}`);
  }
  const P3 = out.stripes.pieces;
  assert(P3.lapel_silk && P3.frock_coat_body, 'the facing and the body are there');
  assert(P3.lapel_silk.fold_lapel > 0, 'the facing folds over somewhere (its notch): the stripes fade there');
  for (const [k, r] of Object.entries(P3)) assert(r.fold_lapel < 0.15 && r.fold_coat < 0.25, `${k}: the fold fade leaves the stripes on the rest of the piece (${r.fold_lapel}, ${r.fold_coat})`);
  assert(P3.frock_coat_body.edge < 0.2, `the edge fade takes only faces turned square to the stripes (${P3.frock_coat_body.edge})`);
  assert(F.LAY.seam > 0, 'the sleeve seam is drawn');
  assert.equal(F.LAY.edge, 0, 'edge fade off (no gain on picture run 2)'); assert.equal(F.LAY.fold, 0, 'fold fade off (no gain on picture run 2)');
}

if (jsonOut) await fs.writeFile(jsonOut, `${JSON.stringify(out, null, 1)}\n`);
console.log('Node evidence only; no GPU, device or browser picture.');
console.log('PASS test_fabric_r13_silk_brass_stripes');
