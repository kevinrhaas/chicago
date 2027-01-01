#!/usr/bin/env node
/**
 * T-4072: interior light from a probe grid, lamps and reflection probes (interiors/lib/light.mjs,
 * interiors/lib/lit.mjs, interiors/light/lamps.json; renderers/web/js/interior-entry.js and
 * world.js, their T-4072 blocks).
 *
 * The ticket: "A LightProbeGrid baked over a few frames at load; gas jets or oil lamps by room
 * kind; one box-projected reflection probe per room; one tone mapper and LUT shared with the
 * street." Acceptance: "No clipped blacks or blown windows at the critic anchors" and "Bake time
 * measured on the phone profile." Kevin let the windows go white on Dec 11 2026 (T-4075): the
 * windows may now blow, up to light.mjs WINDOW_OVER_STOPS past the old line, so the rooms read.
 *
 *   1. The lamps: every lamp kind a room library hangs is in the lamp kit; every basis's records
 *      resolve in data/sources and are cited only inside the years the basis speaks for; every
 *      1871 lamp burns gas or oil (an open gas flame: the mantle is the 1890s'); a 1904 gas lamp
 *      burns a mantle; nothing the year's anachronism list bars.
 *   2. The street's numbers light.mjs mirrors (world.js, time-of-day.js, interior-entry.js's
 *      finishes) are the page's own.
 *   3. The maths: the spherical harmonics give a point light's irradiance; the half floats are
 *      three's; the texture packed for the GPU, read as lit.mjs's shader reads it (three's own
 *      LightProbeGrid formula, its padded atlas), gives back the grid's light; the shader patch
 *      takes the street's direct lights and sky fill off the rooms and nothing else.
 *   4. The bake is the same every run, lights every room that has a lamp or a window, and is
 *      spread over frames: a frame's share (SLICE_MS and one more unit of work at the phone
 *      stand-in's 4x CPU throttle) under a sixth of the frame governor's budget, for every
 *      building of a sample of every 1871 kit.
 *   5. THE CRITIC ANCHORS: a frame from each (the anchors file, 62 degree field, the slice
 *      building), at five hours of the scene's day (the scene's own 16:00 among them), shaded as
 *      lit.mjs shades (the grid's diffuse light, the sun's patches), its windows showing the
 *      street at its brightest, tone-mapped by the street's ACES Filmic at the metered exposure:
 *      no pixel clipped to black, and the eye opened no further than the windows' allowance.
 *   6. What it costs: the grid and the reflection probes, CPU and GPU, of the two buildings held at
 *      once, and the bake's time on the phone profile, printed and held under stated limits.
 *   7. The page: a building installed with the light libraries bakes, relights and puts the
 *      patched materials on its rooms within a few seconds of frames, a frame's light work at 4x
 *      under a sixth of the budget, and the eye's room metered into world.js.
 *   8. One daylight path (T-4071's daylight.mjs): the grid's sun is the flux of daylight.mjs's
 *      patches over the same panes the grid's window light is baked from, no room's patches carry
 *      much more than its panes pass, and the page draws the same patches the grid counts.
 */
import test from 'node:test';
import { Worker } from 'node:worker_threads';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';
import { PerformanceObserver } from 'node:perf_hooks';
import { asPlaced } from '../interiors/lib/critic.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);

const THREE = await import('three');
const L = await import('../interiors/lib/light.mjs');
const LT = await import('../interiors/lib/lit.mjs');
const DL = await import('../interiors/lib/daylight.mjs');
const D = await import('../interiors/lib/door.mjs');
const { assembleInterior, finishesOf } = await import('../interiors/lib/assemble.mjs');
const { formOf, idShare } = await import('../interiors/lib/exterior.mjs');
const { yawDirection } = await import('../interiors/lib/critic.mjs');
const C = await import('../interiors/lib/cells.mjs');
const { gradeAt, moonlitGrade } = await import('../renderers/web/js/time-of-day.js');
const { solarPosition } = await import('../renderers/web/js/world.js');
const { GOVERNOR } = await import('../renderers/web/js/frame-governor.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
// T-4115: the rooms drawn from the materials library, and its glass
const S = await import('../interiors/lib/surfaces.mjs');
const surfaceManifest = read('assets/textures/interiors_cc0/manifest.json');
const text = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const lamps = read('interiors/light/lamps.json');
const kit = read('data/context/1871/kit.json');
const library = read('interiors/library/rooms-1871.json');
const context = read('data/context/1871.json');
// T-4075: the slice as the town places it (its street restyles it to a five-storey commercial_5:
// critic.mjs asPlaced), as the page and the critic plan it.
const buildings = (context.buildings ?? context).map((b) => (b.id === 'context1871_core_0108_006_n_r03'
  ? asPlaced(b, read('data/context/1871/street_walls.json')) : b));
const finishes = finishesOf(library);
const sceneJson = read('data/scenes/1871.json');
const datum = read('data/datum.json');
const anchorsDoc = read('interiors/critic/anchors-1871.json');
const sourceIds = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const YEARS = [1812, 1835, 1871, 1904];
const THROTTLE = 4;           // tools/measure_walk_frames.mjs: the phone stand-in's CPU throttle
const now = () => performance.now();
const pct = (xs, q) => { const v = [...xs].sort((x, y) => x - y); return v[Math.min(v.length - 1, Math.floor(q * v.length))]; };

/** A building's plan, form, mesh and bake, as the page's job prepares them. */
const cache = new Map();
function prepared(b) {
  if (cache.has(b.id)) return cache.get(b.id);
  const t = kit.templates.find((x) => x.id === b.kit), g = D.planFor(b, t, library);
  let out = null;
  if (g?.ok) {
    const form = formOf(t, b);
    const mesh = assembleInterior({ plan: g.plan, template: form, finishes, cells: true });
    out = { b, plan: g.plan, form, mesh, frame: D.contextFrame(b) };
  }
  cache.set(b.id, out);
  return out;
}
const slice = prepared(buildings.find((b) => b.id === anchorsDoc.building));

/** The street's light at a local mean time of the scene's day, as world.js lights it. */
function streetAt(hhmm) {
  const sun = solarPosition({ lat: datum.origin_lat, lon: datum.origin_lon, date: sceneJson.target_date, localMeanTime: hhmm });
  const grade = moonlitGrade(gradeAt(sun.elevationDeg), 0);
  return { sun, grade, day: L.daylightOf({ grade, elevationDeg: sun.elevationDeg, azimuthDeg: sun.azimuthDeg }) };
}
const HOURS = ['10:00', '13:00', sceneJson.lighting.local_time, '17:20', '21:00'];

// --- 1. the lamps --------------------------------------------------------------------------------

test('every lamp a library hangs is in the kit, graded and cited as the furniture is', () => {
  assert.equal(lamps.schema, 'interior-lamp-kit/1');
  assert.equal(lamps.grade, 'reconstructed');
  for (const [id, b] of Object.entries(lamps.bases)) {
    for (const s of b.sources) assert.ok(sourceIds.has(s), `basis ${id}: ${s} does not resolve in data/sources`);
    assert.ok(id === 'reconstructed' ? !b.sources.length : b.sources.length, `basis ${id}: a basis cites a record, or is reconstructed`);
    assert.ok(b.text.length > 40, `basis ${id}: say what it rests on`);
    assert.ok(b.years[0] <= b.years[1], `basis ${id}: years`);
  }
  for (const [kind, k] of Object.entries(lamps.lamps)) {
    assert.ok(k.basis === 'gas' ? lamps.by_fuel.gas : lamps.bases[k.basis], `${kind}: basis ${k.basis}`);
    assert.ok(k.candela > 0 && k.candela < 200 && k.kelvin >= 1700 && k.kelvin <= 3000, `${kind}: a flame's or a filament's light`);
    assert.ok(['stand', 'wall', 'hung', 'hearth'].includes(k.mount), `${kind}: mount`);
  }
  for (const y of YEARS) {
    const lib = read(`interiors/library/rooms-${y}.json`);
    const banned = read(`interiors/anachronisms/${y}.json`);
    const barred = new Set(banned.items.flatMap((it) => it.tags));
    for (const [kind, k] of Object.entries(lib.kinds)) {
      for (const recipe of k.lamps ?? []) {
        const lk = lamps.lamps[recipe.kind];
        assert.ok(lk, `${y} ${kind}: lamp ${recipe.kind} is not in the lamp kit`);
        for (const t of recipe.tags ?? []) assert.ok(!barred.has(t), `${y} ${kind}: ${recipe.kind} is tagged ${t}, on the year's list`);
        if (y === 1871) assert.ok(['gas', 'kerosene'].includes(lk.fuel), `1871 ${kind}: ${recipe.kind} burns ${lk.fuel}, not gas or oil`);
        if (y < 1880) assert.ok(!/electric/.test(lk.fuel), `${y} ${kind}: ${recipe.kind} is electric`);
      }
    }
  }
  // the slice building's lamps, graded: gas is an open flame in 1871, and every source inside its basis's years
  const ls = L.lampsOf(slice.plan, lamps);
  assert.ok(ls.length >= slice.plan.rooms.length / 2, 'the slice building has its lamps');
  for (const l of ls) {
    assert.ok(['gas', 'kerosene'].includes(l.fuel), `${l.id}: ${l.fuel}`);
    if (l.fuel === 'gas') assert.equal(l.basis, 'gas_open_flame', `${l.id}: an 1871 gas lamp is an open flame`);
    const b = lamps.bases[l.basis];
    assert.ok(1871 >= b.years[0] && 1871 <= b.years[1], `${l.id}: ${l.basis} cited outside its years`);
    assert.deepEqual(l.sources, b.sources);
    assert.ok(l.rgb[0] > l.rgb[1] && l.rgb[1] > l.rgb[2], `${l.id}: a flame is warm`);
  }
  // 1904: a gas lamp burns a mantle, brighter and whiter
  const g04 = L.lampsOf({ ...slice.plan, year: 1904, lamps: slice.plan.lamps.map((l) => ({ ...l, kind: 'gas_pendant' })) }, lamps);
  assert.ok(g04.every((l) => l.basis === 'gas_mantle' && l.candela === lamps.lamps.gas_pendant.mantle.candela));
});

// --- 2. the street's numbers --------------------------------------------------------------------

test("light.mjs's street and finishes are the page's own", () => {
  const w = text('renderers/web/js/world.js'), tod = text('renderers/web/js/time-of-day.js'), ie = text('renderers/web/js/interior-entry.js');
  const num = (src, re) => { const m = src.match(re); assert.ok(m, `${re} not found`); return Number(m[1]); };
  assert.equal(num(w, /const SUN_INTENSITY = ([\d.]+);/), L.WORLD.SUN_INTENSITY);
  assert.equal(num(w, /const BASE_EXPOSURE = ([\d.]+);/), L.WORLD.BASE_EXPOSURE);
  assert.deepEqual(w.match(/const SKY_FILL_UP = \[([^\]]+)\]/)[1].split(',').map(Number), L.WORLD.SKY_FILL_UP);
  assert.equal(num(w, /const GROUND_REFLECTANCE = (0x[0-9a-f]+);/), L.WORLD.GROUND_SRGB);
  assert.equal(num(w, /new THREE\.DirectionalLight\((0x[0-9a-f]+), /), L.WORLD.SUN_SRGB);
  assert.equal(num(tod, /export const LOW_SUN_COLOR = (0x[0-9a-f]+);/), L.WORLD.LOW_SUN_SRGB);
  assert.equal(num(tod, /export const NIGHT_KEY = ([\d.]+);/), L.WORLD.NIGHT_KEY);
  assert.equal(num(tod, /export const NIGHT_KEY_COLOR = (0x[0-9a-f]+);/), L.WORLD.NIGHT_KEY_SRGB);
  assert.equal(num(tod, /export const NIGHT_KEY_AZIMUTH = ([\d.]+);/), L.WORLD.NIGHT_KEY_AZIMUTH);
  assert.equal(num(tod, /export const NIGHT_KEY_ELEVATION = ([\d.]+);/), L.WORLD.NIGHT_KEY_ELEVATION);
  assert.equal(num(tod, /export const NIGHT_KEY_FULL = ([\d.]+);/), L.WORLD.NIGHT_KEY_FULL);
  assert.match(w, /renderer\.toneMapping = THREE\.ACESFilmicToneMapping;/, 'the street tone-maps with ACES Filmic, which light.mjs ports');
  const finish = ie.match(/const FINISH = \{([\s\S]*?)\};/)[1];
  for (const [, k, v] of finish.matchAll(/(\w+): (0x[0-9a-f]+)/g)) assert.equal(L.FINISH_SRGB[k], Number(v), `finish ${k}`);
  // T-4115: the flat finishes are the library's measured means (the bake's bounce is the page's surfaces)
  for (const [k, h] of Object.entries(L.FINISH_SRGB)) {
    const rgb = surfaceManifest.materials[S.materialOf(surfaceManifest, k)].measured.mean_linear_rgb;
    assert.deepEqual(rgb.map((c) => Math.round(255 * L.linearToSrgb(c))), [(h >> 16) & 255, (h >> 8) & 255, h & 255], `finish ${k} is its layer's mean`);
  }
  assert.equal(Number(ie.match(/opacity: ([\d.]+)/)[1]), L.GLASS_OPACITY);
  // light.mjs's tone mapper is three's: the same answer as the vendored chunk's maths, read off its text
  const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
  assert.match(chunk, /color \*= toneMappingExposure \/ 0\.6;/);
  assert.match(chunk, /a = v \* \( v \+ 0\.0245786 \) - 0\.000090537/);
  assert.ok(Math.abs(L.acesFilmic([0.18, 0.18, 0.18], 1)[1] - 0.2) < 0.06, 'mid grey reads near 0.2');
});

// --- 3. the maths ----------------------------------------------------------------------------------

test('the harmonics, the half floats and the packed grid give back the light', () => {
  // a point light seen from a probe: irradiance on a surface square to it is E, behind it nothing
  const c = new Float32Array(27), Y = L.shBasis(0, 1, 0);
  for (let i = 0; i < 9; i++) for (let ch = 0; ch < 3; ch++) c[i * 3 + ch] = Y[i];
  const toward = L.shIrradiance(c, 0, [0, 1, 0])[0], away = L.shIrradiance(c, 0, [0, -1, 0])[0], side = L.shIrradiance(c, 0, [1, 0, 0])[0];
  assert.ok(Math.abs(toward - 1) < 0.15, `square to the lamp: ${toward}`);
  // a second-order expansion rings a little: behind the lamp and edge-on it reads a little light
  assert.ok(away < 0.1 && side < 0.15, `behind ${away}, side ${side}`);
  // three's half floats
  for (const v of [0, 1, -2, 0.5, 3.14159, 1e-5, 6e-8, 65504, 1e6, 2.5e-3, 1234.5]) {
    assert.equal(L.toHalf(v), THREE.DataUtils.toHalfFloat(Math.min(65504, v)), `half of ${v}`);
  }
  // the packed grid, read as the shader reads it, against the grid itself
  const bake = L.createLightBake({ plan: slice.plan, panes: slice.mesh.daylight?.panes, kit: lamps, finishes });
  while (!bake.step());
  const { day } = streetAt(sceneJson.lighting.local_time);
  const v = bake.compose(day);
  const g = L.packGrid(bake.layout, v.sh);
  assert.deepEqual([g.width, g.height, g.depth], [bake.layout.res[0], bake.layout.res[1], 7 * (bake.layout.res[2] + 2)]);
  const half = (h) => THREE.DataUtils.fromHalfFloat(h);
  const tex = (ix, iy, z) => [0, 1, 2, 3].map((c4) => half(g.data[((z * g.height + iy) * g.width + ix) * 4 + c4]));
  const [nx, ny, nz] = bake.layout.res, pz = nz + 2;
  let worst = 0, n = 0;
  for (let k = 0; k < bake.layout.count; k += 7) {
    const ix = k % nx, iy = Math.floor(k / nx) % ny, iz = Math.floor(k / (nx * ny));
    const s = Array.from({ length: 7 }, (_, j) => tex(ix, iy, j * pz + iz + 1)).flat();
    const nrm = [0, 1, 0];
    const a = L.shIrradiance(Float32Array.from(s.slice(0, 27)), 0, nrm), b = L.shIrradiance(v.sh, k * 27, nrm);
    worst = Math.max(worst, Math.abs(a[1] - b[1]) / Math.max(1e-4, b[1]));
    // the room slot: the probe's room, or its nearest neighbour's
    assert.ok(s[27] >= 1 || bake.layout.room[k] < 0, `probe ${k}: room slot`);
    n++;
  }
  assert.ok(worst < 0.01, `the packed grid reads back within half precision (${worst})`);
  assert.ok(n > 100);
});

test('A4: a face with a finish answers the eye by it, and a face without one is shaded as before', () => {
  const sh = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: THREE.ShaderLib.standard.vertexShader };
  LT.patchShader(sh, {});
  const f = sh.fragmentShader;
  assert.match(sh.vertexShader, /^attribute float ipFinish; flat varying float vIPFinish;\n/, 'the finish is a byte a vertex, flat across its face');
  assert.match(sh.vertexShader, /#include <begin_vertex>\n vIPFinish = ipFinish;/);
  assert.match(f, /^#define IP_FINISH\n/);
  // a face without the byte: the cap T-4075 set, no highlight, nothing seen through it
  assert.match(f, /float ipReflects = IP_REFL_MAX, ipGlint = 0\.0, ipThrough = 0\.0;\nbool ipFlat = false;/);
  assert.match(f, /#define IP_REFL_MAX 1\.5\n/);
  assert.match(f, /min\( ipReflect\( ipP, ipR, ipRoom, ipDiffuse \), ipDiffuse \* ipCap \)/);
  // every finish has its case, with its own numbers, and they differ where the brief says they must
  const R = LT.RESPONSE, F = LT.FINISH;
  assert.deepEqual(Object.keys(R).sort(), Object.keys(F).filter((k) => k !== 'plain').sort());
  for (const [name, r] of Object.entries(R)) {
    assert.ok(f.includes(`if ( ipFin == ${F[name]} ) { roughnessFactor = ${r.flat ? r.roughness.toFixed(3) : `min( roughnessFactor, ${r.roughness.toFixed(3)} )`}; metalnessFactor = ${r.metalness.toFixed(3)};`), `${name}: its case`);
    assert.ok(r.reflects > 1.5 && r.reflects <= 12 && r.roughness >= 0.03 && r.roughness <= 0.5, `${name}: within the ordinary range`);
    assert.ok(f.includes(`ipReflects = ${r.reflects.toFixed(3)}; ipGlint = ${r.glint.toFixed(3)}; ipThrough = ${r.through.toFixed(3)};`), `${name}: its numbers`);
  }
  assert.ok(R.glass.through > 0.5 && Object.entries(R).every(([k, r]) => k === 'glass' || r.through === 0), 'only glass is seen through');
  assert.ok(R.metal.metalness === 1 && R.mirror.metalness === 1 && R.painted_iron.metalness === 0 && R.glazed.metalness === 0 && R.pane.metalness === 0, 'brass and a silvered plate are metal; paint and glaze are not');
  assert.ok(R.mirror.roughness < R.glass.roughness && R.glass.roughness < R.metal.roughness && R.metal.roughness < R.painted_iron.roughness, 'highlight size: plate, glass, polished brass, painted iron');
  assert.equal(R.mirror.glint, 0, 'a mirror shows the room, never a light that is not there');
  assert.ok(R.mirror.reflects <= 3 && f.includes(`if ( ipFin == ${F.mirror} ) radiance = mix( radiance, ipDiffuse * 0.500, 0.300 );`), 'and never a rectangle of sky: a window in it is held near the room\'s own light');
  // what it costs a frame: no uniform, no sampler and no pass of its own; the grid is read once as
  // before (seven taps) and the probe once more only behind glass
  assert.deepEqual(Object.keys(sh.uniforms), []);
  const plain = { uniforms: {}, fragmentShader: '#include <lights_physical_pars_fragment>\n#include <lights_fragment_maps>' };
  LT.patchShader(plain, {});
  const count = (src, re) => (src.match(re) ?? []).length;
  assert.equal(count(f, /texture\( uIPGrid/g), count(plain.fragmentShader, /texture\( uIPGrid/g), 'the grid is read as often as before');
  assert.equal(count(f, /ipReflect\( ipP/g), 2, 'the probe: the reflection, and what stands behind glass');
  assert.equal(count(f, /uniform /g) - count(THREE.ShaderLib.standard.fragmentShader, /uniform /g), count(plain.fragmentShader, /uniform /g), 'no uniform of its own');
  assert.doesNotMatch(plain.fragmentShader, /#define IP_FINISH/, 'a shader without the chunks is left plain');
  // the highlight comes from the grid's first-order terms, which the irradiance lookup already holds
  assert.match(f, /ipLight = vec3\( dot\( c3, /);
  assert.match(f, /\( ipLm \/ 0\.4886 \) \* ipLobe \* ipGlint/);
  // a finished face in a stand-in class loses the stand-in's weave only where the library's patch is there
  assert.doesNotMatch(f, /#define IP_FINISH_SCAN/);
  // a class that is one metal throughout says so on the material: three's clone() keeps userData
  const brass = new THREE.MeshStandardMaterial({ color: 0xdec68f });
  brass.userData.ipFinish = F.metal;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), brass), group = new THREE.Group();
  const draw = LT.createEntryLight({ THREE, group, batches: [mesh] });
  const grid = { data: new Uint16Array(2 * 2 * 28 * 4), width: 2, height: 2, depth: 28 };
  const refl = { data: new Uint16Array(26 * 4 * 4), width: 26, height: 4, faceTexels: 4 };
  draw.apply({ grid, refl }, { min: [0, 0, 0], max: [1, 1, 1], res: [2, 2, 2] });
  assert.equal(mesh.material.defines.IP_FINISH_ALL, F.metal);
  assert.equal(brass.defines.IP_FINISH_ALL, undefined, 'the shared material is left as it was');
  draw.dispose();
});

test("lit.mjs's patch takes the street's light off the rooms, and only theirs", () => {
  const sh = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: THREE.ShaderLib.standard.vertexShader };
  const u = { uIPGrid: { value: null } };
  LT.patchShader(sh, u);
  assert.doesNotMatch(sh.fragmentShader, /#define IP_CELL/);
  assert.doesNotMatch(sh.vertexShader, /ipCell/);
  assert.equal(sh.uniforms.uIPGrid, u.uIPGrid, 'the building\'s uniforms, shared by reference');
  assert.match(sh.fragmentShader, /#include <lights_physical_pars_fragment>\n\n#undef RE_Direct/, 'direct lights (the sun, the night key) are off');
  assert.ok(!sh.fragmentShader.includes('#include <lights_fragment_maps>'), 'the environment map (the sky fill) is off');
  assert.match(sh.fragmentShader, /irradiance = ipIrradiance\( ipP, ipN, ipNg, ipRoom \) \+ uIPFire;/, 'the probes\' light, and the fire\'s (T-4097)');
  assert.match(sh.fragmentShader, /material\.diffuseColor \*= 1\.0 - 0\.88 \* uIPChar;/, 'charred as the fire passes');
  assert.match(sh.fragmentShader, /uniform vec3 uIPFire;[^\n]*\nuniform float uIPChar;/);
  assert.match(sh.fragmentShader, /vec3 ipSeen = min\( ipReflect\(.*\n.*radiance = mix\( ipSeen,/);
  assert.ok(!/IP_SUN/.test(sh.fragmentShader.split('\n')[0]), 'a room surface has no sun of its own');
  const sun = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  LT.patchShader(sun, u, { sun: true });
  assert.match(sun.fragmentShader, /^#define IP_SUN/);
  // T-4632: the sun's patch is held to SUN_PATCH.over times the room's light on its face, in the sun's own colour
  assert.ok(LT.SUN_PATCH.over >= 2 && LT.SUN_PATCH.over <= 6, `a sun patch reads ${LT.SUN_PATCH.over + 1} times its surroundings`);
  assert.match(sun.fragmentShader, new RegExp(`#define IP_SUN_OVER ${LT.SUN_PATCH.over.toFixed(3)}`));
  assert.match(sun.fragmentShader, /irradiance \+= ipSunIn \* min\( 1\.0, IP_SUN_OVER \* dot\( irradiance, ipLuma \) \/ max\( dot\( ipSunIn, ipLuma \), 1e-6 \) \);/);
  assert.doesNotMatch(sun.fragmentShader, /irradiance \+= uIPSunE \*/, 'never the sun\'s whole light on a face');
  // the grid formula is three's: the same constants as its LightProbeGrid chunk
  const three = THREE.ShaderChunk.lightprobes_pars_fragment;
  for (const k of ['0.886227', '0.511664', '0.429043', '0.743125', '0.247708']) assert.ok(three.includes(k), `three's chunk has ${k}`);
  assert.match(three, /float paddedSlices = nz \+ 2\.0;/, 'three pads each z run by a slice either side, as light.mjs packs');
  assert.match(three, /float atlasDepth {2}= 7\.0 \* paddedSlices;/);
});

test('room occupants share the building light without changing an outdoor dress', () => {
  const light = LT.createEntryLight({ THREE, group: new THREE.Group(), batches: [] });
  const base = new THREE.MeshStandardMaterial(), street = { value: 1 };
  base.customProgramCacheKey = () => 'cloth';
  base.onBeforeCompile = (s) => {
    s.uniforms.uFigK = street;
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '$&\n#define RE_Direct chiSkinDirect');
  };
  const mesh = new THREE.Mesh(undefined, [base, base]), owned = [];
  light.lightFigure(mesh, owned);
  const m = mesh.material[0], sh = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(sh);
  assert.notEqual(m, base);
  assert.deepEqual(owned, [m]);
  assert.equal(mesh.material[1], m);
  assert.match(m.customProgramCacheKey(), /^cloth\|.*figure$/);
  assert.equal(sh.uniforms.uIPGrid, light.uniforms.uIPGrid);
  assert.equal(sh.uniforms.uFigK.value, 0);
  assert.equal(street.value, 1);
  assert.match(sh.fragmentShader, /#define RE_Direct chiSkinDirect[\s\S]*#undef RE_Direct\n#include <lights_fragment_begin>/);
  m.dispose(); base.dispose(); mesh.geometry.dispose(); light.dispose();
});

// --- 4. the bake ----------------------------------------------------------------------------------

/** Up to n buildings of a kit that plan, spread across the town. */
function sampleKit(id, n) {
  // T-4113: taken in the order of the buildings' ids' hashes (exterior.mjs idShare), so a
  // change to other buildings of the kit (a sheet redrawing some) does not move the sample
  const all = buildings.filter((b) => b.kit === id).sort((a, b) => idShare(a.id) - idShare(b.id));
  const step = 1;
  const out = [];
  for (let i = 0; i < all.length && out.length < n; i += step) { const p = prepared(all[i]); if (p) out.push(p); }
  return out;
}
const SAMPLE = kit.templates.filter((t) => D.enterable(t)).flatMap((t) => sampleKit(t.id, 2));
const costs = [];

test('the bake is the same every run, lights every room, and is spread over frames', () => {
  // The page cuts the work at SLICE_MS of the device's own clock, so a phone's frame holds
  // SLICE_MS and at most one more unit of work (a probe, or a stretch between two yields), four
  // times slower there. The units are timed here one by one, three runs over: their 95th
  // percentile at 4x plus SLICE_MS is held under a sixth of the governor's budget (a slower unit
  // is a collector's pause or the machine's, which the worst still reports), and the phone's
  // frames are the work at 4x over SLICE_MS.
  const budget = GOVERNOR.budget60 / 6;
  for (const p of [slice, ...SAMPLE]) {
    const make = () => L.createLightBake({ plan: p.plan, panes: p.mesh.daylight?.panes, kit: lamps, finishes });
    const runs = [0, 1, 2].map(() => {
      const r = make(), ts = [];
      while (!r.done) { const t0 = now(); r.step(0); ts.push(now() - t0); }
      return { r, ts, ms: ts.reduce((x, y) => x + y, 0) };
    });
    const a = runs[0].r, b = runs[1].r;
    const bakeMs = Math.min(...runs.map((x) => x.ms));
    const { day } = streetAt('21:00');
    const va = a.compose(day), vb = b.compose(day);
    assert.deepEqual(Array.from(va.sh), Array.from(vb.sh), `${p.b.id}: the same every run`);
    // every room with a lamp is lit at night
    p.plan.rooms.forEach((r, i) => {
      const hasLamp = a.lamps.some((l) => l.room === r.id);
      if (hasLamp) assert.ok(va.meter[i].key > 0, `${p.b.id} ${r.id}: dark with its lamps burning`);
    });
    // the relight for the hour, a yield at a time
    const jobs = [0, 1, 2].map(() => {
      const j = L.job(L.relighting(a, p.plan, { daylight: streetAt('16:00').day, finishes, panes: p.mesh.daylight?.panes }));
      const ts = [];
      while (!j.done) { const t0 = now(); j.step(0); ts.push(now() - t0); }
      return { j, ts, ms: ts.reduce((x, y) => x + y, 0) };
    });
    const job = jobs[0].j, relightMs = Math.min(...jobs.map((x) => x.ms));
    const units = [...runs, ...jobs].flatMap((x) => x.ts);
    const p95 = pct(units, 0.95), worst = Math.max(...units);
    const phoneFrames = Math.ceil((bakeMs * THROTTLE) / L.SLICE_MS) + Math.ceil((relightMs * THROTTLE) / L.SLICE_MS);
    costs.push({ id: p.b.id, kit: p.b.kit, probes: a.layout.count, bakeMs, relightMs, phoneFrames, p95, worst,
      gpu: job.value.grid.bytes + job.value.refl.bytes, cpu: L.lightBytes(a.layout, job.value.grid, job.value.refl).cpu });
    const frame = L.SLICE_MS + p95 * THROTTLE;
    assert.ok(frame < budget, `${p.b.id}: a frame's light work at x${THROTTLE} is ${frame.toFixed(2)} ms (SLICE_MS and a unit at the 95th percentile, ${p95.toFixed(3)} ms here), over a sixth of the ${GOVERNOR.budget60} ms budget`);
  }
});

// --- 5. the critic anchors -----------------------------------------------------------------------

/** Every triangle of a building's mesh by part, with its class and room, and the part's box. */
function surfaces(mesh) {
  const parts = [];
  for (const c of mesh.classes) {
    for (let k = 0; k < c.parts.length / 5; k++) {
      const [, vs, , is, ic] = c.parts.subarray(k * 5, k * 5 + 5);
      const tri = new Float64Array(ic * 3), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let q = 0; q < ic; q++) {
        const v = (vs + c.index[is + q]) * 3;
        for (let a = 0; a < 3; a++) { const x = c.position[v + a]; tri[q * 3 + a] = x; lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); }
      }
      parts.push({ cls: c.material, room: c.cells?.[k], tri, lo, hi });
    }
  }
  return parts;
}
function boxHit(o, d, lo, hi, tMax) {
  let t0 = 0, t1 = tMax;
  for (let a = 0; a < 3; a++) {
    const inv = 1 / d[a];
    let ta = (lo[a] - 1e-4 - o[a]) * inv, tb = (hi[a] + 1e-4 - o[a]) * inv;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}
/** The nearest surface along a ray: { t, cls, room, n (facing the eye) } or null. */
function cast(parts, o, d) {
  let best = null;
  for (const p of parts) {
    if (!boxHit(o, d, p.lo, p.hi, best ? best.t : 1e9)) continue;
    const T = p.tri;
    for (let q = 0; q < T.length; q += 9) {
      const e1 = [T[q + 3] - T[q], T[q + 4] - T[q + 1], T[q + 5] - T[q + 2]], e2 = [T[q + 6] - T[q], T[q + 7] - T[q + 1], T[q + 8] - T[q + 2]];
      const pv = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
      const det = e1[0] * pv[0] + e1[1] * pv[1] + e1[2] * pv[2];
      if (Math.abs(det) < 1e-12) continue;
      const tv = [o[0] - T[q], o[1] - T[q + 1], o[2] - T[q + 2]];
      const u = (tv[0] * pv[0] + tv[1] * pv[1] + tv[2] * pv[2]) / det;
      if (u < 0 || u > 1) continue;
      const qv = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]];
      const v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det;
      if (t <= 1e-4 || (best && t >= best.t)) continue;
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const len = Math.hypot(...n);
      n = n.map((x) => x / len);
      if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0) n = n.map((x) => -x);
      best = { t, cls: p.cls, room: p.room, n };
    }
  }
  return best;
}
/** Whether a point lies on a sun patch (same plane, inside its outline). */
function onPatch(patch, p, n) {
  if (patch.normal[0] * n[0] + patch.normal[1] * n[1] + patch.normal[2] * n[2] < 0.99) return false;
  const P = patch.pts, o = P[0];
  if (Math.abs((p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1] + (p[2] - o[2]) * n[2]) > 0.02) return false;
  let sign = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const cr = [e[1] * w[2] - e[2] * w[1], e[2] * w[0] - e[0] * w[2], e[0] * w[1] - e[1] * w[0]];
    const s = Math.sign(cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2]);
    if (!s) continue;
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

const W = 64, H = 36, FOV = 62;
const readings = [];

// T-4075 (Kevin, Dec 11 2026, "Let windows go white"): a window may blow, the meter opening up
// to WINDOW_OVER_STOPS past the line that kept it short of white, so the rooms read; no surface
// of the room clips to black, and no room is held darker than the window allowance makes it.
test("T-4529: the eye takes up part of a room's colour of light, never its brightness", () => {
  const near = (a, b, e = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < e);
  assert.deepEqual(L.balanceOf(null), [1, 1, 1], 'no room, no balance');
  assert.ok(near(L.balanceOf([1, 1, 1]), [1, 1, 1]), 'white light is left alone');
  assert.ok(L.BALANCE.share > 0 && L.BALANCE.share < 0.5, 'the eye goes part of the way, less than half');
  for (const [name, light, warm] of [['sky light', [0.8, 1, 1.4], true], ['gaslight', [1.5, 1, 0.45], false]]) {
    const hue = L.hueOf(light), g = L.balanceOf(hue), seen = hue.map((h, c) => h * g[c]);
    assert.ok(Math.abs(L.luminance(hue) - 1) < 1e-9, `${name}: a hue has no brightness of its own`);
    assert.ok(Math.abs(L.luminance(seen) - 1) < 1e-9, `${name}: the room is as bright as it was`);
    assert.ok(warm ? g[0] > 1 && g[2] < 1 : g[0] < 1 && g[2] > 1, `${name}: the cast is drawn back`);
    const cast = Math.log(hue[2] / hue[0]), left = Math.log(seen[2] / seen[0]);
    assert.ok(Math.sign(cast) === Math.sign(left) && Math.abs(left) < Math.abs(cast) && Math.abs(left) > 0.5 * Math.abs(cast), `${name}: most of the cast stays (${cast.toFixed(2)} to ${left.toFixed(2)})`);
  }
  // one coloured lamp cannot turn a room: each channel's answer is held between min and max before the brightness is put back
  const red = L.balanceOf(L.hueOf([1, 0.001, 0.001]), 1);
  assert.ok(red[1] / red[0] <= L.BALANCE.max / L.BALANCE.min + 1e-9);
  // the meter carries every room's hue, and the eye's room's is what the view reads
  const bake = L.createLightBake({ plan: slice.plan, panes: slice.mesh.daylight?.panes, kit: lamps, finishes });
  while (!bake.step());
  const { day } = streetAt(HOURS[2]);
  const v = bake.compose({ ...day, keyPlan: L.toPlanDir(slice.frame, day.keyDir) }, []);
  assert.equal(v.meter.length, slice.plan.rooms.length);
  for (const m of v.meter) assert.ok(m.hue.length === 3 && Math.abs(L.luminance(m.hue) - 1) < 1e-6, 'a room\'s hue');
  assert.deepEqual(L.meterView(v.meter, 0, [0]).hue, v.meter[0].hue);
  // the shader: one multiply of the light a face sends out, before tone mapping, by a uniform the page eases
  const sh = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: THREE.ShaderLib.standard.vertexShader };
  LT.patchShader(sh, {});
  assert.match(sh.fragmentShader, /uniform vec3 uIPBalance;/);
  assert.match(sh.fragmentShader, /outgoingLight \*= uIPBalance;\n#include <opaque_fragment>/);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()), group = new THREE.Group();
  const draw = LT.createEntryLight({ THREE, group, batches: [mesh] });
  assert.deepEqual(draw.balance, [1, 1, 1], 'a building opens unbalanced');
  draw.setBalance([1.1, 1, 0.9]);
  assert.ok(near(draw.balance, [1.1, 1, 0.9], 1e-6));
  draw.dispose();
  // the page eases it with the eye's stops and hands it to every lit building
  const page = fs.readFileSync(path.join(ROOT, 'renderers/web/js/interior-entry.js'), 'utf8');
  assert.match(page, /LI\.balanceOf\(/);
  assert.match(page, /setBalance\?\.\(balanceNow\)/);
});

test('T-4877: clear goblets use the horizontal stand and a view-dependent rim without extra samples', () => {
  const sh = { ...THREE.ShaderLib.standard, uniforms: {} };
  LT.patchShader(sh, {});
  const f = sh.fragmentShader;
  assert.ok(f.includes(`ipCrystal = ipFin == ${LT.FINISH.glass} && all( greaterThan( vColor.rgb, vec3( ${LT.GOBLET.clearMin.toFixed(3)} ) ) );`));
  assert.match(f, /if \( ipCrystal \) ipCloth = max\( c0 \* 0.886227 \+ c1 \* 1.023328 - c6 \* 0.247708 - c8 \* 0.429043/);
  assert.match(f, /if \( ipCrystal \) \{[^]*IP_GLASS_STAND \* cloth[^]*-ipV\.y[^]*ipNV/);
  assert.equal(f.match(/texture\( uIPGrid/g).length, 7);
  assert.equal(f.match(/ipReflect\( ipP/g).length, 2);
});

test("T-4529: a glass shows what it stands on, not the floor under the table", () => {
  const sh = { uniforms: {}, fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: THREE.ShaderLib.standard.vertexShader };
  LT.patchShader(sh, {});
  assert.ok(LT.GLINT.stand > 0.5 && LT.GLINT.stand < 0.9, 'a pale stand: a cloth, a slab, a scrubbed board');
  assert.match(sh.fragmentShader, new RegExp(`#define IP_GLASS_STAND ${LT.GLINT.stand.toFixed(3)}\\n`));
  assert.match(sh.fragmentShader, /ipBehind = mix\( IP_GLASS_STAND \* ipDiffuse, ipBehind, smoothstep\( - 0\.6, 0\.0, ipT\.y \) \);/);
  assert.doesNotMatch(sh.fragmentShader, /IP_GLASS_DOWN/);
});

test('no clipped blacks at the critic anchors, windows no brighter than the allowance, at five hours of the scene\'s day', () => {
  const parts = surfaces(slice.mesh);
  const bake = L.createLightBake({ plan: slice.plan, panes: slice.mesh.daylight?.panes, kit: lamps, finishes });
  while (!bake.step());
  const glassAlb = L.hexLinear(0xcfe2dc);
  // T-4115: the street through the pane is tinted (surfaces.mjs glassTint: no channel above 1)
  const tint = S.glassTint(surfaceManifest);
  const roomOf = new Map(slice.plan.rooms.map((r, i) => [r.id, i]));
  const graph = C.cellGraph(slice.plan);
  for (const hh of HOURS) {
    const { day, grade } = streetAt(hh);
    const keyPlan = L.toPlanDir(slice.frame, day.keyDir);
    const patches = grade.sunK > 0 && slice.mesh.daylight ? DL.sunPatches(slice.mesh.daylight, keyPlan.map((v) => -v)) : [];
    const v = bake.compose({ ...day, keyPlan }, patches);
    // T-4191: the rooms' boxes, for lit.mjs's corners (cut to the room's toe, as the shader cuts)
    const boxes = L.reflectionProbes(slice.plan, bake.layout, v.sh, { finishes, toe: v.toe }).boxes;
    for (const a of anchorsDoc.anchors) {
      const r = slice.plan.rooms.find((q) => q.id === a.room), ri = roomOf.get(a.room);
      const eye = [a.at[0], L.floorY(slice.plan, r) + anchorsDoc.eye_m, a.at[1]];
      // the eye's room's light, and every window in view (cells.mjs: the rooms drawn from the eye)
      const inView = [...C.visibleRooms(graph, { x: eye[0], y: eye[1], z: eye[2] }).rooms];
      const stops = L.meterStops(L.meterView(v.meter, ri, inView), day.exposure);
      const exposure = day.exposure * 2 ** stops;
      const [fx, fz] = yawDirection(a.yaw_deg), pitch = ((a.pitch_deg ?? 0) * Math.PI) / 180;
      const fwd = [fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch)];
      const right = [-fz, 0, fx];
      const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
      const th = Math.tan((FOV * Math.PI) / 360), tw = th * (W / H);
      let black = 0, blown = 0, windows = 0, misses = 0, lo = 255, hiWin = 0;
      const lum = [];
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const sx = ((i + 0.5) / W * 2 - 1) * tw, sy = (1 - (j + 0.5) / H * 2) * th;
        let d = [0, 1, 2].map((k) => fwd[k] + right[k] * sx + up[k] * sy);
        const dl = Math.hypot(...d); d = d.map((x) => x / dl);
        const hit = cast(parts, eye, d);
        let rad, glass = false;
        if (!hit) rad = L.outsideLook({ ...day, keyPlan }, d[1]);
        else {
          const p = eye.map((x, k) => x + d[k] * hit.t);
          let E = L.irradianceAt(bake.layout, v.sh, p, hit.n);
          if (hit.room !== undefined && hit.cls !== 'glass') {
            const b = boxes.subarray(hit.room * 6, hit.room * 6 + 6);
            E = LT.occluded(E, LT.cornerOf(p, [b[0], b[1], b[2]], [b[3], b[4], b[5]]), v.toe[hit.room]);
          }
          if (hit.cls === 'glass') {
            glass = true;
            const out = L.outsideLook({ ...day, keyPlan }, d[1], hit.n);
            rad = out.map((o, c) => (1 - L.GLASS_OPACITY) * tint[c] * o + L.GLASS_OPACITY * glassAlb[c] * E[c] / Math.PI);
          } else {
            const alb = L.ALBEDO[hit.cls] ?? L.ALBEDO.lime_plaster;
            const sunE = [0, 0, 0];
            const cos = Math.max(0, hit.n[0] * keyPlan[0] + hit.n[1] * keyPlan[1] + hit.n[2] * keyPlan[2]);
            if (cos > 0) for (const q of patches) if (onPatch(q, p, hit.n)) { for (let c = 0; c < 3; c++) sunE[c] += day.key[c] * cos * L.GLASS_T; break; }
            rad = alb.map((al, c) => (al * (E[c] + sunE[c])) / Math.PI);
          }
        }
        const out = L.acesFilmic(rad, exposure).map(L.code8);
        if (!hit) { misses++; continue; }      // out of the building (an open door): the town's, not drawn here
        if (out.every((x) => x === 0)) black++;
        const y = Math.round(0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2]);
        lum.push(y);
        lo = Math.min(lo, y);
        if (glass) { windows++; hiWin = Math.max(hiWin, ...out); if (out.some((x) => x >= 255)) blown++; }
      }
      lum.sort((x, y) => x - y);
      const reading = { hour: hh, anchor: a.id, room: a.room, stops: +stops.toFixed(2), lit: v.lit[ri], min: lo, p01: lum[Math.floor(lum.length * 0.01)],
        median: lum[lum.length >> 1], windows, windowMax: hiWin, misses };
      readings.push(reading);
      if (process.env.LIGHT_READINGS) console.log(JSON.stringify(reading));
      assert.equal(black, 0, `${hh} ${a.id}: ${black} pixels clipped to black (${JSON.stringify(reading)})`);
      assert.ok(lo >= 1, `${hh} ${a.id}: a pixel reads ${lo}, clipped (${JSON.stringify(reading)})`);
      // the meter's own bound: never more stops than the allowance past the brightest window in view
      const m = L.meterView(v.meter, ri, inView);
      if (m.window > 0) {
        const toWhite = Math.log2((L.acesInputFor(L.WINDOW_OUT) * 0.6) / (m.window * (1 - L.GLASS_OPACITY) * day.exposure));
        assert.ok(stops <= toWhite + L.WINDOW_OVER_STOPS + 1e-9, `${hh} ${a.id}: the eye opens ${stops.toFixed(2)} stops, past the windows' allowance (${(toWhite + L.WINDOW_OVER_STOPS).toFixed(2)})`);
      }
      reading.blown = blown;
    }
  }
  assert.ok(readings.some((x) => x.windows > 0), 'some anchor looks at a window');
});

// --- 5b. daylight that reads indoors (T-4191) ----------------------------------------------------

// T-4191 (the critic's lighting about 3 of 10 on the slice, Dec 13 2026: pale walls as bright at
// the back of a deep shop as by its glass). At the scene's hour, in each of the slice's two deep
// ground-floor rooms (the sales room, lit from Lake Street; the back store, from the alley), the
// floor in the third of the room farthest from its windows takes at most half the light of the
// floor within STRIP_M of them; a floor-wall join takes visibly less than the open floor beside
// it, and no corner is taken under its room's toe (the light its darkest finish needs to show).
test('daylight falls off from the windows: the back of a deep room a stop under the floor by its glass, its joins darker, no corner under its toe', async () => {
  const { strictlyInside } = await import('../interiors/lib/geometry.mjs');
  const STRIP_M = 2;
  const bake = L.createLightBake({ plan: slice.plan, panes: slice.mesh.daylight?.panes, kit: lamps, finishes });
  while (!bake.step());
  const { day, grade } = streetAt(sceneJson.lighting.local_time);
  const keyPlan = L.toPlanDir(slice.frame, day.keyDir);
  const patches = grade.sunK > 0 ? DL.sunPatches(slice.mesh.daylight, keyPlan.map((v) => -v)) : [];
  const v = bake.compose({ ...day, keyPlan }, patches);
  const boxes = L.reflectionProbes(slice.plan, bake.layout, v.sh, { finishes, toe: v.toe }).boxes;
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const floorE = (r, x, z) => L.luminance(L.irradianceAt(bake.layout, v.sh, [x, L.floorY(slice.plan, r) + 0.01, z], [0, 1, 0]));
  for (const id of ['g_sales', 'g_back_store']) {
    const ri = slice.plan.rooms.findIndex((q) => q.id === id), r = slice.plan.rooms[ri];
    const panes = slice.mesh.daylight.panes.filter((q) => q.room === id);
    assert.ok(panes.length, `${id}: lit by windows of its own`);
    const n = panes[0].n, w0 = panes[0].pts[0];
    const depth = (x, z) => (x - w0[0]) * n[0] + (z - w0[2]) * n[1];
    const span = Math.max(...r.polygon.map((q) => depth(q[0], q[1])));
    const xs = r.polygon.map((q) => q[0]), zs = r.polygon.map((q) => q[1]);
    const front = [], back = [];
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.25) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.25) {
      if (!strictlyInside([x, z], r.polygon, 0.5)) continue;       // the open floor, clear of the walls' joins
      const d = depth(x, z);
      if (d < STRIP_M) front.push(floorE(r, x, z)); else if (d > (2 * span) / 3) back.push(floorE(r, x, z));
    }
    const stops = Math.log2(mean(front) / mean(back));
    console.log(`# T-4191 ${id}: floor within ${STRIP_M} m of the glass ${mean(front).toFixed(4)}, back third ${mean(back).toFixed(4)}: ${stops.toFixed(2)} stops; toe ${v.toe[ri].toFixed(4)}`);
    assert.ok(stops >= 1, `${id}: the back third of its floor is ${stops.toFixed(2)} stops under the floor by its windows, not one`);
    // the joins: the floor a hand from a side wall against the open floor across from it, at every depth
    const b = boxes.subarray(ri * 6, ri * 6 + 6), bmin = [b[0], b[1], b[2]], bmax = [b[3], b[4], b[5]];
    const ratios = [];
    for (let z = Math.min(...zs) + 1; z < Math.max(...zs) - 1; z += 1) {
      const x0 = Math.min(...r.polygon.filter((q) => Math.abs(q[1] - z) < 20).map((q) => q[0]));
      if (!strictlyInside([x0 + 0.1, z], r.polygon, 0.05) || !strictlyInside([x0 + 1.5, z], r.polygon, 0.5)) continue;
      const y = L.floorY(slice.plan, r) + 0.01;
      const join = L.irradianceAt(bake.layout, v.sh, [x0 + 0.1, y, z], [0, 1, 0]), open = L.irradianceAt(bake.layout, v.sh, [x0 + 1.5, y, z], [0, 1, 0]);
      const seen = LT.occluded(join, LT.cornerOf([x0 + 0.1, y, z], bmin, bmax), v.toe[ri]);
      const seenOpen = LT.occluded(open, LT.cornerOf([x0 + 1.5, y, z], bmin, bmax), v.toe[ri]);
      for (let c = 0; c < 3; c++) assert.ok(seen[c] >= Math.min(join[c], v.toe[ri]) - 1e-12, `${id} z ${z}: a join taken under its room's toe`);
      ratios.push(L.luminance(seen) / L.luminance(seenOpen));
    }
    assert.ok(ratios.length >= 3, `${id}: joins measured`);
    console.log(`# T-4191 ${id}: a join over the open floor beside it ${Math.min(...ratios).toFixed(2)}-${Math.max(...ratios).toFixed(2)}`);
    assert.ok(Math.max(...ratios) <= 1 && mean(ratios) < 0.85, `${id}: its floor-wall joins read no darker than its open floor (${ratios.map((x) => x.toFixed(2)).join(' ')})`);
    assert.ok(Math.min(...ratios) < 0.75, `${id}: no join reads a quarter darker than its open floor`);
  }
  // the shader carries the corners the tests read
  const sh = LT.patchShader({ uniforms: {}, fragmentShader: '#include <lights_physical_pars_fragment>\n#include <lights_fragment_maps>' }, {});
  assert.ok(sh.fragmentShader.includes(`#define IP_CORNER_K ${LT.CORNER.k.toFixed(3)}`) && sh.fragmentShader.includes('min( irradiance, vec3( ipToe ) )'), 'lit.mjs: the shader cuts its corners as cornerOf and occluded do');
});

// --- 6. what it costs ------------------------------------------------------------------------------

test('what the light costs: the bake on the phone profile, the grid and the probes in memory', () => {
  assert.ok(costs.length >= 4, 'the bake test ran first');
  const mib = (b) => b / 1048576;
  const worst = costs.reduce((a, c) => (c.gpu + c.cpu > a.gpu + a.cpu ? c : a));
  const held = 2 * (worst.gpu + worst.cpu);
  // at most two buildings are held (interior-entry.js HELD), each with its grid and probes on the
  // GPU and the bake's arrays on the CPU: the 1871 phone profile has 6.3 MiB left under its ceiling
  assert.ok(mib(held) < 2, `the light of two buildings holds ${mib(held).toFixed(2)} MiB`);
  const ms = costs.map((c) => (c.bakeMs + c.relightMs) * THROTTLE).sort((a, b) => a - b);
  const frames = costs.map((c) => c.phoneFrames).sort((a, b) => a - b);
  // on the phone, baked and lit within five seconds of frames at 60 fps: the bake starts at the
  // 40 m prefetch (interior-entry.js), half a minute's walk from the door
  assert.ok(frames[frames.length - 1] <= 300, `the bake takes ${frames[frames.length - 1]} frames on the phone`);
  console.log(`# T-4072 light: ${costs.length} buildings; probes ${Math.min(...costs.map((c) => c.probes))}-${Math.max(...costs.map((c) => c.probes))}; `
    + `bake+relight at x${THROTTLE}: median ${ms[ms.length >> 1].toFixed(1)} ms, worst ${ms[ms.length - 1].toFixed(1)} ms, over at most ${frames[frames.length - 1]} frames of ${L.SLICE_MS} ms; `
    + `a frame's light work at x${THROTTLE} ${(L.SLICE_MS + Math.max(...costs.map((c) => c.p95)) * THROTTLE).toFixed(2)} ms (p95; the worst unit, a collector's pause among them, ${(Math.max(...costs.map((c) => c.worst)) * THROTTLE).toFixed(2)} ms) of ${GOVERNOR.budget60}; `
    + `largest building GPU ${(worst.gpu / 1024).toFixed(0)} KiB + CPU ${(worst.cpu / 1024).toFixed(0)} KiB; two held ${mib(held).toFixed(2)} MiB`);
  for (const r of readings.filter((x) => x.hour === sceneJson.lighting.local_time || x.hour === '21:00')) console.log(`# ${JSON.stringify(r)}`);
});

// --- 7. the page ------------------------------------------------------------------------------------

test('the page bakes, relights and lights a building\'s rooms a slice a frame, and meters the eye\'s room', async (t) => {
  const { createInteriorEntry } = await import('../renderers/web/js/interior-entry.js');
  const batched = await import('../interiors/lib/batched.mjs');
  const cells = await import('../interiors/lib/cells.mjs');
  const job = await import('../interiors/lib/entry-job.mjs');
  // Use the page's entry worker, including the transfer of the finished
  // textures. Fail if it quietly drops back to the main thread.
  const thread = new Worker(new URL('../interiors/lib/entry-worker.mjs', import.meta.url));
  const worker = { postMessage: m => thread.postMessage(m), terminate: () => thread.terminate() };
  thread.on('message', data => worker.onmessage({ data }));
  thread.on('error', error => worker.onerror(error));
  job.useEntryWorker(worker);
  t.after(() => job.useEntryWorker(null));
  const b = slice.b;
  const r = { id: b.id, t: { id: b.kit }, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, bearing: b.bearing_deg, base: b.base_m, row: b.row };
  const frame = D.contextFrame(b);
  const [fe, fn] = D.toWorld(frame, 0, -b.depth_m / 2 - 6);
  const { day } = streetAt(sceneJson.lighting.local_time);
  const libs = { door: D, job, batched, kit, library, cells, light: L, lit: LT, daylight: DL, lamps,
    lampDraw: await import('../interiors/lib/lamp-draw.mjs') };   // T-4075
  /** The building installed on a fresh page and stepped a frame at a time until lit. */
  async function page(mode = 'worker') {
    const scene = new THREE.Scene();
    const state = { e: fe, n: fn, groundY: frame.y, eyeY: frame.y + 1.6, flying: false };
    const walker = { state, setSubsurface() {}, setContextFootprints() {} };
    const city = { footprintsNear: () => [r] };
    const stops = [];
    const world = {
      setIndoor() {}, setIndoorStops: (v) => stops.push(v),
      interiorDaylight: () => ({ key: day.key, keyDir: day.keyDir, fillUp: day.fillUp, ground: day.ground, exposure: day.exposure, sunK: day.sunK, nightK: 0 }),
    };
    const entry = createInteriorEntry({ THREE, scene, walker, contextCity: city, world, libs,
      prepare: mode === 'fallback' ? D.prepareEntry : undefined });
    entry.scan();
    await entry.pending;
    await new Promise((res) => setTimeout(res, 0));
    const x = entry.entries.get(b.id);
    assert.equal(x.light.bake.done, mode !== 'fallback');
    if (mode !== 'fallback') {
      assert.equal(job.entryJobState.mode, 'worker');
      assert.ok(x.res.initialLight?.value.grid.data.length);
      if (mode === 'changed') world.interiorDaylight = () => streetAt('21:00').day;
    }
    let frames = 0, previous = -Infinity;
    const timed = [];
    while (x?.light && (!x.light.draw.lit || x.light.job) && frames < 600) {
      // T-4490. Drive the page at the same 60 Hz as update's dt. A tight
      // loop otherwise runs the whole page in one turn, competing with
      // background compilation and preventing delivery of GC observations.
      // Wait only between updates. Time every complete slice as before.
      const delay = 1000 / 60 - (now() - previous);
      if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
      const n = entry.census.light.sliceMs.length, t0 = now();
      previous = t0;
      entry.update(1 / 60);
      const t1 = now();
      if (entry.census.light.sliceMs.length > n) timed.push({ t0, t1, ms: entry.census.light.sliceMs.at(-1) });
      frames++;
    }
    return { entry, x, frames, state, stops, timed };
  }
  // the collector's pauses (perf_hooks 'gc' entries) are the test's heap's, not the page's work:
  // a frame one falls in is left out of the timing (and counted)
  const pauses = [];
  const gcObs = new PerformanceObserver((list) => { for (const e of list.getEntries()) pauses.push([e.startTime, e.startTime + e.duration]); });
  gcObs.observe({ entryTypes: ['gc'] });
  // as test_interiors_door.mjs times the crossing: several pages, and the least of their worst
  // frames, so a collector's pause in one is not taken for the work's own (five, not three: on a
  // shared runner a stray pause the observer does not see fell in all three about one run in ten)
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push(await page());
  await new Promise((res) => setTimeout(res, 20));
  gcObs.disconnect();
  const clean = (o) => o.timed.filter((f) => !pauses.some(([a, z]) => a < f.t1 && z > f.t0));
  const { entry, x, frames, state, stops } = runs[0];
  // the eye in the sales room, on every page: metered (the least of the pages' worst frames, as above)
  const [se, sn] = D.toWorld(frame, 0, -b.depth_m / 2 + 3);
  for (const o of runs) {
    Object.assign(o.state, { e: se, n: sn });
    for (let i = 0; i < 30; i++) o.entry.update(1 / 60);
  }
  const meterMs = Math.min(...runs.map((o) => o.entry.census.light.meterMsMax));
  assert.ok(runs.every(o => o.timed.length > 0 && o.frames <= 120 && o.x.light.draw.lit));
  for (const o of runs.slice(1)) o.entry.dispose();
  assert.equal(entry.entries.size, 1, 'the building is installed');
  assert.ok(x.light, 'its light is set up');
  assert.ok(x.light.draw.lit, 'its rooms are lit by their own light');
  assert.ok(frames <= 120, `lit in ${frames} frames`);
  for (const bt of x.batches) if (bt.material.isMeshStandardMaterial) assert.match(bt.material.name, /_lit$/, `${bt.name}: the patched material`);
  assert.ok(x.light.draw.uniforms.uIPGrid.value?.isData3DTexture && x.light.draw.uniforms.uIPRefl.value?.isDataTexture);
  assert.equal(x.light.draw.uniforms.uIPGrid.value.type, THREE.HalfFloatType, 'half floats: filtered linearly on every WebGL2 phone');
  assert.equal(x.light.value.sh, null, 'the composed coefficients are let go once packed');
  // the page cuts at SLICE_MS of its own clock; what runs past it (a unit of work, and the
  // frame's daylight read and sort) is four times slower on the phone
  // A short install can overlap a collection on every frame. Such a
  // page has no measurement and must never win as a zero-cost run.
  const measured = runs.map(clean).filter(frames => frames.length);
  assert.ok(measured.length > 0);
  const over = Math.max(0, Math.min(...measured.map(frames => Math.max(...frames.map(f => f.ms)))) - L.SLICE_MS);
  console.log(`# page light: ${frames} frames, ${(L.SLICE_MS + over * THROTTLE).toFixed(2)} ms at x${THROTTLE} of ${(GOVERNOR.budget60 / 6).toFixed(2)} ms`);
  assert.ok(clean(runs[0]).length >= runs[0].timed.length / 2, 'most frames are free of the collector');
  assert.ok(L.SLICE_MS + over * THROTTLE < GOVERNOR.budget60 / 6, `the light's work in a frame at x${THROTTLE}: ${(L.SLICE_MS + over * THROTTLE).toFixed(2)} ms`);
  assert.ok(stops.length > 0 && Number.isFinite(stops.at(-1)), 'world.js setIndoorStops is fed the room\'s meter');
  assert.ok(meterMs * THROTTLE < GOVERNOR.budget60 / 20, `the meter in a frame: ${meterMs.toFixed(3)} ms`);
  const sunMeshes = x.group.children.filter((o) => o.name?.startsWith('interior_sun:'));
  assert.ok(sunMeshes.length > 0, 'the sun\'s patches are drawn at 16:00');
  // T-4075: the lamps are drawn in the building, their fittings lit by its rooms, their globes set for the hour
  assert.ok(x.lampFix?.count > 0, 'its lamps are drawn');
  assert.ok(x.lampFix.meshes.every((m) => m.parent === x.group));
  assert.match(x.lampFix.meshes[1].material.name, /_lit$/, 'the fittings take the rooms\' light');
  assert.ok(x.lampFix.glowOf(x.light.bake.lamps.find((l) => lamps.lamps[l.kind].mount !== 'hearth').id).every(Number.isFinite));
  // A disabled worker must arrive at the same textures and meter, and
  // a clock change while the worker was busy must discard its first hour.
  const fallback = await page('fallback');
  assert.ok(fallback.frames <= 120 && fallback.x.light.draw.lit);
  for (const key of ['meter', 'grid', 'refl', 'lit', 'toe']) {
    assert.deepEqual(x.light.value[key], fallback.x.light.value[key], key);
  }
  fallback.entry.dispose();
  const changed = await page('changed');
  assert.ok(changed.frames <= 120 && changed.x.light.draw.lit);
  assert.equal(changed.x.res.initialLight, null);
  const night = streetAt('21:00').day;
  const { plan, mesh } = changed.x.res;
  const panes = mesh.daylight.panes;
  const atNight = L.createLightBake({ plan, panes, kit: lamps, finishes });
  atNight.step();
  const keyPlan = L.toPlanDir(changed.x.frame, night.keyDir);
  const expected = L.drain(L.relighting(atNight, plan, { daylight: { ...night, keyPlan }, finishes, panes }));
  for (const key of ['meter', 'grid', 'refl', 'lit', 'toe']) {
    assert.deepEqual(changed.x.light.value[key], expected[key], 'reused probe transfer at night: ' + key);
  }
  changed.entry.dispose();
  entry.dispose();
  assert.equal(x.light.draw.lit, false, 'let go, its light is let go too');
});

// T-4097: the fire, when its clock reaches a lit building with the visitor inside. Nothing moves
// the visitor or shuts the building; the rooms take the fire's flickering light and char.
test('the fire reaches a lit building: its rooms glow and char, and the visitor stays where they are', async () => {
  const { createInteriorEntry } = await import('../renderers/web/js/interior-entry.js');
  const batched = await import('../interiors/lib/batched.mjs');
  const cells = await import('../interiors/lib/cells.mjs');
  const job = await import('../interiors/lib/entry-job.mjs');
  const b = slice.b;
  const r = { id: b.id, t: { id: b.kit }, e: b.e, n: b.n, w: b.width_m, d: b.depth_m, h: b.eave_m, bearing: b.bearing_deg, base: b.base_m, row: b.row };
  const frame = D.contextFrame(b);
  const [se, sn] = D.toWorld(frame, 0, -b.depth_m / 2 + 3);   // in the sales room
  const { day } = streetAt(sceneJson.lighting.local_time);
  const libs = { door: D, job, batched, kit, library, cells, light: L, lit: LT, daylight: DL, lamps,
    lampDraw: await import('../interiors/lib/lamp-draw.mjs') };   // T-4075
  const state = { e: se, n: sn, groundY: frame.y, eyeY: frame.y + 1.6, flying: false };
  const walker = { state, setSubsurface() {}, setContextFootprints() {} };
  const world = { setIndoor() {}, setIndoorStops() {},
    interiorDaylight: () => ({ key: day.key, keyDir: day.keyDir, fillUp: day.fillUp, ground: day.ground, exposure: day.exposure, sunK: day.sunK, nightK: 0 }) };
  // city-fire's face as main.js has it: the fire's state at a place, by its clock
  const fire = { phase: 'before', heat: 0, char: 0, asked: [] };
  const face = { stateAt: (e, n) => { fire.asked.push([e, n]); return { phase: fire.phase, heat: fire.heat, char: fire.char, embers: 0, smoke: 0 }; } };
  const entry = createInteriorEntry({ THREE, scene: new THREE.Scene(), walker, contextCity: { footprintsNear: () => [r] }, world, libs,
    prepare: (p) => D.prepareEntry(p), fire: () => face });
  entry.scan();
  await entry.pending;
  await new Promise((res) => setTimeout(res, 0));
  const x = entry.entries.get(b.id);
  for (let i = 0; i < 600 && (!x.light.draw.lit || x.light.job); i++) entry.update(1 / 60);
  assert.ok(x.light.draw.lit, 'lit before the fire');
  const u = x.light.draw.uniforms;
  assert.ok(u.uIPFire && u.uIPChar, "the rooms' material takes the fire's light and char");
  assert.equal(u.uIPFire.value.length(), 0, 'no fire light before it comes');
  assert.equal(entry.fireOf(b.id).phase, 'before');
  // the front reaches the building
  Object.assign(fire, { phase: 'burning', heat: 0.8, char: 0.3 });
  const glows = [];
  for (let i = 0; i < 60; i++) { entry.update(1 / 60); if (i >= 16) glows.push(u.uIPFire.value.x); }   // read within a quarter second
  const f = entry.fireOf(b.id);
  assert.equal(f.phase, 'burning');
  assert.ok(Math.min(...glows) > 0, 'the rooms take the fire\'s light');
  assert.ok(Math.max(...glows) - Math.min(...glows) > 0.05, 'and it flickers');
  assert.ok(u.uIPFire.value.x > u.uIPFire.value.y && u.uIPFire.value.y > u.uIPFire.value.z, 'an orange light');
  assert.equal(u.uIPChar.value, 0.3, 'the rooms char as the shell does');
  assert.ok(fire.asked.every(([e, n]) => e === b.e && n === b.n), 'asked at the building');
  assert.ok(fire.asked.length <= (60 + 600) / 15 + 2, `read four times a second, not every frame (${fire.asked.length})`);
  assert.equal(entry.census.fire.burning, 1);
  // nothing moves the visitor or lets the building go
  assert.deepEqual([state.e, state.n], [se, sn], 'the visitor stays where they stood');
  assert.ok(entry.entries.has(b.id), 'the building stays installed');
  assert.ok(D.inRoom(x.res, x.frame, state.e, state.n, state.groundY), 'and the visitor in its room');
  // burnt out: the char stays, the light goes with the heat
  Object.assign(fire, { phase: 'burnt', heat: 0, char: 1 });
  for (let i = 0; i < 30; i++) entry.update(1 / 60);
  assert.equal(u.uIPFire.value.length(), 0, 'the light goes with the heat');
  assert.equal(u.uIPChar.value, 1);
  entry.dispose();
});

// --- 8. the grid's window light and daylight.mjs's sun patches (T-4071) ----------------------------

/** A planar polygon's area (Newell). */
function area3(pts) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return Math.hypot(x, y, z) / 2;
}

test("hotel dining meters the direct sun once without changing the shade or other rooms", () => {
  // The same finishes and window isolate the exposure reading from the material.
  const plan = { year: 1871, furnished: true, footprint: { width_m: 6, depth_m: 6 },
    levels: [{ index: 0, floor_m: 0, height_m: 4 }],
    rooms: [{ id: 'room', kind: 'hotel_hall', level: 0, ceiling: { form: 'flat', height_m: 4 },
      polygon: [[-3, -3], [3, -3], [3, 3], [-3, 3]] }],
    portals: [{ id: 'window', kind: 'window', rooms: ['room', 'outside'],
      edge: [[-1, -3], [1, -3]], sill_m: 0.4, head_m: 3.8, state: 'fixed' }] };
  const { daylight } = assembleInterior({ plan });
  const day = { fillUp: [1, 1, 1], ground: [0, 0, 0], key: [1, 0.8, 0.6], keyPlan: [0, 1, -1], exposure: 0 };
  const patches = DL.sunPatches(daylight, day.keyPlan.map(x => -x));
  function readRoom(kind) {
    const bake = L.createLightBake({ plan: { ...plan, rooms: [{ ...plan.rooms[0], kind }] }, panes: daylight.panes, kit: lamps });
    while (!bake.step());
    return { shade: bake.compose(day), sun: bake.compose(day, patches), surface: bake.surface[0] };
  }
  const hall = readRoom('hotel_hall'), dining = readRoom('hotel_dining');
  assert.deepEqual(dining.shade.meter, hall.shade.meter);
  assert.deepEqual(dining.sun.sh, hall.sun.sh, 'the direct patch stays out of the grid');
  const { area, rho } = dining.surface;
  const direct = L.luminance(dining.sun.sunIn[0]) * (1 - L.HOTEL_SCATTER) * L.luminance(rho) / (Math.PI * area);
  assert.ok(direct > 0);
  assert.ok(Math.abs(dining.sun.meter[0].key - hall.sun.meter[0].key - direct) < 1e-8);
});

test('1871 dining rooms retain warm gaslight without losing the blue channel', () => {
  // Two connected rooms. Vary only the front room's use so both have
  // identical finishes, openings and lamp placement in the control.
  const room = (id, x, kind) => ({ id, kind, level: 0, ceiling: { form: 'flat', height_m: 4 },
    polygon: [[x, -3], [x + 6, -3], [x + 6, 3], [x, 3]] });
  const plan = { year: 1871, furnished: true, footprint: { width_m: 12, depth_m: 6 },
    levels: [{ index: 0, floor_m: 0, height_m: 4 }],
    rooms: [room('meal', -6, 'hotel_dining'), room('next', 0, 'hotel_hall')],
    portals: [{ id: 'window', kind: 'window', rooms: ['meal', 'outside'],
      edge: [[-4, -3], [-2, -3]], sill_m: 0.4, head_m: 3.8, state: 'fixed' },
    { id: 'door', kind: 'archway', rooms: ['meal', 'next'], edge: [[0, -1], [0, 1]], sill_m: 0, head_m: 3 }] };
  const { daylight } = assembleInterior({ plan });
  function bake(kind, { year = 1871, fixtures = ['gas_pendant'], prepared = null } = {}) {
    const rooms = [room('meal', -6, kind), plan.rooms[1]];
    const placed = fixtures.map((kind, i) => ({ id: 'lamp_' + i, kind, room: 'meal', at: [-3 + i, 3, 0] }));
    const light = L.createLightBake({ plan: { ...plan, rooms, year, lamps: placed },
      panes: daylight.panes, kit: lamps, prepared });
    while (!light.step());
    return light;
  }
  const meal = bake('hotel_dining'), control = bake('hotel_hall');
  const worker = bake('hotel_dining', { prepared: meal.transferData() });
  assert.deepEqual(meal.lamps, control.lamps, 'the flame itself keeps its colour and intensity');
  for (const hour of ['12:00', '17:30', '20:00']) {
    const { day } = streetAt(hour);
    const on = meal.compose(day), raw = control.compose(day);
    assert.deepEqual(on.lit, raw.lit, 'the lamplighter follows the original flux');
    assert.deepEqual(on.bounce, raw.bounce, 'light passed through the archway is unchanged');
    // The shared shadow lift uses luminance from Float32 probe coefficients.
    const next = m => [m.key, m.dark, m.window, ...m.hue];
    const reference = next(raw.meter[1]);
    assert.ok(next(on.meter[1]).every((v, i) => Math.abs(v - reference[i]) < 1e-6), 'the next room is unchanged');
    assert.deepEqual(worker.compose(day).sh, on.sh, 'the worker and main thread agree');
    if (hour === '12:00') {
      assert.equal(on.lit[0], 0);
      assert.deepEqual(on.sh, raw.sh);
    } else {
      assert.equal(on.lit[0], 1);
      const [r, g, b] = on.meter[0].hue;
      assert.ok(r > g && g > b && b > raw.meter[0].hue[2] + 0.1, 'still warm, with blue detail');
      for (let i = 0; i < on.sh.length; i += 3) {
        const before = L.luminance(raw.sh.subarray(i, i + 3)), after = L.luminance(on.sh.subarray(i, i + 3));
        assert.ok(Math.abs(before - after) < 1e-5 * Math.max(1, Math.abs(before)), 'directional luminance');
      }
    }
    for (const light of [meal, control]) light.lampsSet.set('meal', false);
    assert.deepEqual(meal.compose(day).sh, control.compose(day).sh, 'putting out the lamp restores daylight alone');
    for (const light of [meal, control]) light.lampsSet.clear();
  }
  const night = streetAt('20:00').day;
  for (const options of [{ year: 1904 }, { fixtures: ['oil_lamp'] }, { fixtures: ['gas_pendant', 'oil_lamp'] }]) {
    assert.deepEqual(bake('hotel_dining', options).compose(night).sh, bake('hotel_hall', options).compose(night).sh);
  }
});

test("1871 hotel dining floors and low walls exclude the lamp on the storey below", () => {
  // As at Palmer, a probe lies just below the slab (5.1 m), the next at 6.3 m.
  const polygon = [[-3, -3], [3, -3], [3, 3], [-3, 3]];
  const meal = { id: 'meal', level: 1, kind: 'hotel_dining', polygon };
  const plan = { year: 1871, furnished: true, footprint: { width_m: 6, depth_m: 6 },
    levels: [{ floor_m: 0, height_m: 5.2 }, { floor_m: 5.2, height_m: 5.3 }],
    rooms: [{ id: 'below', level: 0, kind: 'hotel_hall', polygon }, meal], portals: [],
    lamps: [{ id: 'jet', kind: 'gas_pendant', room: 'below', at: [0, 4.5, 0] }] };
  const panes = [{ room: 'meal', n: [0, 1], pts: [[-1, 6, -3], [1, 6, -3], [1, 9, -3], [-1, 9, -3]] }];
  const bake = L.createLightBake({ plan, panes, kit: lamps });
  while (!bake.step());
  const grid = bake.layout, day = streetAt('17:30').day;
  const on = bake.compose(day);
  bake.lampsSet.set('below', false);
  const off = bake.compose(day);
  const row = L.diningProbeRow(plan, grid, meal);
  const dy = (grid.max[1] - grid.min[1]) / (grid.res[1] - 1);
  const first = grid.min[1] + row * dy;
  assert.ok(first - dy < 5.2 && first > 5.2 + dy / 2);
  for (const n of [[0, 1, 0], [1, 0, 0]]) {
    // irradianceAt adds half a cell along the normal. Apply the bound after this offset.
    const read = (v, y) => L.irradianceAt(grid, v.sh, [0, y, 0], n);
    assert.ok(read(on, 5.2)[0] > read(off, 5.2)[0], 'unbounded sample leaks light');
    const y = first - n[1] * dy / 2;
    assert.ok(read(on, y)[2] > 0, 'daylight remains');
    assert.deepEqual(read(on, y), read(off, y), 'the jet below no longer lights this surface');
  }
  const refl = L.reflectionProbes(plan, grid, on.sh), dark = L.reflectionProbes(plan, grid, off.sh);
  const stride = refl.width * refl.faceTexels * 4;
  assert.notDeepEqual(refl.data.subarray(0, stride), dark.data.subarray(0, stride), 'lower room responds to its lamp');
  assert.deepEqual(refl.data.subarray(stride), dark.data.subarray(stride), 'no light through the slab in reflections');
  const chair = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), 1);
  const draw = LT.createEntryLight({ THREE, group: new THREE.Group(), batches: [chair] });
  draw.apply({ grid: L.packGrid(grid, on.sh), refl }, grid);
  assert.equal(chair.material.defines.IP_FLOORS, 1);
  assert.deepEqual(draw.uniforms.uIPFloorMin.value[0].toArray(), [-3, 5.2, -3]);
  assert.deepEqual(draw.uniforms.uIPFloorMax.value[0].toArray(), [3, first, 3, 1]);
  draw.dispose();
  assert.equal(L.diningProbeRow(plan, grid, { ...meal, polygon: polygon.slice(1) }), 0);
  assert.equal(L.diningProbeRow(plan, grid, { ...meal, kind: 'hotel_hall' }), 0);
  assert.equal(L.diningProbeRow(plan, grid, { ...meal, level: 0 }), 0);
  assert.equal(L.diningProbeRow(plan, grid, { ...meal, ceiling: { height_m: 0.4 } }), 0);
  assert.equal(L.diningProbeRow({ ...plan, year: 1904 }, grid, meal), 0);
});

test('hotel surfaces and sun patches share the repeat, scan and room bounds', async () => {
  const { patternMaterials, toBatchedMeshes } = await import('../interiors/lib/batched.mjs');
  const { HOTEL_PATTERN } = await import('../interiors/lib/hotel-patterns.mjs');
  // Each beam spans the floor and both sides of the panelling rail. One draw
  // spans two rooms, including corners closer to the other room's probes.
  const ids = ['hall', 'annex'];
  const plan = { building: 'palmer_house_1871', year: 1871, footprint: { width_m: 12, depth_m: 6 },
    levels: [{ index: 0, floor_m: 0, height_m: 4 }],
    rooms: ids.map((id, i) => ({ id, kind: 'hotel_hall', level: 0, ceiling: { form: 'flat', height_m: 4 },
      polygon: [[-6, -3], [0, -3], [0, 3], [-6, 3]].map(([x, z]) => [x + i * 6, z]) })),
    portals: ids.map((id, i) => ({ id: 'window' + i, kind: 'window', rooms: [id, 'outside'],
      edge: [[-4 + i * 6, -3], [-2 + i * 6, -3]], sill_m: 0.4, head_m: 3.8, state: 'fixed' })),
  };
  const mesh = assembleInterior({ plan, finishes, cells: true });
  const dir = [0, -0.2, 1], patches = DL.sunPatches(mesh.daylight, dir);
  const layers = new Set([HOTEL_PATTERN.marble, HOTEL_PATTERN.panel, HOTEL_PATTERN.paper]);
  assert.deepEqual(new Set(patches.map(p => p.pattern)), layers);
  const plain = { ...patches[0], pattern: undefined };
  assert.equal(DL.patchBuffers([plain])[0].pattern, undefined);
  const mixed = DL.patchBuffers([plain, patches[0]])[0].pattern;
  assert.equal(mixed.length, 2 * plain.pts.length);
  assert.ok(mixed.slice(0, plain.pts.length).every(v => v === 0));
  assert.ok(mixed.slice(plain.pts.length).every(v => v === patches[0].pattern));

  const surfaces = S.createSurfaces({ THREE, manifest: surfaceManifest, textures: {} });
  const materials = new Map(mesh.classes.map(({ material }) => [material, surfaces.apply(new THREE.MeshStandardMaterial(), material)]));
  const repeats = patternMaterials(THREE, mesh.patterns, cls => materials.get(cls));
  const batches = toBatchedMeshes(THREE, mesh, repeats.get);
  const light = LT.createEntryLight({ THREE, group: new THREE.Group(), batches });
  const bake = L.createLightBake({ plan, panes: mesh.daylight.panes, kit: lamps, finishes });
  while (!bake.step());
  const job = L.job(L.relighting(bake, plan, { daylight: streetAt('16:00').day, finishes, panes: mesh.daylight.panes }));
  job.step();
  light.apply(job.value, bake.layout);
  const bytes = job.value.grid.bytes + job.value.refl.bytes;
  let cellBytes = 0;
  for (const b of batches) {
    const { ipCell, position } = b.geometry.attributes;
    assert.equal(ipCell.count, position.count);
    cellBytes += ipCell.array.byteLength;
    for (const p of b.userData.interior.levels) {
      const { vertexStart, vertexCount } = b.getGeometryRangeAt(b.getGeometryIdAt(p.instance));
      assert.ok(ipCell.array.subarray(vertexStart, vertexStart + vertexCount).every(v => v === p.room));
    }
  }
  assert.ok(cellBytes > 0);
  assert.equal(light.bytes, bytes + cellBytes);
  const drawn = new Set();
  for (const g of DL.patchBuffers(patches)) {
    const sun = light.stageSun(g, dir.map(x => -x), [1, 1, 1]);
    const { pattern, position, ipCell } = sun.geometry.attributes;
    assert.equal(ipCell.count, position.count);
    cellBytes += ipCell.array.byteLength;
    assert.deepEqual(new Set(ipCell.array), new Set([0, 1]));
    for (let i = 0; i < position.count; i++) assert.equal(ipCell.array[i], position.getX(i) < 0 ? 0 : 1);
    assert.equal(pattern.count, position.count);
    for (const layer of pattern.array) drawn.add(layer);
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
    sun.material.onBeforeCompile(shader);
    assert.ok(shader.uniforms.uRepeat && shader.uniforms.uIMBase && shader.uniforms.uIPSunE);
    assert.equal(shader.uniforms.uRepeat.value.anisotropy, 4);
    assert.match(shader.vertexShader, /vIPCell = ipCell/);
    assert.match(shader.fragmentShader, /#define IP_CELL/);
    assert.equal(shader.uniforms.uIPSunE.value.x, L.GLASS_T * (1 - L.HOTEL_SCATTER));
    if (pattern.array.includes(HOTEL_PATTERN.marble)) {
      assert.match(shader.fragmentShader, /textureGrad\(uRepeat/);
      // Replacing the plaster grain with its mean must retain the china's painted rim.
      assert.match(shader.fragmentShader, /#define IP_PLASTER_PRINT[^]*ipPrint = print;[^]*ipMean \*= ipPrint;/);
    }
  }
  assert.deepEqual(drawn, layers);
  assert.equal(light.bytes, bytes + cellBytes);

  // With only the beam on, the average irradiance above the bounce
  // returns exactly the energy withheld from the direct patches.
  const beam = bake.compose({ fillUp: [0, 0, 0], ground: [0, 0, 0], key: [1, 1, 1],
    keyPlan: dir.map(x => -x), exposure: 0, lampScale: 0 }, patches);
  for (const [i, surface] of bake.surface.entries()) {
    let sum = 0, count = 0;
    bake.layout.room.forEach((room, k) => {
      if (room !== i) return;
      sum += L.shIrradiance(beam.sh, k * 27, [0, 1, 0])[0];
      count++;
    });
    const scattered = (sum / count - Math.PI * beam.bounce[i][0]) * surface.area;
    assert.ok(scattered > 0 && Math.abs(scattered - beam.sunIn[i][0] * L.HOTEL_SCATTER) < 1e-5);
  }
  const unpatterned = light.stageSun(DL.patchBuffers([plain])[0], dir.map(x => -x), [1, 1, 1]);
  assert.equal(unpatterned.material.interiorSurface.key, S.SURFACE_KEY, 'plain patches still use the scan alone');
  light.dispose(); repeats.dispose(); surfaces.dispose();
  for (const b of batches) b.dispose();
  for (const m of materials.values()) m.dispose();
});

test("the grid's sun is daylight.mjs's patches, the panes' own light, and the page draws the same patches", () => {
  // One daylight path (T-4071's): the probe grid's window light is baked from assemble.mjs's
  // `daylight.panes` and its sun from daylight.mjs sunPatches over those panes, the flux the
  // grid takes into each room's bounce is the patches' own (key x area x cosine x GLASS_T), no
  // room takes more sun than its panes pass, and patchBuffers (what the page draws) holds the
  // same sunlit area as the patches the grid counted.
  const rows = [], over = [];
  for (const p of [slice, ...SAMPLE]) {
    if (!p.mesh.daylight) continue;
    const bake = L.createLightBake({ plan: p.plan, panes: p.mesh.daylight.panes, kit: lamps, finishes });
    bake.step();
    const idx = new Map(p.plan.rooms.map((r, i) => [r.id, i]));
    assert.equal(bake.paneArea.reduce((a, v) => a + v, 0) > 0, true, `${p.b.id}: the grid has the panes`);
    for (const hh of HOURS) {
      const { day } = streetAt(hh);
      if (!(day.sunK > 0)) continue;
      const keyPlan = L.toPlanDir(p.frame, day.keyDir), kd = keyPlan.map((v) => v / Math.hypot(...keyPlan));
      const patches = DL.sunPatches(p.mesh.daylight, kd.map((v) => -v));
      const v = bake.compose({ ...day, keyPlan }, patches);
      const lum = L.luminance(day.key);
      // what each room's panes pass of the sun, and what its patches carry
      const passed = new Float64Array(p.plan.rooms.length), carried = new Float64Array(p.plan.rooms.length);
      for (const q of p.mesh.daylight.panes) {
        const c = Math.max(0, -(kd[0] * q.n[0] + kd[2] * q.n[1]));
        if (kd[1] > 1e-4) passed[idx.get(q.room)] += area3(q.pts) * c * L.GLASS_T * lum;
      }
      for (const q of patches) {
        const c = Math.max(0, kd[0] * q.normal[0] + kd[1] * q.normal[1] + kd[2] * q.normal[2]);
        carried[idx.get(q.room)] += area3(q.pts) * c * L.GLASS_T * lum;
      }
      let P = 0, C = 0;
      p.plan.rooms.forEach((r, i) => {
        const g = L.luminance(v.sunIn[i]);
        assert.ok(Math.abs(g - carried[i]) <= 1e-6 + 1e-4 * carried[i], `${p.b.id} ${hh} ${r.id}: the grid takes ${g} of sun, its patches carry ${carried[i]}`);
        if (passed[i] > 0) over.push({ id: p.b.id, hour: hh, room: r.id, ratio: carried[i] / passed[i] });
        P += passed[i]; C += carried[i];
      });
      // the page's buffers: the same sunlit area as the patches
      const drawn = DL.patchBuffers(patches).reduce((a, g) => {
        for (let t = 0; t < g.index.length; t += 3) {
          const tri = [0, 1, 2].map((j) => Array.from(g.position.subarray(g.index[t + j] * 3, g.index[t + j] * 3 + 3)));
          a += area3(tri);
        }
        return a;
      }, 0);
      const area = patches.reduce((a, q) => a + area3(q.pts), 0);
      assert.ok(Math.abs(drawn - area) <= 1e-3 + 1e-4 * area, `${p.b.id} ${hh}: the page draws ${drawn.toFixed(3)} m2 of sun, the grid counts ${area.toFixed(3)}`);
      if (P > 0) rows.push({ id: p.b.id, hour: hh, passed: P, carried: C, share: C / P });
    }
  }
  assert.ok(rows.length > 0, 'some building has the sun through its windows');
  const shares = rows.map((r) => r.share);
  console.log(`# sun through the panes the patches carry: ${rows.length} building-hours, min ${Math.min(...shares).toFixed(3)}, median ${pct(shares, 0.5).toFixed(3)}`);
  // A room's patches may carry a little more than its panes pass only where daylight.mjs's stated
  // simplification bites: a notched room's patch is not shadowed by its own inner corner (T-4071:
  // "the shadow of ... a partition in an L-shaped room"). Held under SUN_OVER; the rest of the
  // panes' sun leaves by the inner doors or falls past the receivers.
  const SUN_OVER = 1.15;
  over.sort((a, b) => b.ratio - a.ratio);
  console.log(`# a room's patches over its panes' sun: ${over.length} room-hours, worst ${over[0].ratio.toFixed(3)} (${over[0].id} ${over[0].room} ${over[0].hour}), ${over.filter((x) => x.ratio > 1.001).length} over 1`);
  for (const o of over) assert.ok(o.ratio <= SUN_OVER, `${o.id} ${o.hour} ${o.room}: its patches carry ${o.ratio.toFixed(3)} of what its panes pass`);
  assert.ok(pct(shares, 0.5) >= 0.9, `the patches carry a median ${pct(shares, 0.5).toFixed(3)} of the panes' sun`);
});

test("the sun's shafts run from a sunlit window's glass to a floor or a wall, inside the rooms, a draw a level", () => {
  // daylight.mjs sunShafts: the air the sun crosses on its way in. One buffer a level, four sides a
  // prism and at most three prisms a window (the band that clears a wide opening, and the glass
  // under and over it), `along` 0 on the glass and 1 where the light lands, `across` 0 and 1 on a
  // side's long edges; nothing under the floor of the room it is in, nothing outside every room (a
  // shaft past a wall would show through it), and no shaft at all for a sun under the horizon or
  // behind the wall. The sliced walk gives the same.
  let shafts = 0, hours = 0;
  for (const p of [slice, ...SAMPLE]) {
    if (!p.mesh.daylight) continue;
    assert.deepEqual(DL.sunShafts(p.mesh.daylight, [0, 0.2, 1], p.plan), [], `${p.b.id}: no shaft from a sun under the horizon`);
    const boxes = p.plan.rooms.map((r) => {
      const xs = r.polygon.map((q) => q[0]), zs = r.polygon.map((q) => q[1]);
      return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), p.plan.levels.find((l) => l.index === r.level)?.floor_m ?? 0];
    });
    for (const hh of HOURS) {
      const { day } = streetAt(hh);
      if (!(day.sunK > 0)) continue;
      const keyPlan = L.toPlanDir(p.frame, day.keyDir), dir = keyPlan.map((v) => -v);
      const out = DL.sunShafts(p.mesh.daylight, dir, p.plan);
      const work = DL.projectingShafts(p.mesh.daylight, dir, p.plan);
      let step; do step = work.next(); while (!step.done);
      assert.deepEqual(step.value, out, `${p.b.id} ${hh}: the sliced walk gives the same shafts`);
      assert.equal(new Set(out.map((g) => g.level)).size, out.length, `${p.b.id} ${hh}: one buffer a level`);
      const lit = new Set(p.mesh.daylight.panes.filter((q) => dir[0] * q.n[0] + dir[2] * q.n[1] > 1e-4).map((q) => `${q.room}|${q.window}`));
      const quads = out.reduce((a, g) => a + g.position.length / 12, 0);
      assert.ok(quads <= 12 * lit.size, `${p.b.id} ${hh}: at most three prisms a sunlit window (${quads} sides of ${12 * lit.size})`);
      hours++;
      for (const g of out) {
        assert.equal(g.index.length, g.position.length / 12 * 6);
        assert.equal(g.along.length, g.position.length / 3);
        assert.equal(g.across.length, g.position.length / 3);
        assert.ok(g.gain.length === g.position.length / 3 && g.gain.every((v) => v > 0 && v <= 1));
        for (let i = 0; i < g.position.length; i += 3) {
          const [x, y, z] = [g.position[i], g.position[i + 1], g.position[i + 2]];
          assert.ok([0, 1].includes(g.along[i / 3]) && [0, 1].includes(g.across[i / 3]));
          assert.ok(boxes.some(([x0, x1, z0, z1, f]) => x >= x0 - 0.02 && x <= x1 + 0.02 && z >= z0 - 0.02 && z <= z1 + 0.02 && y >= f - 1e-3),
            `${p.b.id} ${hh}: a shaft's corner (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) is in no room`);
        }
        // each side's sweep is no longer than the cap
        for (let q = 0; q < g.position.length / 12; q++) {
          const a = [...g.position.subarray(q * 12, q * 12 + 3)], A = [...g.position.subarray(q * 12 + 9, q * 12 + 12)];
          assert.ok(Math.hypot(A[0] - a[0], A[1] - a[1], A[2] - a[2]) <= DL.SHAFT.max_m + 1e-3);
        }
        shafts += g.position.length / 12 / 4;
      }
    }
  }
  assert.ok(shafts > 0, 'the sample has sunlit windows with shafts');
  console.log(`# sun shafts: ${shafts} prism-hours over ${hours} building-hours`);
});

test("every level's shafts are one draw in one pass, a level's run of it shown with its rooms (lit.mjs stageShaft, commitSun, showSun)", async () => {
  const { toBatchedMeshes } = await import('../interiors/lib/batched.mjs');
  // The interior-memory gate, 2026-12-25: a phone's stair hall drew 63 of its 60 draws inside. The
  // shafts were a mesh a level, each see-through and two-sided, so three drew each twice (back
  // faces, then front) where the page counted one. They are one mesh now, drawn in one pass, its
  // levels in order along its index; showSun() answers the draws it makes and draws the run from
  // the lowest level in view to the highest.
  const p = slice;
  let hh = null, out = null, day = null, keyPlan = null;
  for (const h of HOURS) {
    const d = streetAt(h).day;
    if (!(d.sunK > 0)) continue;
    const kp = L.toPlanDir(p.frame, d.keyDir), o = DL.sunShafts(p.mesh.daylight, kp.map((v) => -v), p.plan);
    if (o.length > (out?.length ?? 1)) { hh = h; out = o; day = d; keyPlan = kp; }
  }
  assert.ok(out, 'the slice has an hour with shafts on two levels or more');
  const materials = new Map(p.mesh.classes.map(({ material }) => [material, new THREE.MeshStandardMaterial({ name: material })]));
  const batches = toBatchedMeshes(THREE, p.mesh, (cls) => materials.get(cls));
  const group = new THREE.Group();
  const light = LT.createEntryLight({ THREE, group, batches });
  const bake = L.createLightBake({ plan: p.plan, panes: p.mesh.daylight.panes, kit: lamps, finishes });
  while (!bake.step());
  const job = L.job(L.relighting(bake, p.plan, { daylight: { ...day, keyPlan }, finishes, panes: p.mesh.daylight.panes }));
  while (!job.step());
  light.apply(job.value, bake.layout);
  for (const g of out) light.stageShaft(g, day.key, day.sunK);
  assert.equal(group.children.filter((o) => o.userData.interiorSun).length, 0, 'nothing of the hour is in the scene until it is committed');
  assert.equal(light.commitSun(), 1, `${hh}: ${out.length} levels' shafts are one mesh`);
  const [mesh] = group.children.filter((o) => o.userData.interiorSun?.cls === 'shaft');
  assert.ok(mesh.material.forceSinglePass && mesh.material.side === THREE.DoubleSide && mesh.material.transparent,
    'both sides of a shaft in one draw: three draws a see-through two-sided material twice unless told');
  const runs = mesh.userData.interiorSun.runs, levels = out.map((g) => g.level).sort((a, b) => a - b);
  assert.deepEqual(runs.map((r) => r.level), levels, 'the levels in order along the index');
  const index = mesh.geometry.index.array, pos = mesh.geometry.attributes.position, sh = mesh.geometry.attributes.ipShaft;
  assert.equal(index.length, out.reduce((a, g) => a + g.index.length, 0));
  for (const r of runs) {
    const g = out.find((x) => x.level === r.level), base = index[r.start] - g.index[0];
    assert.equal(r.count, g.index.length);
    for (let i = 0; i < g.index.length; i++) {
      const v = index[r.start + i];
      assert.equal(v - base, g.index[i], 'a level keeps its own triangles');
      assert.deepEqual([pos.getX(v), pos.getY(v), pos.getZ(v)], [...g.position.subarray(g.index[i] * 3, g.index[i] * 3 + 3)]);
      assert.deepEqual([sh.getX(v), sh.getY(v), sh.getZ(v)], [g.along[g.index[i]], g.across[g.index[i]], Math.fround(g.gain[g.index[i]])]);
    }
  }
  const range = () => [mesh.geometry.drawRange.start, mesh.geometry.drawRange.count];
  assert.equal(light.showSun(true, null), 1, 'every level in view: one draw');
  assert.deepEqual(range(), [0, index.length]);
  for (const r of runs) {
    assert.equal(light.showSun(true, new Set([r.level])), 1);
    assert.deepEqual(range(), [r.start, r.count], `level ${r.level} alone: its own run`);
  }
  const lo = runs[0], hi = runs[runs.length - 1];
  assert.equal(light.showSun(true, new Set([lo.level, hi.level])), 1);
  assert.deepEqual(range(), [lo.start, hi.start + hi.count - lo.start], 'from the lowest level in view to the highest');
  assert.equal(light.showSun(true, new Set([levels[levels.length - 1] + 7])), 0, 'no level of its own in view: not drawn');
  assert.equal(mesh.visible, false);
  assert.equal(light.showSun(false, null), 0, 'hidden with the rooms');
  // the next hour's take the last hour's place, one mesh again
  for (const g of out.slice(0, 1)) light.stageShaft(g, day.key, day.sunK);
  assert.equal(light.commitSun(), 1);
  assert.equal(group.children.filter((o) => o.userData.interiorSun).length, 1);
  assert.equal(mesh.parent, null, "the last hour's shafts are gone");
  light.dispose();
  assert.equal(group.children.filter((o) => o.userData.interiorSun).length, 0);
  for (const b of batches) b.dispose();
  for (const m of materials.values()) m.dispose();
});

test("a gallery window's sun clears the gallery front and crosses the church (daylight.mjs sunShafts, a `void` opening)", () => {
  // A church's gallery opens to the nave by a `void` portal over its panelled front. The band of a
  // gallery window whose light clears that front (SHAFT.rail_m) is carried on to the nave's floor
  // or far side; the glass under it lights the gallery's own floor as before. A low sun square to
  // the wall: most of the window clears the front, and the shaft ends on the nave's far outline.
  const plan = { building: 'second_presbyterian_church_1871', year: 1871, footprint: { width_m: 16, depth_m: 10 },
    levels: [{ index: 0, floor_m: 0, height_m: 4 }, { index: 1, floor_m: 4, height_m: 6 }],
    rooms: [
      { id: 'church', kind: 'church_nave', level: 0, spans_levels: 1, ceiling: { form: 'flat', height_m: 10 }, polygon: [[-4, -5], [8, -5], [8, 5], [-4, 5]] },
      { id: 'under', kind: 'church_nave', level: 0, ceiling: { form: 'flat', height_m: 3.8 }, polygon: [[-8, -5], [-4, -5], [-4, 5], [-8, 5]] },
      { id: 'gallery', kind: 'church_gallery', level: 1, ceiling: { form: 'flat', height_m: 6 }, polygon: [[-8, -5], [-4, -5], [-4, 5], [-8, 5]] },
    ],
    portals: [
      { id: 'w', kind: 'window', rooms: ['gallery', 'outside'], edge: [[-8, 1], [-8, -1]], sill_m: 0.5, head_m: 5, state: 'fixed' },
      { id: 'o', kind: 'open', rooms: ['under', 'church'], edge: [[-4, -4.8], [-4, 4.8]], sill_m: 0, head_m: 3.7, state: 'open' },
      { id: 'v', kind: 'void', rooms: ['gallery', 'church'], edge: [[-4, -5], [-4, 5]], sill_m: 0, head_m: 5.95, state: 'fixed' },
    ],
  };
  const mesh = assembleInterior({ plan, finishes, cells: true });
  const pane = mesh.daylight.panes.find((q) => q.room === 'gallery');
  assert.ok(pane && pane.n[0] > 0.99, 'the gallery window looks into the room along +x');
  const low = DL.sunShafts(mesh.daylight, [1, -Math.tan(15 * Math.PI / 180), 0], plan);
  assert.equal(low.length, 1); assert.equal(low[0].level, 1, 'the shaft is the gallery level\'s draw');
  const xs = [], ys = [];
  for (let i = 0; i < low[0].position.length; i += 3) { xs.push(low[0].position[i]); ys.push(low[0].position[i + 1]); }
  assert.ok(Math.max(...xs) > 7.9 && Math.max(...xs) <= 8.001, `the low sun's shaft reaches the nave's far side (${Math.max(...xs).toFixed(2)})`);
  assert.ok(Math.min(...ys) < 4 && Math.min(...ys) >= -1e-3, `and falls below the gallery floor inside the nave (${Math.min(...ys).toFixed(2)})`);
  assert.equal(low[0].position.length / 12, 8, 'two prisms: the glass under the front\'s top, and the band that clears it');
  // a high sun: the whole window lands on the gallery's own floor, one prism, nothing in the nave
  const high = DL.sunShafts(mesh.daylight, [1, -Math.tan(65 * Math.PI / 180), 0], plan);
  assert.equal(high[0].position.length / 12, 4);
  for (let i = 0; i < high[0].position.length; i += 3) assert.ok(high[0].position[i] <= -4 + 1e-3 && high[0].position[i + 1] >= 4 - 1e-3);
});

test('the lamps are seen where they burn: a globe on its fitting, burning with its room (lamp-draw.mjs, T-4075)', async () => {
  const LD = await import('../interiors/lib/lamp-draw.mjs');
  const bake = L.createLightBake({ plan: slice.plan, panes: slice.mesh.daylight?.panes, kit: lamps, finishes });
  while (!bake.done) bake.step();
  const metal = new THREE.MeshStandardMaterial({ name: 'interior_cast_iron' });
  const fix = LD.lampFixturesOf(THREE, bake.lamps, slice.plan, lamps, metal);
  const drawn = bake.lamps.filter((l) => lamps.lamps[l.kind].mount !== 'hearth');
  assert.ok(drawn.length > 0, 'the slice has lamps to draw');
  assert.equal(fix.count, drawn.length, 'every lamp but a hearth\'s fire is drawn');
  assert.equal(fix.meshes.length, 2, 'two draws: the globes and the fittings');
  assert.ok(fix.meshes.every((m) => m.isInstancedMesh));
  assert.equal(fix.show(new Set()), 0, 'no room in view, no draw');
  assert.equal(fix.show(null), 2);
  const room0 = slice.plan.rooms.findIndex((r) => r.id === drawn[0].room);
  fix.show(new Set([room0]));
  assert.equal(fix.meshes[0].count, drawn.filter((l) => l.room === drawn[0].room).length, 'the room\'s globes packed');
  // every fitting reaches its globe; a bracket's arm reaches its wall; a pendant's rod its ceiling
  for (const l of drawn) {
    const r = slice.plan.rooms.find((x) => x.id === l.room), mount = lamps.lamps[l.kind].mount;
    const rods = LD.fittingOf(slice.plan, r, l, mount);
    if (mount === 'stand' || mount === 'wall') assert.ok(rods.length >= 1, `${l.id}: a ${mount} lamp stands on something`);
    const g = LD.GLOBE_M[mount];
    assert.ok(rods.some((rod) => Math.hypot(rod.b[0] - l.at[0], rod.b[1] - l.at[1], rod.b[2] - l.at[2]) <= g + 1e-6
      || Math.hypot(rod.a[0] - l.at[0], rod.a[1] - l.at[1], rod.a[2] - l.at[2]) <= g + 1e-6) || rods.length === 0, `${l.id}: its fitting meets its globe`);
  }
  // by night the lamps burn: a globe at its candela over its area, far over the room's own light
  const night = streetAt('21:00').day, scale = L.asDaylight(night).lampScale;
  const v = bake.compose(night);
  fix.glow(v, scale);
  const l0 = drawn.find((l) => v.lit[slice.plan.rooms.findIndex((r) => r.id === l.room)]);
  assert.ok(l0, 'a lamp burns by night');
  const ri = slice.plan.rooms.findIndex((r) => r.id === l0.room), r0 = LD.GLOBE_M[lamps.lamps[l0.kind].mount];
  const want = l0.candela * l0.rgb[1] * scale / (Math.PI * r0 * r0);
  assert.ok(Math.abs(fix.glowOf(l0.id)[1] - want) <= 1e-6 * want, 'its globe at the lamp\'s candela over its projected area');
  assert.ok(fix.glowOf(l0.id)[1] > 20 * v.meter[ri].key, 'far brighter than the room it lights');
  // put out, the globe is frosted glass in its room's light
  const out = { ...v, lit: new Uint8Array(v.lit.length) };
  fix.glow(out, scale);
  assert.ok(Math.abs(fix.glowOf(l0.id)[1] - LD.GLASS_OUT * v.meter[ri].key) <= 1e-6 * v.meter[ri].key, 'out, it is glass in the room\'s light');
  fix.dispose();
});

// T-4569: the drawn lamps (models.json lamp_bodies): a gasolier over the parlour table, a bracket lamp's
// back on its wall, a lantern on its hook; their glass at the radiance the globes had, their rods gone.
test('the drawn lamps stand where their lamps burn, their glass burning with them (lamp-draw.mjs, T-4569)', async () => {
  const LD = await import('../interiors/lib/lamp-draw.mjs');
  const models = read('interiors/furniture/models.json');
  const room = { id: 'parlour', kind: 'parlor', level: 0, polygon: [[0, 0], [5, 0], [5, 4], [0, 4]], ceiling: { height_m: 3 } };
  const lamp = (id, kind, at) => ({ id, room: 'parlour', kind, at, tags: [] });
  const plan = { year: 1871, furnished: true, rooms: [room], levels: [{ floor_m: 0, height_m: 3.3 }], portals: [],   // furnished: its lamps stay where set
    lamps: [lamp('pend', 'gas_pendant', [2.5, 2.4, 2]), lamp('brk', 'oil_lamp_bracket', [0.12, 1.8, 2]), lamp('lan', 'lantern', [2.5, 1.8, 3.88]),
      lamp('desk', 'oil_lamp', [1, 0.8, 1])] };
  assert.deepEqual(LD.lampBodyModels(plan, models).sort(), ['bracket_lamp_drawn', 'gasolier_drawn', 'lantern_drawn']);
  assert.deepEqual(LD.lampBodyModels({ ...plan, year: 1904 }, models), [], 'an 1871 body never hangs in 1904');
  assert.deepEqual(LD.lampBodyModels({ ...plan, rooms: [{ ...room, kind: 'office' }] }, models).sort(), ['bracket_lamp_drawn', 'lantern_drawn'],
    'the gasolier only over a house\'s parlour, sitting and dining tables');
  // every body in the kit: its GLB's region marks its glass, its flame inside its box
  for (const [kind, bs] of Object.entries(models.lamp_bodies)) if (kind !== 'note') for (const b of bs) {
    assert.ok(lamps.lamps[kind], `${kind}: a lamp kind`);
    assert.ok(models.models[b.model]?.glb?.size, `${b.model}: a generated piece with its size`);
    assert.ok(b.anchor[1] > 0 && b.anchor[1] < 1 && Math.abs(b.anchor[0]) < 0.5 && Math.abs(b.anchor[2]) < 0.5, `${b.model}: its flame inside it`);
    assert.ok(['ceiling', 'wall', 'hook', 'stand'].includes(b.hang) && b.glass_r > 0.02 && b.glass_r < 0.2, `${b.model}: hang and glass`);
  }
  const bake = L.createLightBake({ plan, panes: [], kit: lamps, finishes });
  while (!bake.done) bake.step();
  const shown = [];
  const bodies = { models, of: (id) => { shown.push(id); return { geometry: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshStandardMaterial({ name: id }) }; } };
  const metal = new THREE.MeshStandardMaterial({ name: 'interior_cast_iron' });
  const fix = LD.lampFixturesOf(THREE, bake.lamps, plan, lamps, metal, 0, bodies);
  assert.deepEqual(fix.bodies, { gasolier_drawn: 1, bracket_lamp_drawn: 1, lantern_drawn: 1 });
  assert.equal(fix.meshes.length, 5, 'the desk lamp\'s globe, the rods (its column, the stems), a draw a body');
  assert.equal(fix.show(new Set()), 0);
  assert.equal(fix.show(null), 5);
  // the gasolier: its globes at the lamp, its stem up to the ceiling
  const g = models.models.gasolier_drawn.glb.size, gb = models.lamp_bodies.gas_pendant[0];
  const pend = LD.bodyPlace(plan, room, plan.lamps[0], gb, g);
  assert.ok(Math.abs(pend.at[1] + gb.anchor[1] * g[1] - 2.4) < 1e-9, 'its globes at the flame');
  assert.ok(pend.stem.length && Math.abs(Math.max(...pend.stem.map((r) => r.b[1])) - 3) < 1e-9, 'its stem reaches the ceiling');
  // the bracket lamp: back on its wall (x = 0), facing the room (+x)
  const bs = models.models.bracket_lamp_drawn.glb.size, bb = models.lamp_bodies.oil_lamp_bracket[0];
  const brk = LD.bodyPlace(plan, room, plan.lamps[1], bb, bs);
  assert.ok(Math.abs(brk.yaw - Math.PI / 2) < 1e-9, 'its front to the room');
  assert.ok(Math.abs(brk.at[0] + bb.back * bs[2]) < 1e-9 && Math.abs(brk.at[2] - 2) < 1e-9, 'its back on the wall, at the lamp along it');
  assert.equal(LD.bodyPlace(plan, room, lamp('far', 'oil_lamp_bracket', [2.5, 1.8, 2]), bb, bs), null, 'a bracket lamp out of its wall\'s reach keeps its rods');
  // the lantern: on a hook in the wall at z = 4
  const lan = LD.bodyPlace(plan, room, plan.lamps[2], models.lamp_bodies.lantern[0], models.models.lantern_drawn.glb.size);
  assert.ok(Math.abs(lan.yaw - Math.PI) < 1e-9 && lan.stem.some((r) => Math.abs(r.a[2] - 4) < 1e-9), 'hung from a hook in its wall');
  // its glass burns as the globe did, the gasolier's light shared by its four globes
  const night = streetAt('21:00').day, scale = L.asDaylight(night).lampScale;
  const v = bake.compose(night);
  fix.glow(v, scale);
  const lp = bake.lamps.find((l) => l.id === 'pend');
  assert.ok(v.lit[0], 'the parlour\'s lamps burn by night');
  // T-4586: a body's glass never burns past BODY_GLASS.burn of its room's key (the globe's radiance clipped it to
  // a flat white disc on a real graphics card), its colour part-way from white to the flame's; out, pale glass
  const full = lp.candela * scale / (gb.globes * Math.PI * gb.glass_r ** 2), top = Math.max(...lp.rgb), key = v.meter[0].key;
  const cap = Math.min(full * top, LD.BODY_GLASS.burn * key), got = fix.glowOf('pend');
  assert.ok(cap > 0 && cap < full * top, 'by night the glass is held under the globe\'s own radiance');
  for (let c = 0; c < 3; c++) {
    const want = cap * (1 - LD.BODY_GLASS.warm + LD.BODY_GLASS.warm * lp.rgb[c] / top);
    assert.ok(Math.abs(got[c] - want) <= 1e-6 * want, 'the gasolier\'s glass at its cap, warmed toward its flame');
  }
  assert.ok(got[0] > got[1] && got[1] > got[2] && got[1] > 4 * key, 'warm, and far brighter than its room');
  fix.glow({ ...v, lit: new Uint8Array(v.lit.length) }, scale);
  assert.ok(Math.abs(fix.glowOf('pend')[1] - LD.BODY_GLASS.out * key) <= 1e-6 * key, 'out, pale frosted glass in the room\'s light');
  // its stem in its own metal, the desk lamp's column in the fittings' class
  const rodMesh = fix.meshes.find((m) => m.name === 'interior_lamps:fittings'), tints = new Set();
  for (let i = 0; i < rodMesh.count; i++) tints.add([...rodMesh.instanceColor.array.subarray(i * 3, i * 3 + 3)].map((x) => x.toFixed(2)).join());
  assert.ok(tints.has('1.00,1.00,1.00') && tints.has(gb.metal.map((x) => x.toFixed(2)).join()), 'the gasolier\'s rod in brass');
  // the glass patch: the instance colour tints only the glass, never the metal
  const shader = { vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: 'void main() {\n#include <color_fragment>\n#include <opaque_fragment>\n}' };
  const bodyMesh = fix.meshes.find((m) => m.name.endsWith(':gasolier_drawn'));
  bodyMesh.material.onBeforeCompile(shader);
  assert.ok(!shader.fragmentShader.includes('#include <color_fragment>') && shader.fragmentShader.includes('ipGlass') && shader.vertexShader.includes('vIPLampLocal'));
  assert.equal(bodyMesh.material.interiorSurface.patch, bodyMesh.material.onBeforeCompile, 'the lit copy keeps the glass');
  fix.dispose();
});

// T-4586: the page's plan carries the lamps where the furniture set them, so a table lamp burns and is
// drawn on its table (it was spread again without the furniture, and hung beside a wall).
test('a table lamp stands on its table, and no chest carries a row of them (door.mjs, furnish.mjs, T-4586)', async () => {
  const LD = await import('../interiors/lib/lamp-draw.mjs');
  const { LAMP_SPAN_M } = await import('../interiors/lib/furnish.mjs');
  const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'), models: read('interiors/furniture/models.json') };
  const house = buildings.find((b) => b.id === 'context1871_core_0000_000_s_03');
  const res = D.prepareEntry({ building: house, template: kit.templates.find((t) => t.id === house.kit), library, kits });
  assert.ok(res.ok && res.plan.furnished, 'the plan the page lights is the furnished one');
  const placed = L.lampsOf(res.plan, lamps), byId = new Map(res.plan.lamps.map((l) => [l.id, l]));
  assert.equal(placed.length, res.plan.lamps.filter((l) => lamps.lamps[l.kind]).length);
  for (const l of placed) assert.deepEqual(l.at, byId.get(l.id).at, `${l.id}: lit where the plan sets it`);
  const stand = placed.filter((l) => lamps.lamps[l.kind].mount === 'stand'), on = stand.filter((l) => l.on);
  assert.ok(on.length >= 5 && on.length >= stand.length / 2, `most table lamps find a table (${on.length} of ${stand.length})`);
  const rooms = new Map(res.plan.rooms.map((r) => [r.id, r])), perSurface = new Map();
  for (const l of on) {
    perSurface.set(l.on, (perSurface.get(l.on) ?? 0) + 1);
    const floor = L.floorY(res.plan, rooms.get(l.room)), foot = l.at[1] - LD.STAND_FLAME_M;
    assert.ok(foot > floor + 0.3 && foot < floor + 1.4, `${l.id}: its foot on a table top (${(foot - floor).toFixed(2)} m up)`);
    // drawn: its column down to the table, and no bracket out of a wall
    const rods = LD.fittingOf(res.plan, rooms.get(l.room), l, 'stand');
    assert.equal(rods.length, 2);
    assert.ok(Math.abs(Math.min(...rods.map((r) => r.a[1])) - foot) < 1e-9, `${l.id}: its foot at the table top`);
  }
  assert.ok(Math.max(...perSurface.values()) <= Math.ceil(2.4 / LAMP_SPAN_M), 'a lamp to every span of a surface, never a row');
  for (const l of stand.filter((q) => !q.on)) {
    const w = LD.nearestWall(rooms.get(l.room), l.at[0], l.at[2]);
    assert.ok(w && w.d <= LD.ROD.arm_max, `${l.id}: with no table left, by a wall`);
    assert.equal(LD.fittingOf(res.plan, rooms.get(l.room), l, 'stand').length, 3, `${l.id}: on a bracket out of it`);
  }
  // lit by those lamps at night, no room's darkest is a probe in a lamp's glare (light.mjs LAMP_GLARE_M): the
  // lamp on the front chamber's washstand stood beside a probe, whose far side rang to nothing, and the eye
  // in any room that saw that chamber opened three stops and a half (the kitchen bleached white)
  const night = streetAt('21:00').day;
  const lightBake = L.createLightBake({ plan: res.plan, panes: res.mesh.daylight?.panes ?? [], kit: lamps, finishes });
  while (!lightBake.done) lightBake.step();
  const lightNow = lightBake.compose(night), all = res.plan.rooms.map((_, i) => i);
  res.plan.rooms.forEach((r, i) => {
    if (!lightNow.lit[i]) return;
    const m = lightNow.meter[i];
    assert.ok(m.dark > m.key / 40, `${r.id}: its darkest corner within the eye's reach of its key (key ${m.key.toFixed(3)}, dark ${m.dark.toFixed(4)})`);
    const own = L.meterStops(L.meterView(lightNow.meter, i, [i]), night.exposure), seeing = L.meterStops(L.meterView(lightNow.meter, i, all), night.exposure);
    assert.ok(seeing - own < 2.5, `${r.id}: seeing every other room opens the eye ${(seeing - own).toFixed(2)} stops, never to white`);
  });
  // a standing body: its foot on the table under the flame; it serves no lamp set by a wall
  const body = { model: 'm', hang: 'stand', anchor: [0, 0.6, 0], glass_alpha: 0.5, glass_r: 0.05 };
  const models = { lamp_bodies: { oil_lamp: [body, { model: 'w', hang: 'wall', anchor: [0, 0.7, 0.2] }] }, models: { m: { glb: { size: [0.2, 0.5, 0.2] } }, w: { glb: { size: [0.1, 0.4, 0.2] } } } };
  const l0 = on.find((l) => l.kind === 'oil_lamp'), r0 = rooms.get(l0.room);
  assert.equal(LD.lampBodyOf(models, l0, r0, 1871), body);
  const at = LD.bodyPlace(res.plan, r0, l0, body, [0.2, 0.5, 0.2]);
  assert.ok(Math.abs(at.at[1] - (l0.at[1] - LD.STAND_FLAME_M)) < 1e-9 && at.at[0] === l0.at[0] && at.at[2] === l0.at[2] && !at.stem.length);
  assert.equal(LD.lampBodyOf(models, { ...l0, on: undefined }, r0, 1871).model, 'w', 'a table lamp with no table takes the wall body');
});

// T-4490. Exercise all the coefficients, including mixed terms which should
// disappear on axis normals. The general shader-equivalent lookup is the oracle.
test('every reflection face matches the full grid lookup and every atlas band has both guards', () => {
  const room = { id: 'room', kind: 'shop', level: 0, polygon: [[0, 0], [5, 0], [5, 7], [0, 7]], ceiling: { height_m: 3 } };
  const plan = { rooms: [room], levels: [{ floor_m: 0, height_m: 3.3 }] };
  const layout = L.probeLayout(plan);
  const sh = Float32Array.from({ length: 27 * layout.count }, (_, i) => (i % 27 < 3 ? 1 : 0) + Math.sin(i));
  const grid = L.packGrid(layout, sh), plane = grid.width * grid.height * 4;
  const at = (z) => grid.data.subarray(z * plane, (z + 1) * plane);
  const nz = layout.res[2];
  for (let z = 0; z < grid.depth; z += nz + 2) {
    assert.deepEqual(at(z), at(z + 1));
    assert.deepEqual(at(z + nz + 1), at(z + nz));
  }
  const refl = L.reflectionProbes(plan, layout, sh, { finishes });
  const s = L.roomSurface(plan, room, finishes), F = L.FACE_TEXELS;
  for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) {
    const u = (i + 0.5) / F, v = (j + 0.5) / F;
    const faces = [
      [[0, 3*v, 7*u], [1, 0, 0], s.wall], [[5, 3*v, 7*u], [-1, 0, 0], s.wall],
      [[5*u, 0, 7*v], [0, 1, 0], s.floor], [[5*u, 3, 7*v], [0, -1, 0], s.ceiling],
      [[5*u, 3*v, 0], [0, 0, 1], s.wall], [[5*u, 3*v, 7], [0, 0, -1], s.wall],
    ];
    faces.forEach(([p, n, rho], face) => {
      const light = L.irradianceAt(layout, sh, p, n);
      const offset = (j * refl.width + face * F + i) * 4;
      for (let c = 0; c < 3; c++) assert.equal(refl.data[offset + c], L.toHalf(rho[c] * light[c] / Math.PI));
    });
  }
});

test('a sliced material update leaves the street visible until every batch is ready', () => {
  const base = new THREE.MeshStandardMaterial();
  const batches = Array.from({ length: 12 }, () => ({ material: base }));
  const group = new THREE.Group(), parent = new THREE.Group();
  parent.add(group);
  parent.position.x = 2;
  group.position.y = 3;
  const draw = LT.createEntryLight({ THREE, group, batches });
  const grid = { data: new Uint16Array(2 * 2 * 28 * 4), width: 2, height: 2, depth: 28 };
  const refl = { data: new Uint16Array(26 * 4 * 4), width: 26, height: 4, faceTexels: 4 };
  const work = draw.applying({ grid, refl }, { min: [0, 0, 0], max: [1, 1, 1], res: [2, 2, 2] });
  let pauses = 0;
  while (!work.next().done) {
    pauses++;
    assert.equal(draw.lit, false);
    assert.ok(batches.every(b => b.material === base));
  }
  assert.ok(pauses >= 2);
  assert.ok(draw.lit && batches.every(b => b.material !== base));
  const origin = new THREE.Vector3(2, 3, 0).applyMatrix4(draw.uniforms.uIPWorldToPlan.value);
  assert.equal(origin.length(), 0);
  draw.dispose();
  assert.ok(batches.every(b => b.material === base));
  base.dispose();
});
