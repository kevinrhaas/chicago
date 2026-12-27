// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4309 (People H24, round 12): the faults the round-11 review still saw on build-server pictures of
 * dev (REVIEW-2026-12-27-r11, run 52130575776), measured in Node:
 *
 *  1. "the wool lapels have a pale, mottled wash" (materials/wool.jpg, W. W. Kimball's charcoal sack
 *     coat): what shows of a lapel is its facing (human-frockcoat.js faceLapels, split from the tie
 *     by human-menswear.js splitLapelSilk), which on a sack coat is cut in the coat's own colour and
 *     pattern but was drawn as the tie's silk. Measured: the cloth fabric.js gives Kimball's facing,
 *     its roughness and lustre, and the peak of its sun highlight (three's GGX at the half vector,
 *     times the lustre) against his coat's, before (no `facing` in the dress) and after;
 *  2. "the pinstripes kink across them": the facing's lay (the way its stripes run) was read off all
 *     the points of the tie's mesh it shares, so its roll line was the tie's, upright, while the lapel
 *     piece beside it at the notch leaned at twice its own roll line's slant. Measured on the dressed
 *     body (dress()'s own passes): each piece's stripe angle, the turn between them, and the jump in
 *     the stripe's phase (in repeats) between the facing and the lapel piece where they meet;
 *  3. "the silk looks like plastic or latex" (materials/silk.jpg, Mrs. Armour's mauve figured silk):
 *     the hue of its highlight against its colour's (a plastic's highlight is white), and the share of
 *     a 10 cm patch of the bodice, at the materials sheet's 0.8 mm a pixel, whose shading normal is
 *     tipped over 8 degrees by the cloth's relief (a latex is smooth; a silk breaks its light in crisp
 *     creases), and the sun's lobe on it, round as a plastic's before, drawn out across the thread
 *     after (fabric.js chiSilkDirect), no brighter at its peak. Fixed values for felt, wool, cotton
 *     and leather are checked unchanged.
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
const out = { facing: {}, lay: {}, silk: {} };
const deg = (r) => r * 180 / Math.PI;

// ---- 1. the facing's cloth ----------------------------------------------------------------------
const KIMBALL = { asset: 'glessner_john_j_1904', colours: { garment_outer__frock_coat_black: [0.048, 0.047, 0.044] }, hide: [], worn: 'charcoal coat and trousers' };
const dealt = MW.tailorDress(KIMBALL, { key: 'pa1904_kimball_william_w', asset: 'glessner_john_j_1904', year: 1904 });
assert.equal(dealt.facing, 'coat', 'Kimball is dealt a sack coat: its facing is its own cloth');
for (const s of MW.SEASONS) assert.equal(dealt.seasons[s].facing, 'coat', `and in ${s}`);
// a frock coat (a man of 1904 who keeps his skirts): its facing stays silk
let frock = null;
for (let i = 0; i < 400 && !frock; i++) { const d = MW.tailorDress({ ...KIMBALL, worn: 'black frock coat' }, { key: `t4309_r12_${i}`, asset: 'glessner_john_j_1904', year: 1904 }); if (!d.hide.includes('frock_coat_skirts')) frock = d; }
assert(frock && frock.facing === 'silk', 'a frock coat\'s facing is silk');
const THREE_ = THREE;
const looked = (name, rgb, rough) => { const m = new THREE_.MeshStandardMaterial({ roughness: rough }); m.name = name; m.color.setRGB(...rgb, THREE_.LinearSRGBColorSpace); return m; };
function wear(facing) {
  const root = new THREE_.Group();
  const coat = looked('garment_outer__frock_coat_black', dealt.colours.garment_outer__frock_coat_black, 0.86);
  const face = looked('accessory__lapel_silk', dealt.colours.accessory__lapel_silk, 0.45);   // the tie's clone
  root.add(new THREE_.Mesh(new THREE_.BufferGeometry(), coat), new THREE_.Mesh(new THREE_.BufferGeometry(), face));
  F.wearCloths(root, dealt.worn, facing);
  const cc = F.patchFabric(coat), fc = F.patchFabric(face);
  return { coat: { cloth: cc, roughness: coat.roughness, lustre: cc.lustre ?? 0 }, face: { cloth: fc, roughness: face.roughness, lustre: fc.lustre ?? 0 } };
}
// the sun's highlight at its peak (N = H), GGX as three r185 draws it: D = a2 / (pi (NH^2 (a2 - 1) + 1)^2), a = r^2
const peak = (r, lus) => lus / (Math.PI * (r * r) ** 2);
const before = wear(null), after = wear('coat');
const pk = (w) => +(peak(w.face.roughness, 1 + w.face.lustre) / peak(w.coat.roughness, 1 + w.coat.lustre)).toFixed(2);
out.facing = {
  before: { cloth: before.face.cloth === F.NECK_SILK ? 'neck silk' : '?', roughness: before.face.roughness, lustre: before.face.lustre, highlight_over_coat: pk(before) },
  after: { cloth: after.face.cloth === F.COAT_FACING ? 'the coat\'s wool' : '?', roughness: after.face.roughness, lustre: after.face.lustre, highlight_over_coat: pk(after) },
  coat_roughness: after.coat.roughness,
};
console.log(`1. Kimball's lapel facing: before ${out.facing.before.cloth}, roughness ${before.face.roughness}, lustre ${before.face.lustre}, sun highlight ${out.facing.before.highlight_over_coat}x his coat's -> after ${out.facing.after.cloth}, roughness ${after.face.roughness}, lustre ${after.face.lustre}, ${out.facing.after.highlight_over_coat}x (coat ${after.coat.roughness})`);
assert.equal(after.face.cloth, F.COAT_FACING); assert.equal(after.face.roughness, after.coat.roughness, 'the facing is as rough as its coat');
assert.equal(after.face.lustre, 0); assert(Math.abs(pk(after) - 1) < 1e-9, 'its highlight is its coat\'s');
assert.equal(before.face.cloth, F.NECK_SILK, 'before: drawn as the tie\'s silk');

// ---- 2. the facing's lay ------------------------------------------------------------------------
const g = dress(await load('glessner_john_j_1904', 0), 'glessner_john_j_1904');
const meshes = []; g.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
const fac = meshes.find((m) => F.FACING_PIECE.test(m.name)), lap = meshes.find((m) => /frock_coat_lapels/.test(m.name));
assert(fac && lap, 'the dressed body has a facing and a lapel piece');
const angle = (lay) => deg(Math.atan2(lay[0][1], -lay[0][0]));   // the stripes' lean off upright
const layB = { facing: F.lapelLay(fac.geometry), piece: F.lapelLay(lap.geometry) };
const layA = { facing: F.facingLay(fac), piece: F.facingLay(lap) ?? F.lapelLay(lap.geometry) };
// where they meet: facing points within 1 cm of a lapel-piece point; the stripe's phase from each lay
const pf = fac.geometry.attributes.position, pl = lap.geometry.attributes.position, used = F.usedPoints(fac.geometry);
const lpts = F.usedPoints(lap.geometry).map((i) => [Math.abs(pl.getX(i)), pl.getY(i), pl.getZ(i)]);
const repeat = (dealt.finery?.accessory__lapel_silk?.pattern?.repeat_m ?? 0.0128) * 1.094;   // bind units (a metre is 1/0.914)
const jump = (lay) => {
  const j = [];
  for (const i of used) {
    const a = [Math.abs(pf.getX(i)), pf.getY(i), pf.getZ(i)];
    const near = lpts.find((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.011);
    if (!near) continue;
    // the same place drawn by the facing (lay.facing) and by the piece (lay.piece): their phases
    const ph = (L, v) => (L[0][0] * v[0] + L[0][1] * v[1] + L[0][2] * v[2]) / repeat;
    const d = ph(lay.facing, near) - ph(lay.piece, near);
    j.push(Math.abs(d - Math.round(d)));
  }
  return { n: j.length, mean: j.length ? j.reduce((s, x) => s + x, 0) / j.length : 0 };
};
const jB = jump(layB), jA = jump(layA);
out.lay = {
  before: { facing_deg: +angle(layB.facing).toFixed(1), piece_deg: +angle(layB.piece).toFixed(1), turn_deg: +Math.abs(angle(layB.facing) - angle(layB.piece)).toFixed(1), phase_jump: +jB.mean.toFixed(3), at: jB.n },
  after: { facing_deg: +angle(layA.facing).toFixed(1), piece_deg: +angle(layA.piece).toFixed(1), turn_deg: +Math.abs(angle(layA.facing) - angle(layA.piece)).toFixed(1), phase_jump: +jA.mean.toFixed(3), at: jA.n },
  facing_points: used.length, facing_mesh_points: pf.count,
};
console.log(`2. stripes on the facing / on the lapel piece at the notch: before ${out.lay.before.facing_deg} / ${out.lay.before.piece_deg} deg off upright (a turn of ${out.lay.before.turn_deg} deg), phase jump ${out.lay.before.phase_jump} of a repeat at ${jB.n} points -> after ${out.lay.after.facing_deg} / ${out.lay.after.piece_deg} deg (${out.lay.after.turn_deg}), ${out.lay.after.phase_jump} (the facing's own front points, ${used.length} of the ${pf.count} it shares with the tie)`);
assert(Math.abs(angle(layB.facing)) < 2, 'before: the facing laid upright, as the tie');
assert(out.lay.after.turn_deg < 0.05 && jA.mean < 1e-6, 'after: facing and lapel piece laid alike, no jump');
assert(Math.abs(out.lay.after.facing_deg) > 5, 'after: the facing leans with its own roll line');

// ---- 3. silk ------------------------------------------------------------------------------------
const ARMOUR_FALL = [0.22, 0.14, 0.25];   // a mauve (her spring dress's colour; the fall's is set by the season)
const hueOf = (c) => { const top = Math.max(...c); return c.map((x) => x / top); };
const silk = 0.6, SL = F.SILK_LOOK;
const tintB = [1, 1, 1], tk = SL.tint * Math.min(1, silk * SL.finery), tintA = hueOf(ARMOUR_FALL).map((h) => 1 + (h - 1) * tk);
const chroma = (c) => { const m = (c[0] + c[1] + c[2]) / 3; return Math.hypot(c[0] - m, c[1] - m, c[2] - m) / m; };
const blackT = hueOf([0.012, 0.012, 0.014]).map((h) => 1 + (h - 1) * SL.tint);
out.silk.highlight = { colour_chroma: +chroma(ARMOUR_FALL).toFixed(3), before_chroma: +chroma(tintB).toFixed(3), after_chroma: +chroma(tintA).toFixed(3), black_silk_tint: blackT.map((x) => +x.toFixed(3)) };
// relief: a 10 cm patch of bodice, 0.8 mm a pixel, height = rumple (+ crisp); normal tip by the height's slope
const noise = (() => { const fract = (x) => x - Math.floor(x); const h = (x, y, z) => { let a = fract(x * 0.3183099 + 0.71) * 17, b = fract(y * 0.3183099 + 0.113) * 17, c = fract(z * 0.3183099 + 0.419) * 17; return fract(a * b * c * (a + b + c)); };
  return (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const L = (a, b, t) => a + (b - a) * t;
    return L(L(L(h(ix, iy, iz), h(ix + 1, iy, iz), fx), L(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), fx), fy), L(L(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), fx), L(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), fx), fy), fz); }; })();
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wool = F.CLOTHS.wool, px = 0.0008, hpx = px * Math.SQRT2;
function tipped(crispOn) {
  const Hf = (x, y) => {
    const p = [x, 1.2 + y, 0.12];
    const rumple = noise(p[0] * 13 + 7.1, p[1] * 13 + 7.1, p[2] * 13 + 7.1) * 0.65 + noise(p[0] * 31 + 3.7, p[1] * 31 + 3.7, p[2] * 31 + 3.7) * 0.35;
    let H = (rumple - 0.5) * wool.rumple * 0.01 * 0.6;
    if (crispOn) { const c = 1 - Math.abs(2 * noise(p[0] * SL.across + 2.9, p[1] * SL.down + 2.9, p[2] * SL.across + 2.9) - 1); H += silk * smooth(SL.ridge, 1, c) * SL.height * Math.min(1, Math.max(0, 2 - hpx * SL.fade)); }
    return H;
  };
  let over = 0, n = 0;
  for (let y = 0; y < 0.1; y += px) for (let x = 0; x < 0.1; x += px) {
    const gx = (Hf(x + px, y) - Hf(x, y)) / px, gy = (Hf(x, y + px) - Hf(x, y)) / px;
    if (deg(Math.atan(Math.hypot(gx, gy))) > 8) over++; n++;
  }
  return over / n;
}
out.silk.relief = { before_share_over_8deg: +tipped(false).toFixed(4), after_share_over_8deg: +tipped(true).toFixed(4) };
console.log(`3. Mrs. Armour's silk: its highlight's chroma ${out.silk.highlight.before_chroma} (white) -> ${out.silk.highlight.after_chroma} (her colour's ${out.silk.highlight.colour_chroma}); a black silk's tint ${out.silk.highlight.black_silk_tint.join(', ')} (white kept); share of a 10 cm bodice patch tipped over 8 degrees ${out.silk.relief.before_share_over_8deg} -> ${out.silk.relief.after_share_over_8deg}`);
assert(out.silk.highlight.after_chroma > 0.5 * out.silk.highlight.colour_chroma, 'a coloured silk\'s highlight carries its colour');
assert(blackT.every((x) => Math.abs(x - 1) < 0.15), 'a black silk keeps a near-white highlight (the lapel test)');
assert(out.silk.relief.after_share_over_8deg > 0.1 && out.silk.relief.before_share_over_8deg < 0.01, 'a silk breaks its light in crisp creases');
// the sun's lobe on her silk (roughness .74 x (1 - .6 x .6), fabric.js's finery step): its width
// across the warp over its width along it, where the distribution falls to half its peak, by
// fabric.js's own reshaping (chiSilkDirect), at her silk's degree; a plastic's (before) is round
{
  const r = 0.74 * (1 - 0.6 * silk), al = r * r, a2 = al * al, w = Math.min(1, silk * SL.finery);
  const at = al * (1 + (SL.along - 1) * w), ab = al * (1 + (SL.athwart - 1) * w);
  const D = (th, bh, nh) => 1 / (Math.PI * at * ab * ((th / at) ** 2 + (bh / ab) ** 2 + nh * nh) ** 2);
  const halfAt = (dir) => { let lo = 0, hi = Math.PI / 2; const peak = D(0, 0, 1);
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2, v = dir ? D(0, Math.sin(m), Math.cos(m)) : D(Math.sin(m), 0, Math.cos(m)); if (v > peak / 2) lo = m; else hi = m; } return lo; };
  const across = halfAt(1), along = halfAt(0), peakRatio = D(0, 0, 1) / (1 / (Math.PI * a2));
  out.silk.lobe = { before_across_over_along: 1, after_across_over_along: +(across / along).toFixed(2), half_width_deg: [+(along * 180 / Math.PI).toFixed(1), +(across * 180 / Math.PI).toFixed(1)], peak_over_plastic: +peakRatio.toFixed(3) };
  console.log(`   its sun highlight's width across the thread over along it: 1 (round, a plastic's) -> ${out.silk.lobe.after_across_over_along} (half widths ${out.silk.lobe.half_width_deg.join(' / ')} deg along / across), its peak ${out.silk.lobe.peak_over_plastic}x the round one's`);
  assert(out.silk.lobe.after_across_over_along > 2.5 && peakRatio <= 1 && peakRatio > 0.95, 'a silk\'s highlight is drawn out across its thread, no brighter at its peak');
}
// nothing else moved: felt, wool, cotton and leather draw no crease and no tint
for (const c of [F.HATS.felt, F.CLOTHS.wool, F.CLOTHS.cotton_twill, F.CLOTHS.linen, F.HIDES.leather, F.HATS.plush, F.NECK_SILK, F.COAT_FACING]) assert(!(c.crisp > 0), 'no crease on a non-silk, nor on a tie, a pressed facing or a top hat\'s firm plush');

if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify(out, null, 2));
console.log('\nNode evidence only; no GPU, device or browser picture.\nPASS test_fabric_r12_facing_silk');
