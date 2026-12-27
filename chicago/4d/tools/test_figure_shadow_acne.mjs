// SPDX-License-Identifier: GPL-3.0-or-later
// T-4297 / T-4309 (People H11, H24), round 9: why the review's close-ups striped, measured on the
// figures themselves, and the stages' fix.
//
// An independent reviewer looked at build-server pictures of dev (#3351: headless Chromium,
// software WebGL, 960x600) and saw: striped moire over face, hat and coat under the lamp
// (skin/john-lamplight, skin/isabella-lamplight); a backlit face with no rim or ear glow
// (skin/potawatomi_woman-backlight); moire on a silk bodice and rings round wool sleeves, and
// "glossy black holes" on the silk's yoke (materials/silk, materials/wool).
//
// Three candidate causes were named: shadow acne (too little shadow bias for the light's texel),
// a weave or normal texture without mipmaps, and specular aliasing. This file measures each:
//
//  1. ACNE. Every person's materials are double-sided (read from each export), so three r185 draws
//     both faces into a shadow map and a lit surface is tested against its own stored depth.
//     A surface lit at angle a off its normal runs texel * tan(a) deeper than that in one texel,
//     and PCF reaches `reach` texels (directional: 0.9 * radius by its Vogel disc plus 1 for the
//     hardware 2x2; point: half a texel, as a cube face is two units over its size, plus 1).
//     A sample is free of its own shadow when depthBias * cos(a) + normalBias >= reach * texel * sin(a)
//     (the normal offset buys normalBias / cos(a) of depth). For each light exactly as the review
//     set it (people_review_shots.mjs on #3351: the stage's sun, its lamp, the fabric sheet's sun) and
//     each figure's camera-facing, lit triangles (bind pose, the export's own geometry), this
//     prints the share of area that fails, BEFORE (the stage as on dev) and AFTER (figure-shade.js
//     calibrateFigureShadow, which the two stages now call). Depth precision is printed too, to
//     show it is not the cause (a 24-bit depth at the face resolves well under a micrometre).
//  2. THE WEAVE. fabric.js's weave is procedural (no texture; the exports' garments carry no
//     normal map, read below) and fades by its own per-pixel rate. At the closest review views
//     (the sheet's "coat" 1.25 m with a 22 degree lens; the stage's 1 m with 30) its fade and its
//     the brightness it can still swing past Nyquist are computed (under half a percent).
//  3. JET. The bead's size on Mrs. Armour's recorded jet trims (data/humans/variation), before
//     (a fifth of the band's half-width) and after (fabric.js JET.pitch_m), and its fade.
//  4. BACKLIGHT. Where the review's backlight sun falls on the potawatomi woman's head: the sun-side
//     ear's area facing the camera, and the lit skin at the silhouette a rim could show on.
//
// Node evidence only: no device, no GPU, no picture is drawn. `--json <file>` writes the numbers.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const engine = new URL('renderers/web/vendor/three-0.185.1/', here);
const threeURL = new URL('three.module.js', engine).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: threeURL, shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: new URL(s.slice(6), engine).href, shortCircuit: true } : next(s, c)) });
const T = await import(threeURL);
const { GLTFLoader } = await import(new URL('addons/loaders/GLTFLoader.js', engine).href);
const { MeshoptDecoder } = await import(new URL('addons/libs/meshopt_decoder.module.js', engine).href);
const SHADE = await import(new URL('renderers/web/js/figure-shade.js', here));
const { TRANSMISSION } = await import(new URL('renderers/web/js/skin-light.js', here));
const TRANSMIT_WRAP = TRANSMISSION.wrap;   // light through skin where N.L < wrap (human-skin.js chiSkinDirect)
const F = await import(new URL('renderers/web/js/fabric.js', here));
const argv = process.argv.slice(2);
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const out = { cause: {}, acne: [], weave: [], jet: [], backlight: {} };
const pct = (x) => `${(100 * x).toFixed(1)}%`;

globalThis.self = globalThis;
globalThis.ProgressEvent = class extends Event { constructor(t, i = {}) { super(t); Object.assign(this, i); } };
await MeshoptDecoder.ready;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register((parser) => ({ name: 'GEOMETRY_ONLY', loadMaterial(i) { const m = new T.MeshStandardMaterial(); m.name = parser.json.materials[i].name ?? ''; m.side = parser.json.materials[i].doubleSided ? T.DoubleSide : T.FrontSide; return Promise.resolve(m); } }));

// ---------------------------------------------------------------------------------------------
// The figures, bind pose, world metres; triangles with area, normal and centre, by material.
async function figure(asset) {
  const raw = await fs.readFile(new URL(`assets/humans/web/${asset}.lod0.glb`, here));
  const g = await loader.parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), '');
  g.scene.updateMatrixWorld(true);
  const tris = [], v = [new T.Vector3(), new T.Vector3(), new T.Vector3()], e1 = new T.Vector3(), e2 = new T.Vector3();
  let head = null, neck = null, sided = [], unitsPerM = null;
  g.scene.traverse((o) => { if (o.isBone && o.name === 'head') head = o.getWorldPosition(new T.Vector3()); if (o.isBone && o.name === 'neck_01') neck = o.getWorldPosition(new T.Vector3()); });
  g.scene.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    m.skeleton.update();
    const mat = m.material, pos = m.geometry.attributes.position, idx = m.geometry.index;
    sided.push([mat.name, mat.side === T.DoubleSide]);
    if (unitsPerM === null && mat.name === 'skin') {
      // bind units a metre: the attribute's height over the world height it skins to
      let lo = Infinity, hi = -Infinity, wlo = Infinity, whi = -Infinity; const w = new T.Vector3();
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < lo) lo = y; if (y > hi) hi = y; m.getVertexPosition(i, w).applyMatrix4(m.matrixWorld); if (w.y < wlo) wlo = w.y; if (w.y > whi) whi = w.y; }
      unitsPerM = (hi - lo) / (whi - wlo);
    }
    const world = new Float64Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { m.getVertexPosition(i, v[0]).applyMatrix4(m.matrixWorld); world.set([v[0].x, v[0].y, v[0].z], 3 * i); }
    for (let t = 0; t < idx.count; t += 3) {
      for (let k = 0; k < 3; k++) { const j = idx.getX(t + k); v[k].set(world[3 * j], world[3 * j + 1], world[3 * j + 2]); }
      e1.subVectors(v[1], v[0]); e2.subVectors(v[2], v[0]);
      const n = new T.Vector3().crossVectors(e1, e2), a = n.length() / 2;
      if (!(a > 0)) continue;
      tris.push({ mat: mat.name, area: a, n: n.normalize(), c: new T.Vector3().add(v[0]).add(v[1]).add(v[2]).multiplyScalar(1 / 3), v: v.map((x) => x.clone()) });
    }
  });
  assert(head && neck, `${asset}: head and neck bones`);
  return { asset, tris, head, neck, sided, unitsPerM, materials: JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12))).materials };
}

// Regions: the face and head (skin above the neck bone), the hat, the coat front (garments over the
// torso, inside the shoulders: the bind pose holds the arms out, so the sleeves are left to `sleeve`).
const REGION = {
  face: (t, f) => t.mat === 'skin' && t.c.y > f.neck.y,
  hat: (t) => /^headwear__/.test(t.mat),
  coat: (t, f) => /^garment_(outer|upper)__/.test(t.mat) && Math.abs(t.c.x - f.head.x) < 0.2 && t.c.y < f.neck.y,
  sleeve: (t, f) => /^garment_(outer|upper)__/.test(t.mat) && Math.abs(t.c.x - f.head.x) >= 0.24,
};

// ---------------------------------------------------------------------------------------------
// The review's lights (people_review_shots.mjs on #3351), in the figure's own frame: it faces +z
// and the camera stands 1 m from the head bone, 15 degrees off its facing, 7 cm above the head.
// (The stage turns the figure to face east; the review places every light from the camera's
// bearing, so the frame is the same turned.) The stage's sun: 2048 over 6 m, near 0.5, far 30,
// depth bias -0.0005, PCF radius 1. The review's lamp: a PointLight, 1024 a face, near 0.5,
// far 500, no bias. The sheet's sun: 1024 over 4 m by 3.5 m, near 0.5, far 20, bias -0.0005.
function stageSun() {
  const sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 30 }); sun.shadow.bias = -0.0005;
  return sun;
}
function reviewLamp() {
  const lamp = new T.PointLight(0xffb46a, 0, 0, 2); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024);
  return lamp;
}
function sheetSun() {
  const sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -1, near: 0.5, far: 20 }); sun.shadow.bias = -0.0005;
  return sun;
}
function skinShot(f, kind) {
  const h = f.head, b0 = 15 * Math.PI / 180;
  const cam = new T.Vector3(h.x + Math.sin(b0), h.y + 0.07, h.z + Math.cos(b0));
  const toCam = Math.atan2(cam.x - h.x, cam.z - h.z);
  const dir = (bearing, elev) => new T.Vector3(Math.sin(bearing) * Math.cos(elev), Math.sin(elev), Math.cos(bearing) * Math.cos(elev));
  if (kind === 'daylight') return { cam, light: stageSun(), L: dir(toCam - 0.7, 0.75) };
  if (kind === 'backlight') return { cam, light: stageSun(), L: dir(toCam + Math.PI + 0.35, 0.42) };
  const lamp = reviewLamp(), b = toCam - 0.8;
  lamp.position.set(h.x + Math.sin(b) * 0.85, h.y + 0.3, h.z + Math.cos(b) * 0.85);
  lamp.updateMatrixWorld(true);
  return { cam, light: lamp };
}
function sheetShot(f) {
  // human_fabric_sheet.html frame('coat', 35): aim 1.28 m (by the figure's top over 1.75), 1.25 m
  // away at 16 degrees off the front, 6% of that above the aim; the sun at (sin35*5, 5.2, cos35*5).
  let top = -Infinity; for (const t of f.tris) top = Math.max(top, t.c.y);
  const aimY = 1.28 * top / 1.75, a = 16 * Math.PI / 180;
  const cam = new T.Vector3(Math.sin(a) * 1.25, aimY + 0.075, Math.cos(a) * 1.25);
  const s = 35 * Math.PI / 180;
  return { cam, light: sheetSun(), L: new T.Vector3(Math.sin(s) * 5, 5.2 - 0.9, Math.cos(s) * 5).normalize() };
}

/** Share of camera-facing lit area that tests itself into its own shadow, for a light as set. */
function acne(f, shot, region, light) {
  const s = light.shadow, isPoint = !!light.isPointLight;
  const reach = isPoint ? 0.45 * s.radius + 1 : 0.9 * s.radius + 1;
  let lit = 0, bad = 0; const slopes = [];
  for (const t of f.tris) {
    if (!REGION[region](t, f)) continue;
    const V = new T.Vector3().subVectors(shot.cam, t.c).normalize();
    const n = t.n.clone().multiplyScalar(Math.sign(t.n.dot(V)) || 1);   // double-sided: the face the camera sees
    let L, texel, depthM;
    if (isPoint) {
      const d = new T.Vector3().subVectors(light.position, t.c);
      const zmaj = Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)), cam = s.camera;
      L = d.normalize(); texel = 2 * zmaj / s.mapSize.x;
      depthM = Math.abs(s.bias) * zmaj * zmaj * (cam.far - cam.near) / (cam.far * cam.near);
    } else {
      const c = s.camera; L = shot.L;
      texel = Math.max((c.right - c.left) / s.mapSize.x, (c.top - c.bottom) / s.mapSize.y);
      depthM = Math.abs(s.bias) * (c.far - c.near);
    }
    const cosA = n.dot(L);
    if (!(cosA > 0)) continue;
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    lit += t.area; slopes.push(Math.acos(cosA));
    if (depthM * cosA + s.normalBias < reach * texel * sinA) bad += t.area;
  }
  slopes.sort((a, b) => a - b);
  return { lit_cm2: +(lit * 1e4).toFixed(1), self_shadowed: lit > 0 ? +(bad / lit).toFixed(4) : 0,
    median_angle_deg: slopes.length ? +(slopes[slopes.length >> 1] * 180 / Math.PI).toFixed(1) : null };
}

// ---------------------------------------------------------------------------------------------
console.log('People H11/H24 round 9: the review close-ups\' stripes, measured (Node only, no GPU)\n');
const FIG = {
  john: await figure('glessner_john_j_1904'),
  isabella: await figure('child_girl_1812'),
  potawatomi_woman: await figure('potawatomi_woman_1812'),
  kimball_wool: await figure('glessner_john_j_1904'),
  armour_silk: await figure('glessner_frances_m_1904'),
};
// The cause: every material double-sided, so three draws both faces into the shadow map.
const single = Object.entries(FIG).flatMap(([, f]) => f.sided.filter(([, two]) => !two).map(([n]) => `${f.asset}:${n}`));
const maps = Object.values(FIG).flatMap((f) => f.materials.filter((m) => m.normalTexture).map((m) => `${f.asset}:${m.name}`));
out.cause = { double_sided_all: single.length === 0, single_sided: single, normal_maps: maps };
console.log(`1. Every material of the five figures double-sided: ${single.length === 0 ? 'yes' : `no (${single.join(', ')})`}; three r185 casts a DoubleSide material DoubleSide, so a lit face is in its own map.`);
console.log(`   Normal-map textures on them: ${maps.length ? maps.join(', ') : 'none'} (the weave is procedural, fabric.js).`);
assert.equal(single.length, 0, 'the review figures are double-sided (the premise of the acne measure)');

// Depth precision is not the cause: 24-bit depth (UnsignedIntType) at the lamp's face distance.
{
  const lamp = skinShot(FIG.john, 'lamplight').light, c = lamp.shadow.camera, z = lamp.position.distanceTo(FIG.john.head);
  const ddz = c.far * c.near / (z * z * (c.far - c.near));   // d(depth)/dz of three's point-shadow depth
  const sun = stageSun().shadow.camera;
  out.cause.depth_step_um = { lamp_at_face: +(1e6 / 2 ** 24 / ddz).toFixed(3), stage_sun: +(1e6 * (sun.far - sun.near) / 2 ** 24).toFixed(3) };
  console.log(`   Depth precision: one 24-bit step is ${out.cause.depth_step_um.lamp_at_face} um at the face under the lamp (${z.toFixed(2)} m), ${out.cause.depth_step_um.stage_sun} um under the stage sun: not the cause.\n`);
}

console.log('   Share of the camera-facing, lit area that falls into its own shadow (bind pose):');
console.log('   shot                        region   lit cm2   angle  texel mm  normalBias mm  before -> after');
const SHOTS = [
  ['skin/john-lamplight', 'john', () => skinShot(FIG.john, 'lamplight'), ['face', 'hat', 'coat']],
  ['skin/isabella-lamplight', 'isabella', () => skinShot(FIG.isabella, 'lamplight'), ['face', 'coat']],
  ['skin/john-daylight', 'john', () => skinShot(FIG.john, 'daylight'), ['face', 'hat', 'coat']],
  ['skin/potawatomi_woman-backlight', 'potawatomi_woman', () => skinShot(FIG.potawatomi_woman, 'backlight'), ['face', 'coat']],
  ['materials/wool (sheet coat)', 'kimball_wool', () => sheetShot(FIG.kimball_wool), ['coat', 'sleeve']],
  ['materials/silk (sheet coat)', 'armour_silk', () => sheetShot(FIG.armour_silk), ['coat', 'sleeve']],
];
for (const [name, who, make, regions] of SHOTS) {
  const f = FIG[who];
  for (const region of regions) {
    const before = make(), after = make();
    const at = after.light.isPointLight ? f.head : null;
    SHADE.calibrateFigureShadow(after.light, at);
    const a = acne(f, before, region, before.light), b = acne(f, after, region, after.light);
    if (!a.lit_cm2) continue;
    const texel = SHADE.figureShadowTexel(after.light, at);
    const row = { shot: name, region, ...a, texel_mm: +(texel * 1e3).toFixed(2), normal_bias_mm: +(after.light.shadow.normalBias * 1e3).toFixed(2), before: a.self_shadowed, after: b.self_shadowed };
    out.acne.push(row);
    console.log(`   ${name.padEnd(28)} ${region.padEnd(7)} ${String(a.lit_cm2).padStart(8)} ${String(a.median_angle_deg).padStart(6)}  ${row.texel_mm.toFixed(2).padStart(7)}  ${row.normal_bias_mm.toFixed(2).padStart(12)}   ${pct(a.self_shadowed).padStart(6)} -> ${pct(b.self_shadowed)}`);
  }
}
// Gates: the lamp's face and the sheet's bodice were striping before (the faults the reviewer saw)
// and nothing is after; the allowance stays under a centimetre (a brim's shadow moves < 1 cm).
const rowOf = (shot, region) => out.acne.find((r) => r.shot === shot && r.region === region);
assert(rowOf('skin/john-lamplight', 'face').before > 0.5, 'the lamp striped John\'s face before (the reviewer\'s fault)');
assert(rowOf('materials/silk (sheet coat)', 'coat').before > 0.05, 'the sheet sun striped the silk bodice before');
for (const r of out.acne) {
  assert.equal(r.after, 0, `${r.shot} ${r.region}: no lit area in its own shadow after`);
  assert(r.normal_bias_mm <= SHADE.FIGURE_SHADOW.max_m * 1e3 + 1e-9, `${r.shot}: normal bias under ${SHADE.FIGURE_SHADOW.max_m} m`);
}
// The stage and the sheet call the calibration (the fix is wired, not only computed here).
for (const page of ['tools/people_match_stage.html', 'tools/human_fabric_sheet.html']) {
  const src = await fs.readFile(new URL(page, here), 'utf8');
  assert(/calibrateFigureShadow\(sun\)/.test(src), `${page} calibrates its sun`);
  if (/people_match_stage/.test(page)) assert(/isPointLight && o\.castShadow\) calibrateFigureShadow\(o, lampAt\)/.test(src) && !/renderer\.render\(scene, camera\);\s*return kind/.test(src), `${page} calibrates a lamp put on it before each draw`);
}

// ---------------------------------------------------------------------------------------------
// 2. The weave at the closest review views: fabric.js fades it by max(fwidth(t.x), fwidth(t.y)),
// t = uv / pitch * 2pi (bind units), and tints the colour by weave x 0.07 x its strength. A twill's
// phase t.x + t.y runs up to sqrt(2) that rate and its second harmonic (0.35 of it) twice that. What
// still runs past Nyquist (pi a pixel) is measured as the brightness it can still swing.
console.log('\n2. The weave at the closest review views (fabric.js fade, bind units by each export):');
const VIEWS = [
  ['materials sheet "coat" (1.25 m, 22 deg)', 1.25 - 0.15, 22],
  ['stage skin close-up (1 m, 30 deg)', 1.0 - 0.12, 30],
];
for (const [view, dist, fov] of VIEWS) {
  const pxM = 2 * dist * Math.tan(fov * Math.PI / 360) / 600;
  for (const [cloth, c] of [['wool', F.CLOTHS.wool], ['cotton twill', F.CLOTHS.cotton_twill], ['linen', F.CLOTHS.linen], ['silk', F.SILK], ['neck silk', F.NECK_SILK]]) {
    const upm = FIG.armour_silk.unitsPerM;
    const rate = 2 * Math.PI * pxM * upm / c.pitch_m;   // radians a pixel, along one axis, front-on
    const fade = Math.min(1, Math.max(0, 1.6 - rate * 0.9));
    const mix = c.twill ? 0.75 : 1, tint = c.weave * 0.07 * mix * fade;
    // brightness each part can swing while above Nyquist: the wale (and a plain weave's diagonals) at
    // sqrt(2) the axis rate, the twill's harmonic at twice that
    const over = (Math.SQRT2 * rate >= Math.PI ? tint : 0) + (c.twill && 2 * Math.SQRT2 * rate >= Math.PI ? tint * 0.35 : 0);
    out.weave.push({ view, cloth, mm_per_px: +(pxM * 1e3).toFixed(3), period_px: +(2 * Math.PI / rate).toFixed(2), fade: +fade.toFixed(3), past_nyquist_swing: +over.toFixed(5) });
    console.log(`   ${view.padEnd(40)} ${cloth.padEnd(12)} ${(pxM * 1e3).toFixed(2)} mm/px, a repeat ${(2 * Math.PI / rate).toFixed(2)} px: fade ${fade.toFixed(2)}${fade > 0 ? `, past Nyquist it swings brightness ${(over * 100).toFixed(2)}%` : ' (off)'}`);
    assert(over < 0.005, `${view} ${cloth}: what is left of the weave past Nyquist swings under half a percent`);
  }
}
console.log('   The weave is off, or under half a percent past Nyquist, at both review distances: the bodice\'s and sleeves\' stripes are not the weave.');

// ---------------------------------------------------------------------------------------------
// 3. Jet beads on Mrs. Armour's recorded trims: before, a cell of (half-width / 2.4) by
// (half-width / 2); after, JET.pitch_m square. A bead is about 0.62 of its cell (smoothstep 0.38..0.24).
console.log('\n3. Jet beads (data/humans/variation/dress_1904_prairie.json, Mrs. Philip D. Armour):');
{
  const dress = JSON.parse(await fs.readFile(new URL('data/humans/variation/dress_1904_prairie.json', here), 'utf8'));
  const fin = dress.persons.pa1904_armour_mrs_philip_d.seasons.fall.finery;
  const BEAD = 0.62;
  for (const [garment, spec] of Object.entries(fin)) {
    for (const t of spec.trims.filter((x) => x.kind === 'jet')) {
      const half = t.width_m / 2, cuff = t.from === 'cuff';
      // a cuff's `across` already runs 2.4 to the half-width's unit (fabric.js): its cell along is half / (2.4 * 2.4)
      const beforeAlong = BEAD * half / (cuff ? 2.4 * 2.4 : 2.4), beforeAcross = BEAD * half / 2;
      const after = BEAD * F.JET.pitch_m;
      out.jet.push({ garment, from: t.from, width_m: t.width_m, before_mm: [+(beforeAlong * 1e3).toFixed(1), +(beforeAcross * 1e3).toFixed(1)], after_mm: +(after * 1e3).toFixed(1) });
      console.log(`   ${garment} ${t.from.padEnd(4)} ${(t.width_m * 100).toFixed(0).padStart(2)} cm band: a bead ${(beforeAlong * 1e3).toFixed(1)} x ${(beforeAcross * 1e3).toFixed(1)} mm -> ${(after * 1e3).toFixed(1)} mm`);
      assert(after <= 0.005, 'a jet bead is a few millimetres');
    }
  }
  assert(out.jet.some((j) => Math.max(...j.before_mm) > 15), 'the yoke\'s beads were over 1.5 cm before (the reviewer\'s holes)');
  // Its fade: full while a cell is 6 px or more, the mean (JET.cover) from 2 px; at the sheet's coat view a cell is:
  const pxM = 2 * 1.1 * Math.tan(11 * Math.PI / 180) / 600, cellPx = F.JET.pitch_m / pxM;
  const street = 2 * 10 * Math.tan(36 * Math.PI / 180) / 600;
  const fade = (px) => Math.min(1, Math.max(0, 1.5 - 3 / px));
  out.jet_fade = { sheet_cell_px: +cellPx.toFixed(1), sheet_fade: +fade(cellPx).toFixed(2), street_10m_cell_px: +(F.JET.pitch_m / street).toFixed(2), street_fade: +fade(F.JET.pitch_m / street).toFixed(2) };
  console.log(`   A cell is ${cellPx.toFixed(1)} px at the sheet's coat view (beads drawn, fade ${fade(cellPx).toFixed(2)}); ${(F.JET.pitch_m / street).toFixed(2)} px at 10 m in town (72 deg): fade ${fade(F.JET.pitch_m / street).toFixed(2)}, the band's mean.`);
  assert.equal(fade(F.JET.pitch_m / street), 0, 'jet fades to its mean at street range');
  // The GLSL: the bead's footprint is taken before the trims' non-uniform `continue`.
  const shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader };
  const m = new T.MeshStandardMaterial(); m.name = 'garment_outer__lady_jacket_black';
  F.patchFabric(m); m.onBeforeCompile(shader, null);
  const fs_ = shader.fragmentShader, i = fs_.indexOf('float chiJetFw'), j = fs_.indexOf('if ( inside <= 0.0 ) continue;');
  assert(i > 0 && j > i, 'the jet footprint is computed before the band loop\'s non-uniform continue');
  assert(fs_.includes(`b.y / ( upm * ${F.JET.pitch_m.toFixed(4)} )`), 'the bead cell is JET.pitch_m in metres');
}

// ---------------------------------------------------------------------------------------------
// 4. The backlight shot: which ear the sun is behind, and how much of its sun-facing-away skin (where
// light through it would show, skin-light.js TRANSMISSION) the camera sees past the head and hair
// (ray cast on the export's own triangles); and the lit skin seen at the silhouette (a rim's room).
console.log('\n4. The review\'s backlight (potawatomi_woman, sun 3.0 behind at 24 degrees, 20 degrees round):');
{
  const f = FIG.potawatomi_woman, shot = skinShot(f, 'backlight'), h = f.head;
  const occluders = f.tris.filter((t) => (t.mat === 'skin' || /^hair__/.test(t.mat)) && t.c.y > f.neck.y - 0.05);
  // Moller-Trumbore against every occluder; triangles rebuilt from centre and normal are not kept, so
  // keep each occluder's corners.
  const seen = (from, to) => {
    const dir = new T.Vector3().subVectors(to, from), len = dir.length(); dir.normalize();
    for (const o of occluders) {
      const [a, b, c] = o.v, e1 = new T.Vector3().subVectors(b, a), e2 = new T.Vector3().subVectors(c, a);
      const pv = new T.Vector3().crossVectors(dir, e2), det = e1.dot(pv);
      if (Math.abs(det) < 1e-12) continue;
      const tv = new T.Vector3().subVectors(from, a), u = tv.dot(pv) / det; if (u < 0 || u > 1) continue;
      const qv = new T.Vector3().crossVectors(tv, e1), w = dir.dot(qv) / det; if (w < 0 || u + w > 1) continue;
      const d = e2.dot(qv) / det; if (d > 1e-4 && d < len - 1e-3) return false;
    }
    return true;
  };
  const sunSide = Math.sign(shot.L.x);
  const ear = { sun: { glow: 0, seen: 0 }, other: { glow: 0, seen: 0 } };
  let faceSeen = 0, faceLitSeen = 0, rim = 0;
  for (const t of f.tris) {
    if (!REGION.face(t, f)) continue;
    const V = new T.Vector3().subVectors(shot.cam, t.c).normalize(), nv = t.n.dot(V), nl = t.n.dot(shot.L);
    const isEar = Math.abs(t.c.x - h.x) > 0.07 && t.c.y > h.y - 0.03 && t.c.y < h.y + 0.055 && Math.abs(t.c.z - h.z + 0.0025) < 0.0275;
    if (isEar && nl < TRANSMIT_WRAP) {
      const e = Math.sign(t.c.x - h.x) === sunSide ? ear.sun : ear.other;
      e.glow += t.area;
      if (nv > 0 && seen(shot.cam, t.c.clone().addScaledVector(t.n, 1e-4))) e.seen += t.area;
    }
    if (nv > 0) { faceSeen += t.area; if (nl > 0) { faceLitSeen += t.area; if (nv < 0.4) rim += t.area; } }
  }
  const face = rowOf('skin/potawatomi_woman-backlight', 'face');
  out.backlight = { sun_side: sunSide > 0 ? '+x (the figure\'s left)' : '-x (the figure\'s right)',
    sun_side_ear_through_cm2: +(ear.sun.glow * 1e4).toFixed(1), sun_side_ear_through_seen_cm2: +(ear.sun.seen * 1e4).toFixed(1),
    other_ear_through_seen_cm2: +(ear.other.seen * 1e4).toFixed(1),
    head_skin_seen_cm2: +(faceSeen * 1e4).toFixed(1), seen_and_sunlit_cm2: +(faceLitSeen * 1e4).toFixed(1), rim_cm2: +(rim * 1e4).toFixed(1),
    sunlit_seen_self_shadowed_before: face.before, sunlit_seen_self_shadowed_after: face.after };
  const B = out.backlight;
  console.log(`   The sun is on the figure's ${B.sun_side}, the camera 15 degrees to its other side.`);
  console.log(`   The sun-side ear's skin facing away from the sun (where light through it shows): ${B.sun_side_ear_through_cm2} cm2, of it ${B.sun_side_ear_through_seen_cm2} cm2 in the camera's view past head and hair.`);
  console.log(`   So the ear the sun is behind is out of this shot's view: an ear glow cannot show in it whatever the skin does (the shot's setup).`);
  console.log(`   Head skin seen: ${B.head_skin_seen_cm2} cm2, of it sunlit ${B.seen_and_sunlit_cm2} cm2, nearly all at the silhouette (N.V < 0.4: ${B.rim_cm2} cm2), the rim's whole room.`);
  console.log(`   Of that sunlit skin, ${pct(B.sunlit_seen_self_shadowed_before)} drew its own shadow on dev's stage (a grazing sun, no normal bias): the rim was put out. After: ${pct(B.sunlit_seen_self_shadowed_after)}.`);
  assert(ear.sun.seen < 0.25 * ear.sun.glow, 'the backlight shot shows little of the ear the sun is behind');
  assert(face.before > 0.5 && face.after === 0, 'the backlit rim drew its own shadow before, not after');
}

console.log('\nNode evidence only; no device, GPU or picture. The town\'s sun (world.js T-3054) already carries 0.045 m of normal bias and no town lamp shadows a person.');
if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify(out, null, 2));
console.log('PASS test_figure_shadow_acne');
